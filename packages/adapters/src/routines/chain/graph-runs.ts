import { routineChainJob, routineChainJobKey } from "@rakazo/adapter-kit";
import type {
  RoutineChainEvent,
  RoutineGraph,
  RoutineNode,
  RoutineNodeState,
  RoutineNodeStates,
} from "@rakazo/contracts";
import {
  ROUTINE_GRAPH_STEPS_SENTINEL,
  ROUTINE_STEP_TEXT_MAX_LENGTH,
  RoutineChainEventSchema,
  RoutineGraphSchema,
  RoutineNodeStateSchema,
} from "@rakazo/contracts";
import {
  ClientError,
  capRoutineNodeOutput,
  fillRoutineReferences,
  nextRoutineNodes,
  parseConditionAnswer,
  ROUTINE_STEP_TRIGGER,
  routineAction,
  routineGraphRunStatus,
  routineInstructionData,
  routineStartOutput,
} from "@rakazo/core";
import { isUniqueViolation, Prisma } from "@rakazo/db";
import { bestEffort } from "@rakazo/logging";
import * as z from "zod";
import { routineRunModelPin } from "../../models/model-selection.js";
import { wakeRun } from "../../runs/wakeups/wake-run.js";
import type { RoutineChainDeps } from "./routine-sends.js";
import {
  emailedText,
  emailFromRoutine,
  notifyChainOwner,
  postInRoutineChat,
  sendDestination,
  wouldSendText,
} from "./routine-sends.js";
import {
  routineActionPrompt,
  routineConditionPrompt,
  routineStepPrompt,
} from "./routine-step.prompt.js";
import type { RoutineToolCall } from "./step-runs.js";
import { claimStepResult, createRoutineStepRun } from "./step-runs.js";

/** A transition due: the advance that follows its commit normally runs well before this. */
const TRANSITION_BACKUP_MS = 60_000;
/** While nodes run: the backup re-evaluates the run, which is harmless when nothing changed. */
const RUNNING_BACKUP_MS = 15 * 60_000;
/** How long an email send waits before its backup sends it again with the same key. */
const SEND_BACKUP_MS = 5 * 60_000;
/** How long an Ask me waits for the owner before it is declined. */
const ASK_EXPIRY_MS = 7 * 24 * 60 * 60_000;
/** Runs of one routine that may run at once; a start beyond them is recorded as skipped. */
const ROUTINE_RUNNING_MAX = 5;

const StatesSchema = z.record(z.string(), RoutineNodeStateSchema);

type Tx = Prisma.TransactionClient;
type PrismaClientLike = RoutineChainDeps["prisma"];

/** A graph run as one transition reads and writes it, under its row lock. */
type GraphRun = {
  id: string;
  spaceId: string;
  routineId: string;
  userId: string;
  botId: string;
  status: string;
  test: boolean;
  graph: RoutineGraph;
  states: RoutineNodeStates;
  event: RoutineChainEvent;
};

type AfterCommit =
  | { kind: "wake"; runId: string }
  | { kind: "posted"; threadId: string; seq: number }
  | { kind: "ask"; nodeId: string; question: string }
  | { kind: "send"; nodeId: string };

const now = () => new Date().toISOString();

/** A node whose run is going: running, or an Action whose call waits for its approval. */
const onItsRun = (state: RoutineNodeState | undefined) =>
  state?.status === "running" || (state?.status === "waiting" && state.approval !== undefined);

/** An output as a node state keeps it: cut to size, and marked when it was cut. */
function cappedOutput(output: unknown): Pick<RoutineNodeState, "output" | "truncated"> {
  const capped = capRoutineNodeOutput(output);
  return {
    output: capped.output as RoutineNodeState["output"],
    ...(capped.truncated ? { truncated: true } : {}),
  };
}

/** Whether a chain run follows a graph, so its node states are read as such. */
export async function isGraphRun(prisma: PrismaClientLike, chainRunId: string): Promise<boolean> {
  const row = await prisma.routineChainRun.findUnique({
    where: { id: chainRunId },
    select: { graph: true },
  });
  return row?.graph != null;
}

