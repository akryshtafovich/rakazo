import { routineChainJob, routineChainJobKey } from "@rakazo/adapter-kit";
import type {
  RoutineChainEvent,
  RoutineChainRunStatus,
  RoutineSendStep,
  RoutineStep,
  RoutineStepStates,
} from "@rakazo/contracts";
import {
  RoutineChainEventSchema,
  RoutineStepSchema,
  RoutineStepStateSchema,
} from "@rakazo/contracts";
import {
  ClientError,
  conditionAnswer,
  earlierRoutineResults,
  fillRoutineTemplates,
  findRoutineStep,
  nextRoutineStep,
  parseConditionAnswer,
  ROUTINE_STEP_TRIGGER,
  routineResultBefore,
  untakenBranchSteps,
} from "@rakazo/core";
import type { Prisma } from "@rakazo/db";
import { isUniqueViolation } from "@rakazo/db";
import { getLogger } from "@rakazo/logging";
import * as z from "zod";
import { routineRunModelPin } from "../../models/model-selection.js";
import { wakeRun } from "../../runs/wakeups/wake-run.js";
import { answerGraphNode, stopGraphRun } from "./graph-run-owner.js";
import {
  advanceGraphRun,
  closeOldReleaseRuns,
  graphActionCall,
  isGraphRun,
  settleGraphNode,
} from "./graph-runs.js";
import type { RoutineChainDeps } from "./routine-sends.js";
import {
  emailedText,
  emailFromRoutine,
  notifyChainOwner,
  postInRoutineChat,
  wouldSendText,
} from "./routine-sends.js";
import { routineConditionPrompt, routineStepPrompt } from "./routine-step.prompt.js";
import type { RoutineToolCall } from "./step-runs.js";
import { claimStepResult, createRoutineStepRun } from "./step-runs.js";

export type { RoutineChainDeps } from "./routine-sends.js";

/** How long a send waits before its backup finishes it: a send that crashed mid-way. */
const SEND_BACKUP_MS = 5 * 60_000;
/** Steps one advance may finish at once without a run of their own, as a guard on a bad chain. */
const INSTANT_STEPS_MAX = 40;
const RESULT_MAX_CHARS = 20_000;

const StepsSchema = z.array(RoutineStepSchema);
const StatesSchema = z.record(z.string(), RoutineStepStateSchema);

type ChainRow = {
  id: string;
  spaceId: string;
  routineId: string;
  userId: string;
  botId: string;
  version: number;
  status: string;
  test: boolean;
  steps: RoutineStep[];
  state: RoutineStepStates;
  event: RoutineChainEvent;
  waitingStepId: string | null;
  createdAt: Date;
  finishedAt: Date | null;
};

type Tx = Prisma.TransactionClient;

const now = () => new Date().toISOString();

async function lockChain(tx: Tx, id: string): Promise<ChainRow | null> {
  await tx.$queryRaw`SELECT id FROM routine_chain_runs WHERE id = ${id} FOR UPDATE`;
  const row = await tx.routineChainRun.findUnique({ where: { id } });
  if (!row) return null;
  return {
    ...row,
    steps: StepsSchema.parse(row.steps),
    state: StatesSchema.parse(row.state),
    event: RoutineChainEventSchema.parse(row.startEvent),
  };
}

function saveState(tx: Tx, chain: ChainRow, data: Prisma.RoutineChainRunUpdateInput = {}) {
  return tx.routineChainRun.update({
    where: { id: chain.id },
    data: { state: chain.state as Prisma.InputJsonValue, ...data },
  });
}

