import * as z from "zod";
import { Id } from "../ids.js";
import { RoutineGraphSchema, RoutineNodeStateSchema } from "./routine-graph.js";
import {
  RoutineChainEventSchema,
  RoutineStepSchema,
  RoutineStepStateSchema,
} from "./routine-steps.js";

const RoutineChainRunStatusSchema = z.enum([
  "running",
  "waiting",
  "completed",
  "failed",
  "stopped",
  "declined",
  /** Never started: too many runs of its routine were still running. */
  "skipped",
]);
export type RoutineChainRunStatus = z.infer<typeof RoutineChainRunStatusSchema>;

export const RoutineChainRunSchema = z.object({
  id: Id,
  routineId: Id,
  version: z.number().int(),
  status: RoutineChainRunStatusSchema,
  test: z.boolean(),
  /** For a graph run, its nodes in run order as steps, so older clients list them read-only. */
  steps: z.array(RoutineStepSchema),
  state: z.record(z.string(), RoutineStepStateSchema),
  event: RoutineChainEventSchema,
  /** What started the run: `test` for a test, else the kind of its event. */
  trigger: RoutineChainEventSchema.shape.kind.optional(),
  /** The first node (or step) that failed, in run order. */
  failedNodeId: z.string().optional(),
  /** The ask-me step the run waits on, with the result the owner approves. */
  waiting: z.object({ stepId: z.string(), question: z.string(), result: z.string() }).nullable(),
  /** A graph run's graph as it was when the run started, and each node's state in it. */
  graph: RoutineGraphSchema.optional(),
  nodes: z.record(z.string(), RoutineNodeStateSchema).optional(),
  createdAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type RoutineChainRun = z.infer<typeof RoutineChainRunSchema>;