/** The run with its row locked; null when it is gone or is not a graph run. */
export async function lockGraphRun(tx: Tx, chainRunId: string): Promise<GraphRun | null> {
  await tx.$queryRaw`SELECT id FROM routine_chain_runs WHERE id = ${chainRunId} FOR UPDATE`;
  const row = await tx.routineChainRun.findUnique({ where: { id: chainRunId } });
  if (!row || row.graph == null) return null;
  return {
    ...row,
    graph: RoutineGraphSchema.parse(row.graph),
    states: StatesSchema.parse(row.state),
    event: RoutineChainEventSchema.parse(row.startEvent),
  };
}

const nodeOf = (run: GraphRun, nodeId: string) => run.graph.nodes.find((n) => n.id === nodeId);
const scopeOf = (run: Pick<GraphRun, "graph" | "states">) => ({
  nodes: run.graph.nodes,
  states: run.states,
});

/**
 * Records the run's node states and the status they give, and keeps its one backup job: soon
 * while a transition is due, later while nodes run, none once it ended or only waits for the
 * owner. Every transition ends here, in its own transaction.
 */
export async function saveGraphRun(tx: Tx, deps: RoutineChainDeps, run: GraphRun): Promise<void> {
  const status = routineGraphRunStatus(run.graph, run.states);
  await tx.routineChainRun.update({
    where: { id: run.id },
    data: {
      state: run.states as Prisma.InputJsonValue,
      status,
      ...(status === "running" ? {} : { finishedAt: new Date() }),
    },
  });
  run.status = status;
  const next = nextRoutineNodes(run.graph, run.states);
  const due = next.start.length + next.skip.length + next.block.length > 0;
  const running = Object.values(run.states).some((state) => state.status === "running");
  if (status === "running" && (due || running))
    await deps.jobs.enqueueIn(
      tx,
      routineChainJob(
        run.id,
        new Date(Date.now() + (due ? TRANSITION_BACKUP_MS : RUNNING_BACKUP_MS)),
      ),
    );
  else await deps.jobs.cancelIn(tx, routineChainJobKey(run.id));
}

/** What a new graph run's row holds: the frozen graph, the sentinel, and Start done. */
function graphRunData(graph: RoutineGraph, event: RoutineChainEvent) {
  const start = graph.nodes.find((node) => node.kind === "start");
  const at = new Date();
  const state: RoutineNodeStates = start
    ? {
        [start.id]: {
          status: "done",
          output: routineStartOutput(event, at),
          startedAt: at.toISOString(),
          endedAt: at.toISOString(),
        },
      }
    : {};
  return {
    steps: [...ROUTINE_GRAPH_STEPS_SENTINEL],
    graph: graph as Prisma.InputJsonValue,
    state: state as Prisma.InputJsonValue,
    status: "running",
    startEvent: event as Prisma.InputJsonValue,
  };
}

/**
 * Closes, as failed, runs the previous release started on a graph routine during a deploy: it
 * wrote the sentinel in `steps` without a graph and failed before running anything, so they
 * would read as running forever.
 */
export async function closeOldReleaseRuns(
  db: Pick<Tx, "routineChainRun">,
  where: { id: string } | { routineId: string },
): Promise<boolean> {
  const closed = await db.routineChainRun.updateMany({
    where: {
      ...where,
      status: { in: ["running", "waiting"] },
      graph: { equals: Prisma.AnyNull },
      steps: { equals: [...ROUTINE_GRAPH_STEPS_SENTINEL] },
    },
    data: { status: "failed", finishedAt: new Date() },
  });
  return closed.count > 0;
}

/**
 * Creates a run of a graph routine in the caller's transaction, with its backup job, so a crash
 * before the first advance is picked up. The routine's row is locked, so concurrent starts count
 * one another: past the cap the run is recorded as skipped with the reason on Start, and nothing
 * runs. Nothing waits for a slot.
 */