/** Starts a run of the given steps and its first step at once. */
export async function startChainRun(
  deps: RoutineChainDeps,
  input: {
    routine: { id: string; spaceId: string; userId: string; botId: string };
    steps: RoutineStep[];
    version: number;
    event: RoutineChainEvent;
    test?: boolean;
    /** The delivery that starts it: a retried delivery finds the run it already started. */
    startKey?: string;
  },
): Promise<string> {
  if (input.startKey) {
    const started = await deps.prisma.routineChainRun.findUnique({
      where: { routineId_startKey: { routineId: input.routine.id, startKey: input.startKey } },
      select: { id: true },
    });
    if (started) return started.id;
  }
  const row = await deps.prisma.routineChainRun
    .create({
      data: {
        spaceId: input.routine.spaceId,
        routineId: input.routine.id,
        userId: input.routine.userId,
        botId: input.routine.botId,
        version: input.version,
        steps: input.steps as Prisma.InputJsonValue,
        state: {},
        status: "running",
        test: input.test ?? false,
        startEvent: input.event as Prisma.InputJsonValue,
        startKey: input.startKey ?? null,
      },
      select: { id: true },
    })
    .catch(async (error: unknown) => {
      // The same delivery arriving twice at once: the other one started it.
      if (!input.startKey || !isUniqueViolation(error)) throw error;
      return deps.prisma.routineChainRun.findUniqueOrThrow({
        where: { routineId_startKey: { routineId: input.routine.id, startKey: input.startKey } },
        select: { id: true },
      });
    });
  await advanceChainRun(deps, row.id);
  return row.id;
}

type AfterCommit =
  | { kind: "wake"; runId: string }
  | { kind: "email"; step: RoutineSendStep; text: string }
  | { kind: "notify"; text: string }
  | { kind: "posted"; threadId: string; seq: number }
  | { kind: "again" }
  | { kind: "stop" };

/**
 * Moves a run on from what its states record. Safe to call any number of times: a step that
 * already has a run, or a send already made, is left alone.
 */
export async function advanceChainRun(deps: RoutineChainDeps, chainRunId: string): Promise<void> {
  if (await isGraphRun(deps.prisma, chainRunId)) return advanceGraphRun(deps, chainRunId);
  if (await closeOldReleaseRuns(deps.prisma, { id: chainRunId })) return;
  for (let instant = 0; instant < INSTANT_STEPS_MAX; instant++) {
    const outcome = await deps.prisma.$transaction((tx) => advanceOnce(tx, deps, chainRunId));
    if (outcome.changed) await publish(deps, outcome.spaceId);
    const after = outcome.after;
    if (after.kind === "stop") return;
    if (after.kind === "again") continue;
    if (after.kind === "wake") {
      await wakeRun(deps.jobs, after.runId);
      return;
    }
    if (after.kind === "posted") {
      await deps.events.notify(after.threadId, after.seq);
      continue;
    }
    if (after.kind === "notify") {
      await notifyChainOwner(deps, chainRunId, after.text);
      continue;
    }
    await sendChainEmail(deps, chainRunId, after.step, after.text);
  }
  getLogger().warn("routine chain made no progress", { chainRunId });
}

async function publish(deps: RoutineChainDeps, spaceId: string) {
  await deps.events.publishSpaceChange?.(spaceId, "routines");
}

async function advanceOnce(
  tx: Tx,
  deps: RoutineChainDeps,
  chainRunId: string,
): Promise<{ after: AfterCommit; changed: boolean; spaceId: string }> {
  const chain = await lockChain(tx, chainRunId);
  if (chain?.status !== "running")
    return { after: { kind: "stop" }, changed: false, spaceId: chain?.spaceId ?? "" };
  const done = (after: AfterCommit) => ({ after, changed: true, spaceId: chain.spaceId });
  const next = nextRoutineStep(chain.steps, chain.state);
  if (next.kind === "busy")
    return { after: { kind: "stop" }, changed: false, spaceId: chain.spaceId };
  if (next.kind !== "start") {
    const status: RoutineChainRunStatus =
      next.kind === "completed" ? "completed" : next.kind === "failed" ? "failed" : "declined";
    await saveState(tx, chain, { status, finishedAt: new Date(), waitingStepId: null });
    await deps.jobs.cancelIn(tx, routineChainJobKey(chain.id));
    return done({ kind: "stop" });
  }
  const step = next.step;
  if (step.kind === "ask") {
    chain.state[step.id] = { status: "waiting", startedAt: now() };
    await saveState(tx, chain, { status: "waiting", waitingStepId: step.id });
    return done({ kind: "stop" });
  }
  if (step.kind === "send") return done(await startSend(tx, deps, chain, step));
  const runId = await createStepRun(tx, chain, step);
  if (!runId) {
    chain.state[step.id] = {
      status: "failed",
      reason: "The bot for this step is gone or is not one you can use",
      endedAt: now(),
    };
    await saveState(tx, chain);
    return done({ kind: "again" });
  }
  chain.state[step.id] = { status: "running", runId, startedAt: now() };
  await saveState(tx, chain);
  return done({ kind: "wake", runId });
}

