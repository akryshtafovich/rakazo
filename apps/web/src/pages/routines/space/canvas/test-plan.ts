import type { RoutineGraph, RoutineNode } from "@rakazo/contracts";
import { routineGraphOrder } from "@rakazo/contracts";

type ToolEffect = "reads" | "changes" | undefined;

/** What a test of the graph does with each step it reaches, in run order. */
type TestPlan = {
  /** Bots, conditions and actions that only read: called as in a real run. */
  real: RoutineNode[];
  /** Ask me: the test stops there until the owner answers. */
  waits: RoutineNode[];
  /** Sends, and actions that change something or may: shown to the owner, never sent. */
  preview: RoutineNode[];
};

/** Sorts the steps a test reaches the way the server's test treats them. */
export function testPlan(
  graph: Pick<RoutineGraph, "nodes" | "edges">,
  effect: (node: Extract<RoutineNode, { kind: "action" }>) => ToolEffect,
): TestPlan {
  const reached = new Set(graph.nodes.filter((node) => node.kind === "start").map(({ id }) => id));
  const order = routineGraphOrder(graph) ?? graph.nodes.map((node) => node.id);
  for (const id of order)
    if (reached.has(id)) for (const edge of graph.edges) if (edge.from === id) reached.add(edge.to);
  const plan: TestPlan = { real: [], waits: [], preview: [] };
  for (const id of order) {
    const node = graph.nodes.find((item) => item.id === id);
    if (!node || node.kind === "start" || !reached.has(id)) continue;
    if (node.kind === "ask") plan.waits.push(node);
    else if (node.kind === "send" || (node.kind === "action" && effect(node) !== "reads"))
      plan.preview.push(node);
    else plan.real.push(node);
  }
  return plan;
}