export async function createGraphRun(
  tx: Tx,
  jobs: RoutineChainDeps["jobs"],
  input: {
    routine: { id: string; spaceId: string; userId: string; botId: string };
    graph: RoutineGraph;
    version: number;
    event: RoutineChainEvent;
    test?: boolean;
    startKey?: string | null;
  },
): Promise<{ id: string }> {
  const routineId = input.routine.id;
  await tx.$queryRaw`SELECT id FROM routines WHERE id = ${routineId} FOR UPDATE`;
  await closeOldReleaseRuns(tx, { routineId });
  const running = await tx.routineChainRun.count({ where: { routineId, status: "running" } });
  const data = graphRunData(input.graph, input.event);
  const start = input.graph.nodes.find((node) => node.kind === "start");
  const reason = `${ROUTINE_RUNNING_MAX} runs of this routine are still running`;
  const row = await tx.routineChainRun.create({
    data: {
      spaceId: input.routine.spaceId,
      routineId,
      userId: input.routine.userId,
      botId: input.routine.botId,
      version: input.version,
      test: input.test ?? false,
      startKey: input.startKey ?? null,
      ...data,
      ...(running < ROUTINE_RUNNING_MAX
        ? {}
        : {
            state: (start
              ? { [start.id]: { status: "skipped", reason } }
              : {}) as Prisma.InputJsonValue,
            status: "skipped",
            finishedAt: new Date(),
          }),
    },
    select: { id: true },
  });
  if (running < ROUTINE_RUNNING_MAX)
    await jobs.enqueueIn(tx, routineChainJob(row.id, new Date(Date.now() + TRANSITION_BACKUP_MS)));
  return row;
}

/** Starts a run of a graph and the nodes after Start at once. */
export async function startGraphRun(
  deps: RoutineChainDeps,
  input: {
    routine: { id: string; spaceId: string; userId: string; botId: string };
    graph: RoutineGraph;
    version: number;
    event: RoutineChainEvent;
    test?: boolean;
    /** The delivery that starts it: a retried delivery finds the run it already started. */
    startKey?: string;
  },
): Promise<string> {
  const startKey = input.startKey ?? null;
  const findStarted = () =>
    startKey
      ? deps.prisma.routineChainRun.findUnique({
          where: { routineId_startKey: { routineId: input.routine.id, startKey } },
          select: { id: true },
        })
      : null;
  // A retried delivery moves on the run it started, in case the first one stopped before that.
  const row =
    (await findStarted()) ??
    (await deps.prisma
      .$transaction((tx) => createGraphRun(tx, deps.jobs, { ...input, startKey }))
      .catch(async (error: unknown) => {
        // The same delivery arriving twice at once: the other one started it.
        const other = isUniqueViolation(error) ? await findStarted() : null;
        if (!other) throw error;
        return other;
      }));
  await advanceGraphRun(deps, row.id);
  return row.id;
}

/** Publishes the content-free signal that routines changed; a failure never stops the work. */
export const publishRoutineSignal = (deps: Pick<RoutineChainDeps, "events">, spaceId: string) =>
  bestEffort("routine signal", deps.events.publishSpaceChange?.(spaceId, "routines"));

/**
 * Moves a graph run on from its node states: records what `nextRoutineNodes` says in one
 * transaction, then starts the work after commit. Safe to call any number of times: a node that
 * already started is not pending, and a node's run is found again by its nonce.
 */
export async function advanceGraphRun(deps: RoutineChainDeps, chainRunId: string): Promise<void> {
  const after: AfterCommit[] = [];
  const spaceId = await deps.prisma.$transaction(async (tx) => {
    const run = await lockGraphRun(tx, chainRunId);
    if (run?.status !== "running") return null;
    let moved = await failLostNodeRuns(tx, run);
    // Each round settles at least one pending node, so this ends within the graph's size.
    for (let round = 0; round <= run.graph.nodes.length; round++) {
      const next = nextRoutineNodes(run.graph, run.states);
      if (!next.start.length && !next.skip.length && !next.block.length) break;
      moved = true;
      for (const id of next.skip) run.states[id] = { status: "skipped" };
      for (const id of next.block) run.states[id] = { status: "blocked" };
      for (const id of next.start) {
        const node = nodeOf(run, id);
        if (node) run.states[id] = await startNode(tx, deps, run, node, after);
      }
    }
    await saveGraphRun(tx, deps, run);
    return moved ? run.spaceId : null;
  });
  await Promise.all(
    after.map(async (item) => {
      if (item.kind === "wake") return wakeRun(deps.jobs, item.runId);
      if (item.kind === "posted") return deps.events.notify(item.threadId, item.seq);
      if (item.kind === "ask") return notifyGraphAsk(deps, chainRunId, item);
      return finishGraphSend(deps, chainRunId, item.nodeId);
    }),
  );
  if (spaceId) await publishRoutineSignal(deps, spaceId);
}

