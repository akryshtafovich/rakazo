import type { RoutineGraph, RoutineGraphLayout } from "@rakazo/contracts";
import { routineGraphOrder } from "@rakazo/contracts";
import { routineGraphLayout } from "@rakazo/core";

/** A step's box on the canvas, and the room kept around it. */
export const NODE_WIDTH = 272;
const NODE_HEIGHT = 56;
const COLUMN = NODE_WIDTH + 32;
const LAYER = NODE_HEIGHT + 56;

type Point = { x: number; y: number };

/** Where a Condition's Yes and No pull their step: Yes to the left, No to the right. */
const PORT_PULL = { yes: -COLUMN / 2, no: COLUMN / 2, out: 0 } as const;

/**
 * The graph top to bottom: one layer per step of its longest path from where it starts, each
 * step under the middle of the steps that lead to it, parallel steps side by side.
 */
export function tidyLayout(graph: Pick<RoutineGraph, "nodes" | "edges">): RoutineGraphLayout {
  const order = routineGraphOrder(graph) ?? graph.nodes.map((node) => node.id);
  const layerOf = new Map<string, number>();
  for (const id of order) {
    const before = graph.edges.filter((edge) => edge.to === id);
    layerOf.set(id, Math.max(-1, ...before.map((edge) => layerOf.get(edge.from) ?? 0)) + 1);
  }
  const layers: string[][] = [];
  for (const id of order) {
    const at = layerOf.get(id) ?? 0;
    layers[at] = [...(layers[at] ?? []), id];
  }
  const centre = new Map<string, number>();
  for (const ids of layers) {
    if (!ids) continue;
    const wanted = ids.map((id, index) => {
      const pulls = graph.edges
        .filter((edge) => edge.to === id && centre.has(edge.from))
        .map((edge) => (centre.get(edge.from) ?? 0) + PORT_PULL[edge.port]);
      return {
        id,
        x: pulls.length ? pulls.reduce((sum, x) => sum + x, 0) / pulls.length : index * COLUMN,
      };
    });
    wanted.sort((a, b) => a.x - b.x);
    // Left to right, each step at least a column from the one before, then the row moved back
    // so on average each step is where it wanted to be.
    const placed: number[] = [];
    for (const [index, step] of wanted.entries())
      placed.push(index ? Math.max(step.x, (placed[index - 1] ?? 0) + COLUMN) : step.x);
    const drift =
      placed.reduce((sum, x, index) => sum + x - (wanted[index]?.x ?? 0), 0) / placed.length;
    for (const [index, step] of wanted.entries()) centre.set(step.id, (placed[index] ?? 0) - drift);
  }
  const layout: RoutineGraphLayout = {};
  for (const id of order)
    layout[id] = {
      x: Math.round((centre.get(id) ?? 0) - NODE_WIDTH / 2),
      y: (layerOf.get(id) ?? 0) * LAYER,
    };
  return layout;
}

const covers = (a: Point, b: Point) =>
  Math.abs(a.x - b.x) < NODE_WIDTH + 8 && Math.abs(a.y - b.y) < NODE_HEIGHT + 16;

/** `at`, or the nearest place to its right that covers no step. */
export function clearSpot(layout: RoutineGraphLayout, at: Point): Point {
  const spot = { ...at };
  while (Object.values(layout).some((other) => covers(other, spot))) spot.x += COLUMN;
  return spot;
}

/** Where a step added after `anchorId` goes: under it, or beside what is already there. */
export function placeBelow(layout: RoutineGraphLayout, anchorId: string): Point {
  const anchor = layout[anchorId] ?? { x: 0, y: 0 };
  return clearSpot(layout, { x: anchor.x, y: anchor.y + LAYER });
}

/**
 * Where a step put on the line from `fromId` to `toId` goes: one layer under `fromId`, above
 * `toId`. When `toId` is closer than that, every step at or below the new one moves down a layer.
 */
export function insertBetween(
  layout: RoutineGraphLayout,
  fromId: string,
  toId: string,
): { at: Point; layout: RoutineGraphLayout } {
  const from = layout[fromId] ?? { x: 0, y: 0 };
  const to = layout[toId];
  if (!to || to.y <= from.y) return { at: placeBelow(layout, fromId), layout };
  const at = { x: to.x, y: from.y + LAYER };
  const short = at.y + LAYER - to.y;
  if (short <= 0) return { at: clearSpot(layout, at), layout };
  const moved: RoutineGraphLayout = {};
  for (const [id, point] of Object.entries(layout))
    moved[id] = point.y > from.y + NODE_HEIGHT / 2 ? { x: point.x, y: point.y + short } : point;
  return { at: clearSpot(moved, at), layout: moved };
}

/**
 * Whether to show a graph tidied: its positions were never saved (the server made them up), or
 * they come from the old left-to-right canvas, where every line runs rightward.
 */
export function needsTidy(graph: RoutineGraph, layout: RoutineGraphLayout): boolean {
  const made = routineGraphLayout(graph);
  const neverPlaced = graph.nodes.every(
    (node) => layout[node.id]?.x === made[node.id]?.x && layout[node.id]?.y === made[node.id]?.y,
  );
  // Saved on the old left-to-right canvas, where every line ran rightward; lines now run downward.
  const sideways =
    graph.edges.length > 0 &&
    graph.edges.every((edge) => {
      const from = layout[edge.from];
      const to = layout[edge.to];
      return from && to && to.x >= from.x + NODE_WIDTH;
    });
  return neverPlaced || sideways;
}
