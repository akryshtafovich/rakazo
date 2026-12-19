import * as z from "zod";
import { Id, ThinkingLevelSchema } from "../ids.js";
import { ROUTINE_STEP_TEXT_MAX_LENGTH } from "./routine-steps.js";

const ROUTINE_GRAPH_NODES_MAX = 40;
const ROUTINE_GRAPH_EDGES_MAX = 80;
const ROUTINE_NODE_NAME_MAX_LENGTH = 60;
const ROUTINE_NODE_QUESTION_MAX_LENGTH = 500;
const ROUTINE_NODE_TITLE_MAX_LENGTH = 200;

/** Letters, digits, `_` and `-`, so a reference `{{node_id.field}}` never needs quoting. */
const ROUTINE_NODE_ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;
const NodeId = z.string().regex(ROUTINE_NODE_ID_PATTERN, "Not a step id");

/**
 * What a graph routine and a graph run hold in their tree `steps` column. The previous release
 * fails to parse it, so it refuses the routine loudly instead of running or finishing it; an
 * empty list would read as a finished chain there.
 */
export const ROUTINE_GRAPH_STEPS_SENTINEL = [{ id: "graph", kind: "graph" }] as const;

/** What can start a run, as the Start node reads it. */
const ROUTINE_START_TRIGGERS = [
  "schedule",
  "manual",
  "webhook",
  "git",
  "email",
  "chat",
  "watch",
] as const;
export type RoutineStartTrigger = (typeof ROUTINE_START_TRIGGERS)[number];

const base = {
  id: NodeId,
  /** Unique in the routine; the server fills a blank one and dedupes on save. */
  name: z.string().trim().max(ROUTINE_NODE_NAME_MAX_LENGTH),
};
const Text = z.string().max(ROUTINE_STEP_TEXT_MAX_LENGTH);
const Question = z.string().max(ROUTINE_NODE_QUESTION_MAX_LENGTH);

/** A view of the routine's triggers, which keep their own columns. */
const RoutineStartNodeSchema = z.object({ ...base, kind: z.literal("start") });

const RoutineBotNodeSchema = z.object({
  ...base,
  kind: z.literal("bot"),
  botId: Id,
  instruction: Text,
  /** Null runs the step on its bot's model. */
  modelProvider: z.string().trim().min(1).max(80).nullable().default(null),
  modelId: z.string().trim().min(1).max(200).nullable().default(null),
  thinkingLevel: ThinkingLevelSchema.nullable().default(null),
});

/** One call of one of its bot's tools, without a model. String arguments may hold references. */
const RoutineActionNodeSchema = z.object({
  ...base,
  kind: z.literal("action"),
  botId: Id,
  /** Empty in a draft that has not picked its tool yet. */
  tool: z.string().trim().max(200),
  args: z
    .record(z.string(), z.json())
    .default({})
    .refine(
      (args) => JSON.stringify(args).length <= ROUTINE_STEP_TEXT_MAX_LENGTH,
      `An action's fields hold at most ${ROUTINE_STEP_TEXT_MAX_LENGTH} characters`,
    ),
  /** Ask the owner before the call even where approvals would let it run. */
  askFirst: z.boolean().default(true),
});

/** A bot answers the question yes or no; the run follows the matching port. */
const RoutineConditionNodeSchema = z.object({
  ...base,
  kind: z.literal("condition"),
  botId: Id,
  question: Question,
});

/** Shows the owner a text they may edit, and waits for their yes. */
const RoutineAskNodeSchema = z.object({
  ...base,
  kind: z.literal("ask"),
  show: Text,
  question: Question,
});

const RoutineSendNodeSchema = z.object({
  ...base,
  kind: z.literal("send"),
  to: z.enum(["chat", "email_owner", "email_sender", "notify"]),
  title: z.string().max(ROUTINE_NODE_TITLE_MAX_LENGTH).default(""),
  text: Text,
});

const RoutineNodeSchema = z.discriminatedUnion("kind", [
  RoutineStartNodeSchema,
  RoutineBotNodeSchema,
  RoutineActionNodeSchema,
  RoutineConditionNodeSchema,
  RoutineAskNodeSchema,
  RoutineSendNodeSchema,
]);
export type RoutineNode = z.infer<typeof RoutineNodeSchema>;
export type RoutineNodeKind = RoutineNode["kind"];

const RoutineEdgeSchema = z.object({
  id: NodeId,
  from: NodeId,
  /** `yes` and `no` leave a condition; every other node has the one port `out`. */
  port: z.enum(["out", "yes", "no"]),
  to: NodeId,
});
export type RoutineEdge = z.infer<typeof RoutineEdgeSchema>;

type GraphShape = { nodes: readonly { id: string }[]; edges: readonly RoutineEdge[] };

/** Node ids in an order where every edge points forward; null when the graph has a loop. */
export function routineGraphOrder(graph: GraphShape): string[] | null {
  const incoming = new Map(graph.nodes.map((node) => [node.id, 0]));
  for (const edge of graph.edges) incoming.set(edge.to, (incoming.get(edge.to) ?? 0) + 1);
  const ready = graph.nodes.filter((node) => incoming.get(node.id) === 0).map((node) => node.id);
  const order: string[] = [];
  while (ready.length) {
    const id = ready.shift() as string;
    order.push(id);
    for (const edge of graph.edges) {
      if (edge.from !== id) continue;
      const left = (incoming.get(edge.to) ?? 0) - 1;
      incoming.set(edge.to, left);
      if (left === 0) ready.push(edge.to);
    }
  }
  return order.length === graph.nodes.length ? order : null;
}

