import type {
  RoutineEdge,
  RoutineGraph,
  RoutineGraphLayout,
  RoutineNode,
  RoutineNodeKind,
} from "@rakazo/contracts";
import { routineGraphOrder } from "@rakazo/contracts";
import { dedupeRoutineNodeNames } from "@rakazo/core";

/** What the canvas edits: the graph, and where each of its steps sits. */
export type CanvasDraft = { graph: RoutineGraph; layout: RoutineGraphLayout };
export type Port = RoutineEdge["port"];
export type StepKind = Exclude<RoutineNodeKind, "start">;
type Point = { x: number; y: number };

/** Why a line cannot be drawn. */
export type JoinRefusal = "into-start" | "loop" | "port-taken" | "wrong-port" | "twice";

const randomId = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 10)}`;

/** A new step of `kind`, blank where its owner fills it in; the server names a blank name. */
export function blankNode(
  kind: StepKind,
  options: { botId: string; tool?: string; name?: string; askFirst?: boolean },
  id = randomId(kind === "action" ? "a" : kind.charAt(0)),
): RoutineNode {
  const name = options.name ?? "";
  switch (kind) {
    case "bot":
      return {
        id,
        name,
        kind,
        botId: options.botId,
        instruction: "",
        modelProvider: null,
        modelId: null,
        thinkingLevel: null,
      };
    case "action":
      return {
        id,
        name,
        kind,
        botId: options.botId,
        tool: options.tool ?? "",
        args: {},
        askFirst: options.askFirst ?? true,
      };
    case "condition":
      return { id, name, kind, botId: options.botId, question: "" };
    case "ask":
      return { id, name, kind, show: "", question: "" };
    case "send":
      return { id, name, kind, to: "chat", title: "", text: "" };
  }
}

/** The ports a node's lines leave from. */
function nodePorts(node: Pick<RoutineNode, "kind">): Port[] {
  return node.kind === "condition" ? ["yes", "no"] : ["out"];
}

function named(graph: RoutineGraph): RoutineGraph {
  return dedupeRoutineNodeNames(graph);
}

/** Whether a line from `from`'s `port` to `to` may be drawn, and why not. */
export function joinRefusal(
  graph: RoutineGraph,
  from: string,
  port: Port,
  to: string,
): JoinRefusal | null {
  const source = graph.nodes.find((node) => node.id === from);
  const target = graph.nodes.find((node) => node.id === to);
  if (!source || !target) return "wrong-port";
  if (target.kind === "start") return "into-start";
  if (!nodePorts(source).includes(port)) return "wrong-port";
  if (graph.edges.some((edge) => edge.from === from && edge.port === port && edge.to === to))
    return "twice";
  if (source.kind === "condition" && graph.edges.some((e) => e.from === from && e.port === port))
    return "port-taken";
  if (from === to) return "loop";
  const edges = [...graph.edges, { id: "probe", from, port, to }];
  return routineGraphOrder({ nodes: graph.nodes, edges }) ? null : "loop";
}

/** The draft with a line from `from`'s `port` to `to`, or null when the line is refused. */
export function join(draft: CanvasDraft, from: string, port: Port, to: string): CanvasDraft | null {
  if (joinRefusal(draft.graph, from, port, to)) return null;
  const edge: RoutineEdge = { id: randomId("e"), from, port, to };
  return { ...draft, graph: { ...draft.graph, edges: [...draft.graph.edges, edge] } };
}

/** Adds a step at `at`, joined after `after` when given and the line is allowed. */
export function addNode(
  draft: CanvasDraft,
  node: RoutineNode,
  at: Point,
  after?: { from: string; port: Port },
): CanvasDraft {
  const added: CanvasDraft = {
    graph: named({ ...draft.graph, nodes: [...draft.graph.nodes, node] }),
    layout: { ...draft.layout, [node.id]: at },
  };
  return (after && join(added, after.from, after.port, node.id)) || added;
}

/** Puts a step on a line: the line's start now leads to the step, and the step to its end. */
export function insertOnEdge(
  draft: CanvasDraft,
  edgeId: string,
  node: RoutineNode,
  at: Point,
): CanvasDraft {
  const edge = draft.graph.edges.find((item) => item.id === edgeId);
  if (!edge) return addNode(draft, node, at);
  const edges = draft.graph.edges.filter((item) => item.id !== edgeId);
  const added = addNode({ ...draft, graph: { ...draft.graph, edges } }, node, at, edge);
  return join(added, node.id, nodePorts(node)[0] ?? "out", edge.to) ?? added;
}

/** Removes steps and every line into or out of them. Start stays. */
export function deleteNodes(draft: CanvasDraft, ids: readonly string[]): CanvasDraft {
  const gone = new Set(
    ids.filter((id) => draft.graph.nodes.find((node) => node.id === id)?.kind !== "start"),
  );
  if (!gone.size) return draft;
  const layout = { ...draft.layout };
  for (const id of gone) delete layout[id];
  return {
    graph: {
      nodes: draft.graph.nodes.filter((node) => !gone.has(node.id)),
      edges: draft.graph.edges.filter((edge) => !gone.has(edge.from) && !gone.has(edge.to)),
    },
    layout,
  };
}

export function deleteEdges(draft: CanvasDraft, ids: readonly string[]): CanvasDraft {
  const gone = new Set(ids);
  const edges = draft.graph.edges.filter((edge) => !gone.has(edge.id));
  return edges.length === draft.graph.edges.length
    ? draft
    : { ...draft, graph: { ...draft.graph, edges } };
}

/** A copy of a step beside it, unjoined, its name made unique. Start is not copied. */
export function duplicateNode(draft: CanvasDraft, id: string): CanvasDraft {
  const node = draft.graph.nodes.find((item) => item.id === id);
  if (!node || node.kind === "start") return draft;
  const copy = { ...structuredClone(node), id: randomId(node.id.charAt(0)) };
  const at = draft.layout[id] ?? { x: 0, y: 0 };
  return addNode(draft, copy, { x: at.x + 40, y: at.y + 60 });
}

export function updateNode(draft: CanvasDraft, node: RoutineNode): CanvasDraft {
  const nodes = draft.graph.nodes.map((item) => (item.id === node.id ? node : item));
  return { ...draft, graph: named({ ...draft.graph, nodes }) };
}

/** Edits that can be taken back. Moving a step is not one: positions follow the present. */
export type CanvasHistory = { past: CanvasDraft[]; present: CanvasDraft; future: CanvasDraft[] };

const HISTORY_LIMIT = 100;

export function startHistory(draft: CanvasDraft): CanvasHistory {
  return { past: [], present: draft, future: [] };
}

export function record(history: CanvasHistory, next: CanvasDraft): CanvasHistory {
  if (next === history.present) return history;
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
  };
}

/** Steps that stay keep where they were moved; steps that come back return to their place. */
const keepPositions = (back: CanvasDraft, now: CanvasDraft): CanvasDraft => {
  const ids = new Set(back.graph.nodes.map((node) => node.id));
  const moved = Object.entries(now.layout).filter(([id]) => ids.has(id));
  return { ...back, layout: { ...back.layout, ...Object.fromEntries(moved) } };
};

export function undo(history: CanvasHistory): CanvasHistory {
  const back = history.past.at(-1);
  if (!back) return history;
  return {
    past: history.past.slice(0, -1),
    present: keepPositions(back, history.present),
    future: [history.present, ...history.future],
  };
}

export function redo(history: CanvasHistory): CanvasHistory {
  const [next, ...rest] = history.future;
  if (!next) return history;
  return {
    past: [...history.past, history.present],
    present: keepPositions(next, history.present),
    future: rest,
  };
}

export function moveNodes(history: CanvasHistory, moved: RoutineGraphLayout): CanvasHistory {
  return {
    ...history,
    present: { ...history.present, layout: { ...history.present.layout, ...moved } },
  };
}
