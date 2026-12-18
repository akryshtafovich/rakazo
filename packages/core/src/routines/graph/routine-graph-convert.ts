import type {
  RoutineEdge,
  RoutineGraph,
  RoutineGraphLayout,
  RoutineNode,
  RoutineStep,
} from "@rakazo/contracts";
import { routineGraphOrder } from "@rakazo/contracts";
import { routineAction } from "../actions/routine-actions.js";
import { dedupeRoutineNodeNames } from "./routine-graph-issues.js";

const START_ID = "start";
const TEMPLATE = /\{\{\s*(previous|start)((?:\.[\w-]+)*)\s*\}\}/g;

/** Where the next step joins: a node's port whose line is not drawn yet. */
type Tail = { from: string; port: RoutineEdge["port"] };

/**
 * What a tree step was handed implicitly, as references: `latest` is the result before it
 * (several when branches met again; the ones that did not run read as empty), `all` every
 * earlier result on the way, which a tree bot step read.
 */
type Results = { latest: string[]; all: string[] };

const unique = (refs: readonly string[]) => [...new Set(refs)];

/**
 * A routine of tree steps as the graph it means, so it opens on the canvas: Start, then the
 * steps joined in order, a condition's branches leaving from Yes and No and meeting again at the
 * step after it unless the branch ends the run. What a tree step was handed implicitly becomes
 * references: a bot step's instruction gains its earlier results, a tool's `{{previous}}` and
 * `{{start}}` point at nodes, and an ask-me or send step shows the latest result. Step ids stay
 * node ids, so a converted routine keeps its runs' history.
 */
export function routineGraphFromChain(
  steps: readonly RoutineStep[],
  context: { botId: string; botNames: ReadonlyMap<string, string> },
): RoutineGraph {
  const nodes: RoutineNode[] = [{ id: START_ID, name: "Start", kind: "start" }];
  const edges: RoutineEdge[] = [];
  const join = (tails: readonly Tail[], to: string) => {
    for (const tail of tails) edges.push({ id: `e${edges.length + 1}`, ...tail, to });
  };
  const walk = (
    list: readonly RoutineStep[],
    entry: Tail[],
    before: Results,
  ): { tails: Tail[]; results: Results } => {
    let tails = entry;
    let results = before;
    for (const step of list) {
      join(tails, step.id);
      tails = [{ from: step.id, port: "out" }];
      if (step.kind === "bot") {
        const earlier = results.all.length ? `\n\n${results.all.join("\n")}` : "";
        nodes.push({
          ...step,
          name: context.botNames.get(step.botId) ?? "",
          instruction: step.instruction + earlier,
        });
        const ref = `{{${step.id}.result}}`;
        results = { latest: [ref], all: [...results.all, ref] };
      } else if (step.kind === "tool") {
        const latest = results.latest.map((ref) => ref.slice(2, -2));
        const args = rewriteTemplates(step.args, latest) as Record<string, never>;
        nodes.push({
          id: step.id,
          kind: "action",
          name: routineAction(step.tool)?.label ?? step.tool,
          botId: step.botId,
          tool: step.tool,
          args,
          askFirst: false,
        });
        const ref = `{{${step.id}}}`;
        results = { latest: [ref], all: [...results.all, ref] };
      } else if (step.kind === "ask") {
        nodes.push({
          id: step.id,
          kind: "ask",
          name: "",
          show: results.latest.join(""),
          question: step.question,
        });
        if (results.latest.length) {
          const ref = `{{${step.id}.text}}`;
          results = { latest: [ref], all: [...results.all, ref] };
        }
      } else if (step.kind === "send") {
        nodes.push({
          id: step.id,
          kind: "send",
          name: "",
          to: step.to,
          title: "",
          text: results.latest.join(""),
        });
      } else {
        nodes.push({
          id: step.id,
          kind: "condition",
          name: "",
          botId: context.botId,
          question: step.question,
        });
        const yes = walk(step.yes, [{ from: step.id, port: "yes" }], results);
        const no = walk(step.no, [{ from: step.id, port: "no" }], results);
        const goOn = [...(step.yesEnds ? [] : [yes]), ...(step.noEnds ? [] : [no])];
        tails = goOn.flatMap((branch) => branch.tails);
        results = {
          latest: unique(goOn.flatMap((branch) => branch.results.latest)),
          all: unique(goOn.flatMap((branch) => branch.results.all)),
        };
      }
    }
    return { tails, results };
  };
  walk(steps, [{ from: START_ID, port: "out" }], { latest: [], all: [] });
  return dedupeRoutineNodeNames({ nodes, edges });
}

/**
 * A tool step's `{{previous}}` (`{{previous.path}}`) as references to the result before it, and
 * `{{start}}` as Start's text. Before anything ran, `{{previous}}` was empty, and stays so.
 */
function rewriteTemplates(value: unknown, latest: readonly string[]): unknown {
  if (typeof value === "string")
    return value.replace(TEMPLATE, (_match, source: string, path: string) =>
      source === "start"
        ? `{{start${path || ".text"}}}`
        : latest.map((base) => `{{${base}${path}}}`).join(""),
    );
  if (Array.isArray(value)) return value.map((item) => rewriteTemplates(item, latest));
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, rewriteTemplates(item, latest)]),
    );
  return value;
}

const COLUMN_WIDTH = 320;
const ROW_HEIGHT = 180;

/**
 * Positions for a graph that has none: one column per step of depth from Start (its longest
 * path), one row per node in that column, in run order. Nodes nothing reaches sit in the first
 * column below Start.
 */
export function routineGraphLayout(graph: RoutineGraph): RoutineGraphLayout {
  const depth = new Map<string, number>();
  const rows = new Map<number, number>();
  const layout: RoutineGraphLayout = {};
  for (const id of routineGraphOrder(graph) ?? graph.nodes.map((node) => node.id)) {
    const column = depth.get(id) ?? 0;
    const row = rows.get(column) ?? 0;
    rows.set(column, row + 1);
    layout[id] = { x: column * COLUMN_WIDTH, y: row * ROW_HEIGHT };
    for (const edge of graph.edges)
      if (edge.from === id) depth.set(edge.to, Math.max(depth.get(edge.to) ?? 0, column + 1));
  }
  return layout;
}

/**
 * A graph's nodes in run order as flat tree steps, for clients from before graphs: they list a
 * graph routine's steps and runs read-only. A condition carries no branches here, and Start is
 * left out.
 */
export function routineGraphSteps(graph: RoutineGraph): RoutineStep[] {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const order = routineGraphOrder(graph) ?? graph.nodes.map((node) => node.id);
  return order.flatMap((id): RoutineStep[] => {
    const node = byId.get(id);
    switch (node?.kind) {
      case "bot":
        return [
          {
            id: node.id,
            kind: "bot",
            botId: node.botId,
            instruction: node.instruction,
            modelProvider: node.modelProvider,
            modelId: node.modelId,
            thinkingLevel: node.thinkingLevel,
          },
        ];
      case "action":
        return [{ id: node.id, kind: "tool", botId: node.botId, tool: node.tool, args: node.args }];
      case "condition":
        return [
          {
            id: node.id,
            kind: "condition",
            question: node.question,
            yes: [],
            no: [],
            yesEnds: false,
            noEnds: false,
          },
        ];
      case "ask":
        return [{ id: node.id, kind: "ask", question: node.question.trim() || node.name }];
      case "send":
        return [{ id: node.id, kind: "send", to: node.to }];
      default:
        return [];
    }
  });
}