/**
 * Fails each running node whose run is gone (its chat or bot was deleted with it), so the run
 * ends instead of waiting on it. True when any was.
 */
async function failLostNodeRuns(tx: Tx, run: GraphRun): Promise<boolean> {
  const runIds = Object.values(run.states).flatMap((state) =>
    onItsRun(state) && state.runId ? [state.runId] : [],
  );
  if (!runIds.length) return false;
  const found = await tx.run.findMany({ where: { id: { in: runIds } }, select: { id: true } });
  const present = new Set(found.map((item) => item.id));
  let lost = false;
  for (const [nodeId, state] of Object.entries(run.states)) {
    if (!onItsRun(state) || !state.runId || present.has(state.runId)) continue;
    const { approval: _approval, ...kept } = state;
    run.states[nodeId] = {
      ...kept,
      status: "failed",
      reason: "This step's run was deleted",
      endedAt: now(),
    };
    lost = true;
  }
  return lost;
}

const asText = (value: unknown) =>
  value == null ? "" : typeof value === "string" ? value : JSON.stringify(value);

/** A send's title and text with their references filled. */
function sendContent(
  run: Pick<GraphRun, "graph" | "states">,
  node: Extract<RoutineNode, { kind: "send" }>,
) {
  const filled = fillRoutineReferences({ title: node.title, text: node.text }, scopeOf(run));
  if ("error" in filled) return filled;
  const { title, text } = filled.value as { title: unknown; text: unknown };
  return { title: asText(title), text: asText(text) };
}

/**
 * Starts one node in the transition's transaction and returns its new state. Work that leaves
 * the database (a run, a notification, an email) is queued in `after` for after commit.
 */
async function startNode(
  tx: Tx,
  deps: RoutineChainDeps,
  run: GraphRun,
  node: RoutineNode,
  after: AfterCommit[],
): Promise<RoutineNodeState> {
  const startedAt = now();
  const failed = (reason: string): RoutineNodeState => ({
    status: "failed",
    reason,
    startedAt,
    endedAt: now(),
  });
  const done = (output: unknown): RoutineNodeState => ({
    status: "done",
    ...cappedOutput(output),
    startedAt,
    endedAt: now(),
  });
  if (node.kind === "start") return done(routineStartOutput(run.event, new Date()));
  if (node.kind === "ask") {
    const show = fillRoutineReferences(node.show, scopeOf(run));
    if ("error" in show) return failed(show.error);
    // It waits on its own key, so an answer or the expiry never touches another node's backup.
    await deps.jobs.enqueueIn(
      tx,
      routineChainJob(run.id, new Date(Date.now() + ASK_EXPIRY_MS), node.id),
    );
    after.push({ kind: "ask", nodeId: node.id, question: node.question.trim() || node.name });
    // Until the owner answers, the output holds the text they are shown.
    return {
      status: "waiting",
      output: { text: asText(show.value) },
      startedAt,
      expiresAt: new Date(Date.parse(startedAt) + ASK_EXPIRY_MS).toISOString(),
    };
  }
  if (node.kind === "send") {
    const content = sendContent(run, node);
    if ("error" in content) return failed(content.error);
    if (run.test)
      return {
        ...done({ sent: wouldSendText(node.to, run.event) }),
        stub: true,
        preview: {
          ...(content.title.trim() ? { title: content.title.slice(0, 200) } : {}),
          text: content.text.slice(0, ROUTINE_STEP_TEXT_MAX_LENGTH),
          to: sendDestination(node.to, run.event),
        },
      };
    if (node.to === "chat") {
      const posted = await postInRoutineChat(tx, run, content.text);
      if (!posted) return failed("The chat is gone");
      if (!posted.echo) after.push({ kind: "posted", threadId: posted.threadId, seq: posted.seq });
      return done({ sent: "Posted in your chat" });
    }
    // A notification or an email leaves the database: recorded as started, with a backup of
    // its own that sends it again (an email under the same key), so finishing another node
    // never clears it, and the node is done only once it went out.
    await deps.jobs.enqueueIn(
      tx,
      routineChainJob(run.id, new Date(Date.now() + SEND_BACKUP_MS), node.id),
    );
    after.push({ kind: "send", nodeId: node.id });
    return { status: "running", startedAt };
  }
  const prompt = nodePrompt(run, node);
  if ("error" in prompt) return failed(prompt.error);
  const runId = await createRoutineStepRun(tx, run, {
    id: node.id,
    botId: node.botId,
    clientNonce:
      node.kind === "action"
        ? `routine-node:${run.id}:${node.id}`
        : `routine-step:${run.id}:${node.id}`,
    prompt: prompt.prompt,
    ...(node.kind === "bot" ? { modelPin: routineRunModelPin(node) } : {}),
  });
  if (!runId) return failed("The bot for this step is gone or is not one you can use");
  after.push({ kind: "wake", runId });
  return { status: "running", runId, startedAt };
}