/**
 * What no editor sends. Gaps a draft may still have (a node nothing reaches, a blank field, a
 * bad reference) are issues the server lists instead, so a draft saves while it is being built.
 */
function graphShapeIssues(graph: { nodes: RoutineNode[]; edges: RoutineEdge[] }): string[] {
  const issues: string[] = [];
  const kinds = new Map<string, RoutineNodeKind>();
  for (const node of graph.nodes) {
    if (kinds.has(node.id)) issues.push(`Two steps share the id ${node.id}`);
    kinds.set(node.id, node.kind);
  }
  const starts = graph.nodes.filter((node) => node.kind === "start").length;
  if (starts !== 1) issues.push("A routine has exactly one Start");
  const edgeIds = new Set<string>();
  const lines = new Set<string>();
  const ports = new Set<string>();
  for (const edge of graph.edges) {
    if (edgeIds.has(edge.id)) issues.push(`Two lines share the id ${edge.id}`);
    edgeIds.add(edge.id);
    const from = kinds.get(edge.from);
    const to = kinds.get(edge.to);
    if (!from || !to) {
      issues.push(`Line ${edge.id} joins a step that is not in this routine`);
      continue;
    }
    if (to === "start") issues.push("Nothing leads into Start");
    if (edge.from === edge.to) issues.push("A step cannot lead to itself");
    if ((from === "condition") !== (edge.port !== "out"))
      issues.push(
        from === "condition"
          ? "A condition's lines leave from Yes or No"
          : "Only a condition has Yes and No",
      );
    const line = `${edge.from}:${edge.port}:${edge.to}`;
    if (lines.has(line)) issues.push("The same line is drawn twice");
    lines.add(line);
    if (from === "condition") {
      const port = `${edge.from}:${edge.port}`;
      if (ports.has(port)) issues.push("A condition's Yes and No each lead to one step");
      ports.add(port);
    }
  }
  if (!issues.length && !routineGraphOrder(graph)) issues.push("The routine has a loop");
  return issues;
}

export const RoutineGraphSchema = z
  .object({
    nodes: z.array(RoutineNodeSchema).min(1).max(ROUTINE_GRAPH_NODES_MAX),
    edges: z.array(RoutineEdgeSchema).max(ROUTINE_GRAPH_EDGES_MAX),
  })
  .superRefine((graph, ctx) => {
    for (const message of new Set(graphShapeIssues(graph)))
      ctx.addIssue({ code: "custom", message });
  });
export type RoutineGraph = z.infer<typeof RoutineGraphSchema>;

/** Where each node sits on the canvas; kept apart from versions, so moving one is not an edit. */
export const RoutineGraphLayoutSchema = z.record(
  NodeId,
  z.object({ x: z.number().finite(), y: z.number().finite() }),
);
export type RoutineGraphLayout = z.infer<typeof RoutineGraphLayoutSchema>;

const RoutineNodeStatusSchema = z.enum([
  "pending",
  "running",
  "waiting",
  "done",
  "skipped",
  "blocked",
  "failed",
  "declined",
  "cancelled",
]);
export type RoutineNodeStatus = z.infer<typeof RoutineNodeStatusSchema>;

/** What one node records in a run. A node with no state is pending. */
export const RoutineNodeStateSchema = z.object({
  status: RoutineNodeStatusSchema,
  /** The node's output, the fields its kind declares; set once it is done. */
  output: z.json().optional(),
  /** The output was larger than a run keeps and was cut. */
  truncated: z.literal(true).optional(),
  /**
   * A test's stand-in for an action that changes something, shaped by the fields the action
   * declares; a field it lacks reads as empty, so the steps after it still run.
   */
  stub: z.literal(true).optional(),
  /** One readable line of what the node did, or in a test would have done. */
  summary: z.string().optional(),
  /** What a test's Send or stubbed Action would have sent, and to where, in a few words. */
  preview: z.object({ title: z.string().optional(), text: z.string(), to: z.string() }).optional(),
  /** An Action waiting for the owner's approval: the approval card's message id. */
  approval: z.object({ id: z.string() }).optional(),
  /** A waiting Ask me: when it is declined unanswered, and when the owner was told it waits. */
  expiresAt: z.string().optional(),
  notifiedAt: z.string().optional(),
  /** Why the node failed, was declined, cancelled or skipped. */
  reason: z.string().optional(),
  runId: z.string().optional(),
  startedAt: z.string().optional(),
  endedAt: z.string().optional(),
});
export type RoutineNodeState = z.infer<typeof RoutineNodeStateSchema>;
export type RoutineNodeStates = Record<string, RoutineNodeState>;

/**
 * Something that stops a graph from going live or being tested, on the node it belongs to; a
 * warning (a tool nothing here can run yet) never stops it.
 */
export const RoutineGraphIssueSchema = z.object({
  nodeId: z.string(),
  code: z.enum(["unreachable", "blank", "bot", "email_sender", "reference", "tool"]),
  message: z.string(),
  warning: z.literal(true).optional(),
});
export type RoutineGraphIssue = z.infer<typeof RoutineGraphIssueSchema>;

/** An output field a later node may refer to, with how the editor names it. */
export const RoutineNodeOutputSchema = z.object({ path: z.string(), label: z.string() });
export type RoutineNodeOutput = z.infer<typeof RoutineNodeOutputSchema>;
