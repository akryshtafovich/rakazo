import { ROUTINE_STEP_TRIGGER } from "@rakazo/core";
import type { Prisma } from "@rakazo/db";
import { safeIsSpaceOwner, visibleBotWhere } from "@rakazo/db";
import type { routineRunModelPin } from "../../models/model-selection.js";
import { routineHomeThreadId } from "../routine-thread.js";

type Tx = Prisma.TransactionClient;

/**
 * Queues the run of one step or node of a routine run, in the caller's transaction, and returns
 * its id; the caller wakes it after commit. The nonce makes a second call find the same run. Null
 * when the bot or its chat is gone, or the routine's owner may not use the bot.
 */
export async function createRoutineStepRun(
  tx: Tx,
  chain: { id: string; spaceId: string; routineId: string; userId: string; botId: string },
  step: {
    id: string;
    botId: string;
    clientNonce: string;
    prompt: (routineName: string) => string;
    modelPin?: ReturnType<typeof routineRunModelPin>;
  },
): Promise<string | null> {
  const existing = await tx.run.findFirst({
    where: { spaceId: chain.spaceId, clientNonce: step.clientNonce },
    select: { id: true },
  });
  if (existing) return existing.id;
  const routine = await tx.routine.findUnique({
    where: { id: chain.routineId },
    select: { name: true, threadId: true, memberUserId: true },
  });
  // The run acts as the routine's owner, so only a bot they may use runs a step: a graph or a
  // step saved with a bot they lost, or never had, starts nothing.
  const isOwner = await safeIsSpaceOwner(tx, { spaceId: chain.spaceId, userId: chain.userId });
  const bot = await tx.bot.findFirst({
    where: {
      id: step.botId,
      spaceId: chain.spaceId,
      archivedAt: null,
      ...visibleBotWhere(chain.userId, isOwner),
    },
    select: { id: true },
  });
  if (!routine || !bot) return null;
  const threadId = await routineHomeThreadId(
    tx,
    {
      threadId: step.botId === chain.botId ? routine.threadId : null,
      spaceId: chain.spaceId,
      userId: chain.userId,
      memberUserId: routine.memberUserId,
    },
    step.botId,
  );
  if (!threadId) return null;
  const task = await tx.task.create({
    data: {
      spaceId: chain.spaceId,
      botId: step.botId,
      threadId,
      userId: chain.userId,
      prompt: step.prompt(routine.name),
      status: "queued",
    },
    select: { id: true },
  });
  const run = await tx.run.create({
    data: {
      spaceId: chain.spaceId,
      botId: step.botId,
      threadId,
      taskId: task.id,
      userId: chain.userId,
      status: "queued",
      trigger: ROUTINE_STEP_TRIGGER,
      routineId: chain.routineId,
      routineChainRunId: chain.id,
      routineStepId: step.id,
      clientNonce: step.clientNonce,
      ...step.modelPin,
    },
    select: { id: true },
  });
  return run.id;
}

/** A tool step's or action node's one call; `askFirst` asks the owner whatever approvals allow. */
export type RoutineToolCall = {
  tool: string;
  args: Record<string, unknown>;
  test: boolean;
  label?: string;
  askFirst?: boolean;
  /** What the call already returned, kept on its node before the run was requeued. */
  kept?: { output: unknown; summary?: string };
  /** The node waits for its approval; the run marks it running again before the call. */
  held?: true;
};

/** Marks a step's ended run as handed back; false when it already was, or has not ended. */
export async function claimStepResult(tx: Tx, runId: string): Promise<boolean> {
  const claimed = await tx.run.updateMany({
    where: {
      id: runId,
      trigger: ROUTINE_STEP_TRIGGER,
      status: { in: ["completed", "failed", "cancelled"] },
      botOutcomeReturnedAt: null,
    },
    data: { botOutcomeReturnedAt: new Date() },
  });
  return claimed.count === 1;
}
