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
import type { Prisma } from "@rakazo/db";
import { isUniqueViolation } from "@rakazo/db";
import * as z from "zod";
import { routineRunModelPin } from "../../models/model-selection.js";
import { wakeRun } from "../../runs/wakeups/wake-run.js";
import type { RoutineChainDeps } from "./routine-sends.js";
import {
  emailFromRoutine,
  notifyChainOwner,
  postInRoutineChat,
  wouldSendText,
} from "./routine-sends.js";
import { routineConditionPrompt, routineStepPrompt } from "./routine-step.prompt.js";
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
  | { kind: "notify"; text: string; title: string }
  | { kind: "ask"; question: string }
  | { kind: "email"; nodeId: string };

const now = () => new Date().toISOString();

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
 * What a new run of a graph routine holds, in the transaction that creates it. The routine's row
 * is locked, so concurrent starts count one another: past the cap the run is recorded as skipped
 * with the reason on Start, and nothing runs. Nothing waits for a slot.
 */
export async function graphRunStart(
  tx: Tx,
  routineId: string,
  graph: RoutineGraph,
  event: RoutineChainEvent,
) {
  await tx.$queryRaw`SELECT id FROM routines WHERE id = ${routineId} FOR UPDATE`;
  const running = await tx.routineChainRun.count({ where: { routineId, status: "running" } });
  const data = graphRunData(graph, event);
  if (running < ROUTINE_RUNNING_MAX) return data;
  const start = graph.nodes.find((node) => node.kind === "start");
  const reason = `${ROUTINE_RUNNING_MAX} runs of this routine are still running`;
  return {
    ...data,
    state: (start ? { [start.id]: { status: "skipped", reason } } : {}) as Prisma.InputJsonValue,
    status: "skipped",
    finishedAt: new Date(),
  };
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
  const started = await findStarted();
  if (started) return started.id;
  const row = await deps.prisma
    .$transaction(async (tx) =>
      tx.routineChainRun.create({
        data: {
          spaceId: input.routine.spaceId,
          routineId: input.routine.id,
          userId: input.routine.userId,
          botId: input.routine.botId,
          version: input.version,
          test: input.test ?? false,
          startKey,
          ...(await graphRunStart(tx, input.routine.id, input.graph, input.event)),
        },
        select: { id: true },
      }),
    )
    .catch(async (error: unknown) => {
      // The same delivery arriving twice at once: the other one started it.
      const other = isUniqueViolation(error) ? await findStarted() : null;
      if (!other) throw error;
      return other;
    });
  await advanceGraphRun(deps, row.id);
  return row.id;
}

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
    let moved = false;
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
  if (spaceId) await deps.events.publishSpaceChange?.(spaceId, "routines");
  await Promise.all(
    after.map(async (item) => {
      if (item.kind === "wake") return wakeRun(deps.jobs, item.runId);
      if (item.kind === "posted") return deps.events.notify(item.threadId, item.seq);
      if (item.kind === "notify") return notifyChainOwner(deps, chainRunId, item.text, item.title);
      if (item.kind === "ask") return notifyChainOwner(deps, chainRunId, item.question, "", "help");
      return sendGraphEmail(deps, chainRunId, item.nodeId);
    }),
  );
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
    after.push({ kind: "ask", question: node.question.trim() || node.name });
    // Until the owner answers, the output holds the text they are shown.
    return { status: "waiting", output: { text: asText(show.value) }, startedAt };
  }
  if (node.kind === "send") {
    const content = sendContent(run, node);
    if ("error" in content) return failed(content.error);
    if (run.test) return done({ sent: wouldSendText(node.to, run.event) });
    if (node.to === "chat") {
      const posted = await postInRoutineChat(tx, run, content.text);
      if (!posted) return failed("The chat is gone");
      after.push({ kind: "posted", ...posted });
      return done({ sent: "Posted in your chat" });
    }
    if (node.to === "notify") {
      after.push({ kind: "notify", text: content.text, title: content.title });
      return done({ sent: "Notified you" });
    }
    // Email leaves the database: recorded as started, with a backup of its own that sends it
    // again under the same key, so finishing another node never clears it.
    await deps.jobs.enqueueIn(
      tx,
      routineChainJob(run.id, new Date(Date.now() + SEND_BACKUP_MS), node.id),
    );
    after.push({ kind: "email", nodeId: node.id });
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
  if (!runId) return failed("The bot for this step is gone");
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
    return { prompt: (routineName) => `Run ${label} for the routine "${routineName}".` };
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

/** Sends an email node's text once, records how it went, and moves the run on. */
async function sendGraphEmail(deps: RoutineChainDeps, chainRunId: string, nodeId: string) {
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
  if (node.to !== "email_owner" && node.to !== "email_sender") return;
  const content = sendContent(run, node);
  const outcome =
    "error" in content
      ? ({ ok: false, message: content.error } as const)
      : await emailFromRoutine(deps, chainRunId, {
          to: node.to,
          title: content.title,
          text: content.text,
          key: `routine-send:${chainRunId}:${nodeId}`,
        });
  const spaceId = await deps.prisma.$transaction(async (tx) => {
    const locked = await lockGraphRun(tx, chainRunId);
    const state = locked?.states[nodeId];
    if (locked?.status !== "running" || state?.status !== "running") return null;
    locked.states[nodeId] = outcome.ok
      ? {
          status: "done",
          output: { sent: `Emailed ${outcome.to}` },
          startedAt: state.startedAt,
          endedAt: now(),
        }
      : { status: "failed", reason: outcome.message, startedAt: state.startedAt, endedAt: now() };
    await deps.jobs.cancelIn(tx, routineChainJobKey(chainRunId, nodeId));
    await saveGraphRun(tx, deps, locked);
    return locked.spaceId;
  });
  if (spaceId) await deps.events.publishSpaceChange?.(spaceId, "routines");
  await advanceGraphRun(deps, chainRunId);
}

/** Declines an Ask me the owner left unanswered for 7 days. A job that fires early does nothing. */
async function expireGraphAsk(deps: RoutineChainDeps, chainRunId: string, nodeId: string) {
  const spaceId = await deps.prisma.$transaction(async (tx) => {
    const run = await lockGraphRun(tx, chainRunId);
    const state = run?.states[nodeId];
    if (run?.status !== "running" || state?.status !== "waiting") return null;
    const since = Date.parse(state.startedAt ?? "");
    if (Date.now() - since < ASK_EXPIRY_MS - TRANSITION_BACKUP_MS) return null;
    run.states[nodeId] = {
      status: "declined",
      reason: "No answer in 7 days",
      startedAt: state.startedAt,
      endedAt: now(),
    };
    await saveGraphRun(tx, deps, run);
    return run.spaceId;
  });
  if (spaceId) await deps.events.publishSpaceChange?.(spaceId, "routines");
}

/**
 * A node's backup job: finishes a send a crash interrupted, declines an Ask me that waited too
 * long, then re-evaluates the run.
 */
export async function resumeGraphNode(deps: RoutineChainDeps, chainRunId: string, nodeId: string) {
  await sendGraphEmail(deps, chainRunId, nodeId);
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
    };
  if (node.kind === "action") return { ...base, status: "done", output: outcome.text };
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
    if (state?.status !== "running" || state.runId !== run.id) return null;
    graphRun.states[run.nodeId] = settledState(node, state, outcome);
    await saveGraphRun(tx, deps, graphRun);
    return graphRun.spaceId;
  });
  if (recorded) await deps.events.publishSpaceChange?.(recorded, "routines");
  await advanceGraphRun(deps, run.chainRunId);
}

/** An action node's call with its references filled; throws the reason one does not resolve. */
export function graphActionCall(
  row: { graph: unknown; state: unknown; test: boolean },
  nodeId: string,
): RoutineToolCall | null {
  const run = { graph: RoutineGraphSchema.parse(row.graph), states: StatesSchema.parse(row.state) };
  const node = run.graph.nodes.find((item) => item.id === nodeId);
  if (node?.kind !== "action") return null;
  const args = fillRoutineReferences(node.args, scopeOf(run));
  if ("error" in args) throw new Error(args.error);
  return {
    tool: node.tool,
    args: args.value as Record<string, unknown>,
    test: row.test,
    label: routineAction(node.tool)?.label ?? node.tool,
    askFirst: node.askFirst,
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
  /** A test's stand-in for a call it did not make, with the line that says what it would do. */
  test?: { summary: string },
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
      ...(test ? { stub: true, summary: test.summary } : {}),
    };
    await tx.routineChainRun.update({
      where: { id: chainRunId },
      data: { state: graphRun.states as Prisma.InputJsonValue },
    });
  });
}