async function createStepRun(
  tx: Tx,
  chain: ChainRow,
  step: Extract<RoutineStep, { kind: "bot" | "tool" | "condition" }>,
): Promise<string | null> {
  const names = await botNames(tx, chain);
  const earlier = earlierRoutineResults(chain.steps, chain.state, step.id).map((item) => ({
    botName: names.get(item.step.botId) ?? "A bot",
    result: item.result,
  }));
  return createRoutineStepRun(tx, chain, {
    id: step.id,
    botId: step.kind === "condition" ? chain.botId : step.botId,
    clientNonce: `routine-step:${chain.id}:${step.id}`,
    prompt: (routineName) =>
      step.kind === "tool"
        ? `Run ${step.tool} for the routine "${routineName}".`
        : step.kind === "bot"
          ? routineStepPrompt({
              routineName,
              instruction: step.instruction,
              event: chain.event,
              earlier,
            })
          : routineConditionPrompt({
              routineName,
              question: step.question,
              event: chain.event,
              earlier,
            }),
    ...(step.kind === "bot" ? { modelPin: routineRunModelPin(step) } : {}),
  });
}

async function botNames(tx: Tx, chain: ChainRow): Promise<Map<string, string>> {
  const ids = [
    ...new Set(
      chain.steps
        .flatMap(function all(step): RoutineStep[] {
          return step.kind === "condition"
            ? [step, ...step.yes.flatMap(all), ...step.no.flatMap(all)]
            : [step];
        })
        .flatMap((step) => (step.kind === "bot" || step.kind === "tool" ? [step.botId] : [])),
    ),
  ];
  const bots = await tx.bot.findMany({
    where: { id: { in: ids }, spaceId: chain.spaceId },
    select: { id: true, name: true },
  });
  return new Map(bots.map((bot) => [bot.id, bot.name]));
}

async function startSend(
  tx: Tx,
  deps: RoutineChainDeps,
  chain: ChainRow,
  step: RoutineSendStep,
): Promise<AfterCommit> {
  const text = routineResultBefore(chain.steps, chain.state, step.id).slice(0, RESULT_MAX_CHARS);
  const finish = async (result: string) => {
    chain.state[step.id] = { status: "done", result, startedAt: now(), endedAt: now() };
    await saveState(tx, chain);
  };
  if (chain.test) {
    await finish(wouldSendText(step.to, chain.event));
    return { kind: "again" };
  }
  if (step.to === "chat") {
    const posted = await postInRoutineChat(tx, chain, text);
    if (!posted) {
      chain.state[step.id] = { status: "failed", reason: "The chat is gone", endedAt: now() };
      await saveState(tx, chain);
      return { kind: "again" };
    }
    await finish("Posted in your chat");
    if (posted.echo) return { kind: "again" };
    return { kind: "posted", threadId: posted.threadId, seq: posted.seq };
  }
  if (step.to === "notify") {
    await finish("Notified you");
    return { kind: "notify", text };
  }
  // Email leaves the database, so it is recorded as started with a backup that finishes it.
  chain.state[step.id] = { status: "running", startedAt: now() };
  await saveState(tx, chain);
  await deps.jobs.enqueueIn(tx, routineChainJob(chain.id, new Date(Date.now() + SEND_BACKUP_MS)));
  return { kind: "email", step, text };
}

/** Sends a send step's email once: the key makes a repeat after a crash a no-op. */
async function sendChainEmail(
  deps: RoutineChainDeps,
  chainRunId: string,
  step: RoutineSendStep,
  text: string,
): Promise<void> {
  if (step.to !== "email_owner" && step.to !== "email_sender") return;
  const outcome = await emailFromRoutine(deps, chainRunId, {
    to: step.to,
    text,
    key: `routine-send:${chainRunId}:${step.id}`,
  });
  await deps.prisma.$transaction(async (tx) => {
    const locked = await lockChain(tx, chainRunId);
    if (locked?.status !== "running" || locked.state[step.id]?.status !== "running") return;
    locked.state[step.id] = outcome.ok
      ? {
          status: "done",
          result: emailedText(outcome),
          startedAt: locked.state[step.id]?.startedAt,
          endedAt: now(),
        }
      : { status: "failed", reason: outcome.message, endedAt: now() };
    await saveState(tx, locked);
    await deps.jobs.cancelIn(tx, routineChainJobKey(chainRunId));
  });
}