/** The task of a bot, condition or action node's run, or why it cannot start. */
function nodePrompt(
  run: GraphRun,
  node: Extract<RoutineNode, { kind: "bot" | "condition" | "action" }>,
): { prompt: (routineName: string) => string } | { error: string } {
  if (node.kind === "action") {
    if (!node.tool) return { error: "No action is chosen" };
    // Checked here so a bad reference fails the node before its run; the run fills them again.
    const args = fillRoutineReferences(node.args, scopeOf(run));
    if ("error" in args) return args;
    const label = routineAction(node.tool)?.label ?? node.tool;
    return { prompt: (routineName) => routineActionPrompt({ routineName, label }) };
  }
  const marked = routineInstructionData(
    node.kind === "bot" ? node.instruction : node.question,
    scopeOf(run),
  );
  if ("error" in marked) return marked;
  const earlier = marked.data.map((item) => ({ botName: item.label, result: item.value }));
  return {
    prompt: (routineName) =>
      node.kind === "bot"
        ? routineStepPrompt({ routineName, instruction: marked.text, event: run.event, earlier })
        : routineConditionPrompt({ routineName, question: marked.text, event: run.event, earlier }),
  };
}

/** Sends a notify or email node's text, records how it went, and moves the run on. */
async function finishGraphSend(deps: RoutineChainDeps, chainRunId: string, nodeId: string) {
  const row = await deps.prisma.routineChainRun.findUnique({
    where: { id: chainRunId },
    select: { graph: true, state: true },
  });
  if (row?.graph == null) return;
  const run = {
    graph: RoutineGraphSchema.parse(row.graph),
    states: StatesSchema.parse(row.state),
  };
  const node = run.graph.nodes.find((item) => item.id === nodeId);
  if (node?.kind !== "send" || run.states[nodeId]?.status !== "running") return;
  if (node.to === "chat") return;
  const content = sendContent(run, node);
  const to = node.to;
  const outcome =
    "error" in content
      ? ({ ok: false, message: content.error } as const)
      : to === "notify"
        ? await notifyChainOwner(deps, chainRunId, content.text, content.title).then(
            () => ({ ok: true, sent: "Notified you" }) as const,
          )
        : await emailFromRoutine(deps, chainRunId, {
            to,
            title: content.title,
            text: content.text,
            key: `routine-send:${chainRunId}:${nodeId}`,
          }).then((sent) => (sent.ok ? ({ ok: true, sent: emailedText(sent) } as const) : sent));
  const spaceId = await deps.prisma.$transaction(async (tx) => {
    const locked = await lockGraphRun(tx, chainRunId);
    const state = locked?.states[nodeId];
    if (locked?.status !== "running" || state?.status !== "running") return null;
    locked.states[nodeId] = outcome.ok
      ? {
          status: "done",
          output: { sent: outcome.sent },
          startedAt: state.startedAt,
          endedAt: now(),
        }
      : { status: "failed", reason: outcome.message, startedAt: state.startedAt, endedAt: now() };
    await deps.jobs.cancelIn(tx, routineChainJobKey(chainRunId, nodeId));
    await saveGraphRun(tx, deps, locked);
    return locked.spaceId;
  });
  if (spaceId) await publishRoutineSignal(deps, spaceId);
  await advanceGraphRun(deps, chainRunId);
}

