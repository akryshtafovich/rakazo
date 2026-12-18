import { RoutineChainEventSchema, RoutineGraphSchema, RoutineStepSchema } from "@rakazo/contracts";
import { approvalTrigger, findRoutineStep, ROUTINE_STEP_TRIGGER } from "@rakazo/core";
import type { PrismaClient } from "@rakazo/db";
import * as z from "zod";

/**
 * The trigger a run is judged under (see approvalTrigger) and, for a step of a chain started from
 * outside, the owner's own words for it: the step's (or graph node's) instruction or question as
 * saved when the chain started.
 */
export async function runApprovalTrigger(
  prisma: Pick<PrismaClient, "routineChainRun">,
  run: { trigger: string; routineChainRunId: string | null; routineStepId: string | null },
): Promise<{ trigger: string; stepOwnerWords?: string }> {
  if (run.trigger !== ROUTINE_STEP_TRIGGER) return { trigger: run.trigger };
  const chain = run.routineChainRunId
    ? await prisma.routineChainRun.findUnique({
        where: { id: run.routineChainRunId },
        select: { startEvent: true, steps: true, graph: true },
      })
    : null;
  const start = RoutineChainEventSchema.safeParse(chain?.startEvent).data?.kind;
  const trigger = approvalTrigger(run.trigger, start);
  if (trigger === run.trigger) return { trigger };
  const graph = RoutineGraphSchema.safeParse(chain?.graph).data;
  const steps = z.array(RoutineStepSchema).safeParse(chain?.steps).data ?? [];
  const step = !run.routineStepId
    ? undefined
    : graph
      ? graph.nodes.find((node) => node.id === run.routineStepId)
      : findRoutineStep(steps, run.routineStepId);
  const stepOwnerWords =
    step?.kind === "bot" ? step.instruction : step?.kind === "condition" ? step.question : "";
  return { trigger, stepOwnerWords };
}