/**
 * A step's run ended: record its result and move on. Each run is settled once, here or by the
 * reconciler after a crash, guarded by the run's returned mark.
 */
export async function settleChainStep(
  deps: RoutineChainDeps,
  run: { id: string },
  outcome: { status: "completed" | "failed" | "stopped"; text: string },
): Promise<void> {
  const link = await deps.prisma.run.findUnique({
    where: { id: run.id },
    select: { routineChainRunId: true, routineStepId: true },
  });
  if (!link?.routineChainRunId || !link.routineStepId) return;
  const chainRunId = link.routineChainRunId;
  const stepId = link.routineStepId;
  if (await isGraphRun(deps.prisma, chainRunId))
    return settleGraphNode(deps, { id: run.id, chainRunId, nodeId: stepId }, outcome);
  const settled = await deps.prisma.$transaction(async (tx) => {
    // The run before its step's run, as every transition locks them.
    const chain = await lockChain(tx, chainRunId);
    if (!(await claimStepResult(tx, run.id))) return false;
    if (chain?.status !== "running") return false;
    const step = findRoutineStep(chain.steps, stepId);
    if (!step || chain.state[stepId]?.runId !== run.id) return false;
    const base = { runId: run.id, startedAt: chain.state[stepId]?.startedAt, endedAt: now() };
    if (outcome.status === "stopped") {
      chain.state[stepId] = { ...base, status: "failed", reason: "Stopped" };
      await saveState(tx, chain, { status: "stopped", finishedAt: new Date() });
      return true;
    }
    if (outcome.status === "failed") {
      chain.state[stepId] = { ...base, status: "failed", reason: outcome.text || "It failed" };
    } else if (step.kind === "condition") {
      const answer = parseConditionAnswer(outcome.text);
      if (!answer) {
        chain.state[stepId] = {
          ...base,
          status: "failed",
          reason: "The condition got no clear Yes or No",
        };
      } else {
        chain.state[stepId] = {
          ...base,
          status: "done",
          result: answer.yes ? "Yes" : "No",
          reason: answer.reason,
        };
        for (const skipped of untakenBranchSteps(
          step,
          conditionAnswer(chain.state[stepId]) === true,
        ))
          chain.state[skipped.id] = { status: "skipped" };
      }
    } else {
      chain.state[stepId] = {
        ...base,
        status: "done",
        result: outcome.text.trim().slice(0, RESULT_MAX_CHARS),
      };
    }
    await saveState(tx, chain);
    return true;
  });
  if (settled) await advanceChainRun(deps, chainRunId);
}

/**
 * The one call a tool step's run makes instead of a model turn, its arguments filled from what
 * started the run and the result before the step; null for any other run. A test run only tries
 * it: a tool that may change something is described, not called.
 */
export async function routineToolStepCall(
  prisma: RoutineChainDeps["prisma"],
  run: {
    id: string;
    trigger: string;
    routineChainRunId: string | null;
    routineStepId: string | null;
  },
): Promise<RoutineToolCall | null> {
  if (run.trigger !== ROUTINE_STEP_TRIGGER || !run.routineChainRunId || !run.routineStepId)
    return null;
  const row = await prisma.routineChainRun.findUnique({
    where: { id: run.routineChainRunId },
    select: { steps: true, graph: true, state: true, startEvent: true, test: true },
  });
  if (!row) return null;
  if (row.graph != null) return graphActionCall(row, { id: run.id, nodeId: run.routineStepId });
  const steps = StepsSchema.parse(row.steps);
  const step = findRoutineStep(steps, run.routineStepId);
  if (step?.kind !== "tool") return null;
  const args = fillRoutineTemplates(step.args, {
    previous: routineResultBefore(steps, StatesSchema.parse(row.state), step.id),
    start: RoutineChainEventSchema.parse(row.startEvent).text,
  }) as Record<string, unknown>;
  return { tool: step.tool, args, test: row.test };
}

