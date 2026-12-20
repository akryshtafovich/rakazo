import type { Prisma } from "@rakazo/db";
import { wakeRun } from "../../runs/wakeups/wake-run.js";
import { lockGraphRun, publishRoutineSignal } from "./graph-runs.js";
import type { RoutineChainDeps } from "./routine-sends.js";

type StepRun = { id: string; routineChainRunId: string | null; routineStepId: string | null };

/**
 * Moves an Action node between running and waiting for its approval, under the run's row lock:
 * only while the node is on this run. `approvalId` is the approval card's message; null resumes
 * the node once its card was answered, however it was.
 */
async function markHeld(
  deps: Pick<RoutineChainDeps, "prisma" | "events">,
  run: StepRun,
  approvalId: string | null,
) {
  const { routineChainRunId: chainRunId, routineStepId: nodeId } = run;
  if (!chainRunId || !nodeId) return;
  const spaceId = await deps.prisma.$transaction(async (tx) => {
    const graphRun = await lockGraphRun(tx, chainRunId);
    const state = graphRun?.states[nodeId];
    if (graphRun?.status !== "running" || !state || state.runId !== run.id) return null;
    if (approvalId) {
      if (state.status !== "running") return null;
      graphRun.states[nodeId] = { ...state, status: "waiting", approval: { id: approvalId } };
    } else {
      if (state.status !== "waiting" || !state.approval) return null;
      const { approval: _answered, ...rest } = state;
      graphRun.states[nodeId] = { ...rest, status: "running" };
    }
    await tx.routineChainRun.update({
      where: { id: chainRunId },
      data: { state: graphRun.states as Prisma.InputJsonValue },
    });
    return graphRun.spaceId;
  });
  if (spaceId) await publishRoutineSignal(deps, spaceId);
}

/** An Action node's call paused for approval: the node waits on the card the pause just wrote. */
export async function holdRoutineActionForApproval(
  deps: Pick<RoutineChainDeps, "prisma" | "events">,
  run: StepRun,
): Promise<void> {
  const card = await deps.prisma.message.findFirst({
    where: { runId: run.id },
    orderBy: { seq: "desc" },
    select: { id: true },
  });
  if (card) await markHeld(deps, run, card.id);
}

/** The held node's run resumed after its card was answered: the node is running again. */
export const resumeHeldRoutineAction = (
  deps: Pick<RoutineChainDeps, "prisma" | "events">,
  run: StepRun,
) => markHeld(deps, run, null);

/**
 * The owner's answer to an Action node held for approval, given on the routine: allows the call
 * once or denies it, in the chat the card is in, and wakes the run. False when the card was
 * already answered.
 */
export async function answerHeldRoutineAction(
  deps: RoutineChainDeps,
  held: { spaceId: string; runId: string; approvalId: string; userId: string; yes: boolean },
): Promise<boolean> {
  const run = await deps.prisma.run.findFirst({
    where: { id: held.runId, spaceId: held.spaceId },
    select: { threadId: true },
  });
  if (!run) return false;
  const answered = await deps.events.answerRunInput({
    spaceId: held.spaceId,
    threadId: run.threadId,
    runId: held.runId,
    messageId: held.approvalId,
    answeredByUserId: held.userId,
    answer: held.yes ? "allow" : "deny",
  });
  if (answered) await wakeRun(deps.jobs, held.runId);
  return Boolean(answered);
}