/** Tells the owner an Ask me waits, and records when while it still does. */
async function notifyGraphAsk(
  deps: RoutineChainDeps,
  chainRunId: string,
  ask: { nodeId: string; question: string },
) {
  if (!(await notifyChainOwner(deps, chainRunId, ask.question, "", "help"))) return;
  const notifiedAt = now();
  await deps.prisma.$transaction(async (tx) => {
    const run = await lockGraphRun(tx, chainRunId);
    const state = run?.states[ask.nodeId];
    if (!run || state?.status !== "waiting") return;
    run.states[ask.nodeId] = { ...state, notifiedAt };
    await tx.routineChainRun.update({
      where: { id: chainRunId },
      data: { state: run.states as Prisma.InputJsonValue },
    });
  });
}

/** Declines an Ask me the owner left unanswered for 7 days; a job that fires early is set again. */
async function expireGraphAsk(deps: RoutineChainDeps, chainRunId: string, nodeId: string) {
  const spaceId = await deps.prisma.$transaction(async (tx) => {
    const run = await lockGraphRun(tx, chainRunId);
    const state = run?.states[nodeId];
    if (run?.status !== "running" || state?.status !== "waiting") return null;
    const since = Date.parse(state.startedAt ?? "");
    if (Date.now() - since < ASK_EXPIRY_MS - TRANSITION_BACKUP_MS) {
      // Fired early (its job was replaced or run by hand): it waits again for the real expiry.
      await deps.jobs.enqueueIn(
        tx,
        routineChainJob(run.id, new Date(since + ASK_EXPIRY_MS), nodeId),
      );
      return null;
    }
    run.states[nodeId] = {
      status: "declined",
      reason: "No answer in 7 days",
      startedAt: state.startedAt,
      endedAt: now(),
    };
    await saveGraphRun(tx, deps, run);
    return run.spaceId;
  });
  if (spaceId) await publishRoutineSignal(deps, spaceId);
}

/**
 * A node's backup job: finishes a send a crash interrupted, declines an Ask me that waited too
 * long, then re-evaluates the run.
 */
export async function resumeGraphNode(deps: RoutineChainDeps, chainRunId: string, nodeId: string) {
  await finishGraphSend(deps, chainRunId, nodeId);
  await expireGraphAsk(deps, chainRunId, nodeId);
  await advanceGraphRun(deps, chainRunId);
}

/** What a node's ended run makes of the node, from its text and any output kept before. */
function settledState(
  node: RoutineNode,
  state: RoutineNodeState,
  outcome: { status: "completed" | "failed" | "stopped"; text: string },
): RoutineNodeState {
  const base = { runId: state.runId, startedAt: state.startedAt, endedAt: now() };
  if (outcome.status === "stopped") return { ...base, status: "cancelled", reason: "Stopped" };
  if (outcome.status === "failed")
    return { ...base, status: "failed", reason: outcome.text || "It failed" };
  if (node.kind === "condition") {
    const answer = parseConditionAnswer(outcome.text);
    if (!answer)
      return { ...base, status: "failed", reason: "The condition got no clear Yes or No" };
    return {
      ...base,
      status: "done",
      output: { answer: answer.yes ? "yes" : "no", reason: answer.reason },
    };
  }
  if (node.kind === "action" && state.output !== undefined)
    return {
      ...base,
      status: "done",
      output: state.output,
      ...(state.truncated ? { truncated: true } : {}),
      ...(state.stub ? { stub: true } : {}),
      ...(state.summary ? { summary: state.summary } : {}),
      ...(state.preview ? { preview: state.preview } : {}),
    };
  // Ended without the call's output: a worker of the previous release ran it as a model turn.
  if (node.kind === "action")
    return {
      ...base,
      status: "failed",
      reason: "This step ran on a server that could not take it",
    };
  return { ...base, status: "done", ...cappedOutput({ result: outcome.text.trim() }) };
}

