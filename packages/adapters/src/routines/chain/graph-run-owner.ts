import { routineChainJobKey } from "@rakazo/adapter-kit";
import type { RoutineNodeState } from "@rakazo/contracts";
import { ClientError, routineNodesToCancel } from "@rakazo/core";
import { answerHeldRoutineAction } from "./graph-run-approvals.js";
import { advanceGraphRun, lockGraphRun, publishRoutineSignal, saveGraphRun } from "./graph-runs.js";
import type { RoutineChainDeps } from "./routine-sends.js";

const now = () => new Date().toISOString();

/**
 * The owner's answer to one waiting Ask me node: yes with the shown text, or as they edited it,
 * or no, which declines it. Without a node, the one node that waits. An Action held for approval
 * is answered on its card, which resumes its run. A second answer changes nothing.
 */
export async function answerGraphNode(
  deps: RoutineChainDeps,
  input: { chainRunId: string; nodeId?: string; userId: string; yes: boolean; text?: string },
): Promise<{ alreadyAnswered: boolean }> {
  type Held = { spaceId: string; runId: string; approvalId: string };
  const answered = await deps.prisma.$transaction(
    async (tx): Promise<{ held: Held } | { spaceId: string } | null> => {
      const run = await lockGraphRun(tx, input.chainRunId);
      if (!run || run.userId !== input.userId) throw new ClientError("NOT_FOUND", "No such run");
      const waiting = Object.keys(run.states).filter((id) => run.states[id]?.status === "waiting");
      if (!input.nodeId && waiting.length > 1)
        throw new ClientError("BAD_REQUEST", "Pick which step to answer.");
      const nodeId = input.nodeId ?? waiting[0];
      const state = nodeId ? run.states[nodeId] : undefined;
      if (!nodeId || run.status !== "running" || state?.status !== "waiting") return null;
      if (state.approval)
        return state.runId
          ? { held: { spaceId: run.spaceId, runId: state.runId, approvalId: state.approval.id } }
          : null;
      const shown = (state.output as { text?: unknown } | undefined)?.text;
      run.states[nodeId] = input.yes
        ? {
            status: "done",
            output: { answer: "yes", text: input.text ?? (typeof shown === "string" ? shown : "") },
            startedAt: state.startedAt,
            endedAt: now(),
          }
        : { status: "declined", startedAt: state.startedAt, endedAt: now() };
      await deps.jobs.cancelIn(tx, routineChainJobKey(run.id, nodeId));
      await saveGraphRun(tx, deps, run);
      return { spaceId: run.spaceId };
    },
  );
  if (!answered) return { alreadyAnswered: true };
  if ("held" in answered) {
    const card = { ...answered.held, userId: input.userId, yes: input.yes };
    return { alreadyAnswered: !(await answerHeldRoutineAction(deps, card)) };
  }
  await publishRoutineSignal(deps, answered.spaceId);
  await advanceGraphRun(deps, input.chainRunId);
  return { alreadyAnswered: false };
}

/**
 * Stop: every node that is pending, running or waiting is cancelled and the run ends stopped,
 * with each node's backup job gone. Returns the node runs still going, which the caller cancels
 * after this commits; a result they hand back later finds its node settled. Stop again on a
 * stopped run returns its cancelled nodes' runs again, so a crash before they were cancelled is
 * finished by pressing Stop once more.
 */
export async function stopGraphRun(
  deps: RoutineChainDeps,
  input: { chainRunId: string; userId: string },
): Promise<{ runIds: string[] }> {
  const stopped = await deps.prisma.$transaction(async (tx) => {
    const run = await lockGraphRun(tx, input.chainRunId);
    if (!run || run.userId !== input.userId) throw new ClientError("NOT_FOUND", "No such run");
    // Stopped already: its node runs again, so a Stop that died before cancelling them finishes.
    if (run.status !== "running")
      return {
        spaceId: null,
        runIds: Object.values(run.states).flatMap((state) =>
          state.status === "cancelled" && state.runId ? [state.runId] : [],
        ),
      };
    const runIds: string[] = [];
    for (const nodeId of routineNodesToCancel(run.graph, run.states)) {
      const state: RoutineNodeState | undefined = run.states[nodeId];
      if (state?.runId) runIds.push(state.runId);
      run.states[nodeId] = {
        status: "cancelled",
        reason: "Stopped",
        ...(state?.runId ? { runId: state.runId } : {}),
        ...(state?.startedAt ? { startedAt: state.startedAt, endedAt: now() } : {}),
      };
      await deps.jobs.cancelIn(tx, routineChainJobKey(run.id, nodeId));
    }
    await saveGraphRun(tx, deps, run);
    return { spaceId: run.spaceId, runIds };
  });
  if (stopped.spaceId) await publishRoutineSignal(deps, stopped.spaceId);
  return { runIds: stopped.runIds };
}
