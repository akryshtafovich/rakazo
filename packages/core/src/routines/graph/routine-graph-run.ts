import type {
  RoutineEdge,
  RoutineNodeKind,
  RoutineNodeStates,
  RoutineNodeStatus,
} from "@rakazo/contracts";
import { routineGraphOrder } from "@rakazo/contracts";

type RunGraph = {
  nodes: readonly { id: string; kind: RoutineNodeKind }[];
  edges: readonly RoutineEdge[];
};

/** Where a line stands in a run; null while its source has not settled. */
type RoutineEdgeState = "live" | "skipped" | "blocked" | null;

const BLOCKING: ReadonlySet<RoutineNodeStatus> = new Set([
  "failed",
  "declined",
  "blocked",
  "cancelled",
]);

const statusOf = (states: RoutineNodeStates, id: string): RoutineNodeStatus =>
  states[id]?.status ?? "pending";

/** A condition's answer, `yes` or `no`, from its recorded output. */
function conditionAnswerOf(states: RoutineNodeStates, id: string): unknown {
  const output = states[id]?.output;
  return output && typeof output === "object" && !Array.isArray(output) ? output.answer : undefined;
}

/**
 * Live once its source is done (a condition's only on the port it answered), skipped when its
 * source was skipped or answered the other port, blocked when its source failed, was declined,
 * blocked or cancelled.
 */
function routineEdgeState(
  graph: RunGraph,
  edge: RoutineEdge,
  states: RoutineNodeStates,
): RoutineEdgeState {
  const status = statusOf(states, edge.from);
  if (status === "skipped") return "skipped";
  if (BLOCKING.has(status)) return "blocked";
  if (status !== "done") return null;
  const source = graph.nodes.find((node) => node.id === edge.from);
  if (source?.kind !== "condition") return "live";
  return conditionAnswerOf(states, edge.from) === edge.port ? "live" : "skipped";
}

/** What a run does next: nodes to start, and nodes to record as skipped or blocked. */
type RoutineNodeTransitions = { start: string[]; skip: string[]; block: string[] };

/**
 * The next transitions of a run, read from its node states alone. A pending node whose incoming
 * lines are all settled resolves: blocked if any is blocked, started if any is live, skipped
 * otherwise. Start, with no lines in, starts; any other node without lines in is skipped. Skips
 * and blocks cascade within one call, so the caller records the whole result in one
 * transaction. Ids come in run order.
 */
export function nextRoutineNodes(
  graph: RunGraph,
  states: RoutineNodeStates,
): RoutineNodeTransitions {
  const next: RoutineNodeTransitions = { start: [], skip: [], block: [] };
  const working: RoutineNodeStates = { ...states };
  const kinds = new Map(graph.nodes.map((node) => [node.id, node.kind]));
  for (const id of routineGraphOrder(graph) ?? []) {
    if (statusOf(working, id) !== "pending") continue;
    const incoming = graph.edges
      .filter((edge) => edge.to === id)
      .map((edge) => routineEdgeState(graph, edge, working));
    if (incoming.includes(null)) continue;
    if (incoming.includes("blocked")) {
      next.block.push(id);
      working[id] = { status: "blocked" };
    } else if (incoming.includes("live") || (!incoming.length && kinds.get(id) === "start")) {
      next.start.push(id);
    } else {
      next.skip.push(id);
      working[id] = { status: "skipped" };
    }
  }
  return next;
}

/**
 * A run's status, read after its transitions are recorded: running while a node is pending,
 * running or waiting; then the worst outcome. It is never a gate on accepting a node's result.
 */
export function routineGraphRunStatus(
  graph: RunGraph,
  states: RoutineNodeStates,
): "running" | "completed" | "failed" | "stopped" {
  const statuses = graph.nodes.map((node) => statusOf(states, node.id));
  if (statuses.some((status) => ["pending", "running", "waiting"].includes(status)))
    return "running";
  if (statuses.includes("failed")) return "failed";
  if (statuses.includes("declined") || statuses.includes("cancelled")) return "stopped";
  return "completed";
}

/** The nodes Stop marks cancelled: every one not settled yet. */
export function routineNodesToCancel(graph: RunGraph, states: RoutineNodeStates): string[] {
  return graph.nodes
    .map((node) => node.id)
    .filter((id) => ["pending", "running", "waiting"].includes(statusOf(states, id)));
}