/**
 * A node's run ended: record its result while the run is running, whatever other nodes are
 * doing, then move the run on. The run row is locked before the node's run, as every transition
 * does. A result delivered again finds the node settled and only re-evaluates the run, which
 * repairs a crash between a settle and its advance.
 */
export async function settleGraphNode(
  deps: RoutineChainDeps,
  run: { id: string; chainRunId: string; nodeId: string },
  outcome: { status: "completed" | "failed" | "stopped"; text: string },
): Promise<void> {
  const recorded = await deps.prisma.$transaction(async (tx) => {
    const graphRun = await lockGraphRun(tx, run.chainRunId);
    if (!(await claimStepResult(tx, run.id))) return null;
    const state = graphRun?.states[run.nodeId];
    const node = graphRun && nodeOf(graphRun, run.nodeId);
    if (graphRun?.status !== "running" || !node) return null;
    if (!onItsRun(state) || state?.runId !== run.id) return null;
    graphRun.states[run.nodeId] = settledState(node, state, outcome);
    await saveGraphRun(tx, deps, graphRun);
    return graphRun.spaceId;
  });
  if (recorded) await publishRoutineSignal(deps, recorded);
  await advanceGraphRun(deps, run.chainRunId);
}

/** An action node's call with its references filled; throws the reason one does not resolve. */
export function graphActionCall(
  row: { graph: unknown; state: unknown; test: boolean },
  run: { id: string; nodeId: string },
): RoutineToolCall | null {
  const graphRun = {
    graph: RoutineGraphSchema.parse(row.graph),
    states: StatesSchema.parse(row.state),
  };
  const node = graphRun.graph.nodes.find((item) => item.id === run.nodeId);
  if (node?.kind !== "action") return null;
  // Stopped, or settled another way: the call must not happen. Thrown, so the run ends. A node
  // held for its approval resumes once that is answered.
  const state = graphRun.states[run.nodeId];
  if (!onItsRun(state) || state?.runId !== run.id)
    throw new Error("This step is no longer running");
  // A run requeued after its call (a worker shutting down) hands back what the call returned.
  const kept =
    state.output !== undefined
      ? { output: state.output as unknown, ...(state.summary ? { summary: state.summary } : {}) }
      : undefined;
  const args = fillRoutineReferences(node.args, scopeOf(graphRun));
  if ("error" in args) throw new Error(args.error);
  return {
    tool: node.tool,
    args: args.value as Record<string, unknown>,
    test: row.test,
    label: routineAction(node.tool)?.label ?? node.tool,
    askFirst: node.askFirst,
    ...(kept ? { kept } : {}),
    ...(state.status === "waiting" ? { held: true } : {}),
  };
}

/**
 * Keeps what an action node's tool returned as the node's output, before its run completes, so
 * the settle that follows (here or after a crash) records the object, not its text.
 */
export async function keepRoutineActionOutput(
  prisma: PrismaClientLike,
  run: {
    id: string;
    trigger: string;
    routineChainRunId: string | null;
    routineStepId: string | null;
  },
  output: unknown,
  /** A test's stand-in for a call it did not make, with what it would do and send. */
  test?: { summary: string; preview?: RoutineNodeState["preview"] },
): Promise<void> {
  const { routineChainRunId: chainRunId, routineStepId: nodeId } = run;
  if (run.trigger !== ROUTINE_STEP_TRIGGER || !chainRunId || !nodeId) return;
  await prisma.$transaction(async (tx) => {
    const graphRun = await lockGraphRun(tx, chainRunId);
    const state = graphRun?.states[nodeId];
    if (!graphRun || state?.status !== "running" || state.runId !== run.id) return;
    graphRun.states[nodeId] = {
      ...state,
      ...cappedOutput(output),
      ...(test
        ? { stub: true, summary: test.summary, ...(test.preview ? { preview: test.preview } : {}) }
        : {}),
    };
    await tx.routineChainRun.update({
      where: { id: chainRunId },
      data: { state: graphRun.states as Prisma.InputJsonValue },
    });
  });
}