/**
 * The owner's yes or no to a waiting run, or to one Ask me node of a graph run; a second answer
 * changes nothing.
 */
export async function answerChainRun(
  deps: RoutineChainDeps,
  input: {
    chainRunId: string;
    nodeId?: string;
    userId: string;
    yes: boolean;
    text?: string;
    result?: string;
  },
): Promise<{ alreadyAnswered: boolean }> {
  const text = input.text ?? input.result;
  if (await isGraphRun(deps.prisma, input.chainRunId))
    return answerGraphNode(deps, { ...input, ...(text !== undefined ? { text } : {}) });
  const answered = await deps.prisma.$transaction(async (tx) => {
    const chain = await lockChain(tx, input.chainRunId);
    if (!chain || chain.userId !== input.userId) throw new ClientError("NOT_FOUND", "No such run");
    if (chain.status !== "waiting" || !chain.waitingStepId) return false;
    const stepId = chain.waitingStepId;
    const startedAt = chain.state[stepId]?.startedAt;
    chain.state[stepId] = input.yes
      ? {
          status: "done",
          startedAt,
          endedAt: now(),
          ...(text !== undefined ? { result: text } : {}),
        }
      : { status: "declined", startedAt, endedAt: now() };
    await saveState(tx, chain, {
      status: input.yes ? "running" : "declined",
      waitingStepId: null,
      ...(input.yes ? {} : { finishedAt: new Date() }),
    });
    return chain.spaceId;
  });
  if (!answered) return { alreadyAnswered: true };
  await publish(deps, answered);
  if (input.yes) await advanceChainRun(deps, input.chainRunId);
  return { alreadyAnswered: false };
}

/** The backup for a send a crash interrupted: sends it, with its key, then moves the run on. */
export async function resumeChainSend(deps: RoutineChainDeps, chainRunId: string): Promise<void> {
  const row = await deps.prisma.routineChainRun.findUnique({ where: { id: chainRunId } });
  // A graph run's sends have backups of their own (resumeGraphNode).
  if (row?.status !== "running" || row.graph != null) return;
  const steps = StepsSchema.parse(row.steps);
  const state = StatesSchema.parse(row.state);
  const next = nextRoutineStep(steps, state);
  if (next.kind !== "busy") return;
  const step = findRoutineStep(steps, next.stepId);
  if (step?.kind !== "send" || state[step.id]?.status !== "running") return;
  await sendChainEmail(deps, chainRunId, step, routineResultBefore(steps, state, step.id));
  await advanceChainRun(deps, chainRunId);
}

/**
 * Stop: ends a running or waiting run as stopped, with what it was doing marked so. Returns the
 * step runs still going, which the caller cancels after this commits.
 */
export async function stopChainRun(
  deps: RoutineChainDeps,
  input: { chainRunId: string; userId: string },
): Promise<{ runIds: string[] }> {
  if (await isGraphRun(deps.prisma, input.chainRunId)) return stopGraphRun(deps, input);
  const stopped = await deps.prisma.$transaction(async (tx) => {
    const chain = await lockChain(tx, input.chainRunId);
    if (!chain || chain.userId !== input.userId) throw new ClientError("NOT_FOUND", "No such run");
    // Stopped already: its step runs again, so a Stop that died before cancelling them finishes.
    if (chain.status === "stopped")
      return {
        spaceId: null,
        runIds: Object.values(chain.state).flatMap((state) =>
          state.reason === "Stopped" && state.runId ? [state.runId] : [],
        ),
      };
    if (chain.status !== "running" && chain.status !== "waiting") return null;
    const runIds: string[] = [];
    for (const [id, state] of Object.entries(chain.state)) {
      if (state.status !== "running" && state.status !== "waiting") continue;
      if (state.runId) runIds.push(state.runId);
      chain.state[id] = { ...state, status: "failed", reason: "Stopped", endedAt: now() };
    }
    await saveState(tx, chain, { status: "stopped", finishedAt: new Date(), waitingStepId: null });
    await deps.jobs.cancelIn(tx, routineChainJobKey(chain.id));
    return { spaceId: chain.spaceId, runIds };
  });
  if (!stopped) return { runIds: [] };
  if (stopped.spaceId) await publish(deps, stopped.spaceId);
  return { runIds: stopped.runIds };
}
