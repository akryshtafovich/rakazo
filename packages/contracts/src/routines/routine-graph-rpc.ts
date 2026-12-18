import { oc } from "@orpc/contract";
import * as z from "zod";
import { Id } from "../ids.js";
import { RoutineChainRunSchema } from "./routine-chain-runs.js";
import {
  RoutineGraphIssueSchema,
  RoutineGraphLayoutSchema,
  RoutineGraphSchema,
  RoutineNodeOutputSchema,
} from "./routine-graph.js";

/** A routine as the canvas edits it. Every routine reads as a graph: a tree is converted. */
const RoutineGraphEditorSchema = z.object({
  routineId: Id,
  /** The live graph; for a routine never turned on, the graph it was created with. */
  graph: RoutineGraphSchema,
  /** Changes that are not live yet. */
  draftGraph: RoutineGraphSchema.nullable(),
  /** Where each node of the draft, else the live graph, sits; laid out by depth when unsaved. */
  layout: RoutineGraphLayoutSchema,
  /** What stops the draft, else the live graph, from going live; each on its node. */
  issues: z.array(RoutineGraphIssueSchema),
  /** Each node's output fields a later node may refer to; null when any field may be named. */
  outputs: z.record(z.string(), z.array(RoutineNodeOutputSchema).nullable()),
  /** Whether it was ever turned on. */
  live: z.boolean(),
  version: z.number().int(),
});

export const routineGraphRpc = {
  graph: oc.input(z.object({ routineId: Id })).output(RoutineGraphEditorSchema),
  /** Stores the graph as the draft, names deduplicated; a draft may hold issues. */
  saveGraph: oc
    .input(z.object({ routineId: Id, graph: RoutineGraphSchema }))
    .output(RoutineGraphEditorSchema),
  /** Node positions, kept apart from versions: saving them never makes a draft. */
  saveLayout: oc
    .input(z.object({ routineId: Id, layout: RoutineGraphLayoutSchema }))
    .output(z.object({ ok: z.literal(true) })),
  /** Cancels what a run is doing and what it would still do; the run ends stopped. */
  stopChainRun: oc.input(z.object({ chainRunId: Id })).output(RoutineChainRunSchema),
};
