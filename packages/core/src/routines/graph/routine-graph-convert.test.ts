import type { RoutineGraph, RoutineStep } from "@rakazo/contracts";
import { RoutineGraphSchema } from "@rakazo/contracts";
import { describe, expect, it } from "vitest";
import { legacyRoutineChain } from "../routine-chain.js";
import { routineGraphFromChain, routineGraphLayout } from "./routine-graph-convert.js";
import { routineGraphIssues } from "./routine-graph-issues.js";

const context = { botId: "bot_1", botNames: new Map([["bot_1", "Atlas"]]) };
const bot = (id: string, instruction = "Go"): RoutineStep => ({
  id,
  kind: "bot",
  botId: "bot_1",
  instruction,
  modelProvider: null,
  modelId: null,
  thinkingLevel: null,
});
const condition = (yes: RoutineStep[], no: RoutineStep[], yesEnds = false): RoutineStep => ({
  id: "c",
  kind: "condition",
  question: "Urgent?",
  yes,
  no,
  yesEnds,
  noEnds: false,
});
const send: RoutineStep = { id: "s", kind: "send", to: "chat" };

const lines = (graph: RoutineGraph) => graph.edges.map((e) => `${e.from} ${e.port} ${e.to}`);
const node = (graph: RoutineGraph, id: string) => graph.nodes.find((item) => item.id === id);

/** A converted graph must save as it is and have nothing to fix. */
function convert(steps: RoutineStep[]): RoutineGraph {
  const graph = RoutineGraphSchema.parse(routineGraphFromChain(steps, context));
  expect(routineGraphIssues(graph, { usableBotIds: new Set(["bot_1"]), triggers: [] })).toEqual([]);
  return graph;
}

describe("routineGraphFromChain", () => {
  it("joins a condition's branches again at the step after it", () => {
    const graph = convert([condition([bot("a")], []), send]);
    expect(lines(graph)).toEqual(["start out c", "c yes a", "a out s", "c no s"]);
    expect(node(graph, "s")).toMatchObject({ text: "{{a.result}}" });
  });

  it("leaves a branch that ends the run unjoined", () => {
    const graph = convert([condition([bot("a")], [bot("b")], true), send]);
    expect(lines(graph)).toEqual(["start out c", "c yes a", "c no b", "b out s"]);
  });

  it("turns implicit inputs into references", () => {
    const tool: RoutineStep = {
      id: "t",
      kind: "tool",
      botId: "bot_1",
      tool: "web_search",
      args: { query: "{{previous.title}}", all: ["{{previous}}"], from: "{{start}}" },
    };
    const graph = convert([
      bot("b"),
      tool,
      bot("d", "Do"),
      { id: "k", kind: "ask", question: "OK?" },
      send,
    ]);
    expect(node(graph, "t")).toMatchObject({
      name: "Search the web",
      args: { query: "{{b.result.title}}", all: ["{{b.result}}"], from: "{{start.text}}" },
    });
    expect(node(graph, "d")).toMatchObject({ instruction: "Do\n\n{{b.result}}\n{{t}}" });
    expect(node(graph, "k")).toMatchObject({ show: "{{d.result}}", question: "OK?" });
    expect(node(graph, "s")).toMatchObject({ text: "{{k.text}}" });
  });

  it("reads a one-prompt routine as Start, its bot and its sends", () => {
    const steps = legacyRoutineChain({
      botId: "bot_1",
      prompt: "Summarise the day",
      modelProvider: null,
      modelId: null,
      thinkingLevel: null,
      notify: true,
    });
    const graph = convert(steps);
    expect(graph.nodes.map((item) => item.name)).toEqual(["Start", "Atlas", "Send", "Send 2"]);
    expect(lines(graph)).toEqual(["start out prompt", "prompt out chat", "chat out notify"]);
  });
});

describe("routineGraphLayout", () => {
  it("puts each step one column after the longest path to it, rows in run order", () => {
    const graph = routineGraphFromChain([condition([bot("a")], []), send], context);
    expect(routineGraphLayout(graph)).toEqual({
      start: { x: 0, y: 0 },
      c: { x: 320, y: 0 },
      a: { x: 640, y: 0 },
      s: { x: 960, y: 0 },
    });
  });

  it("stacks parallel steps in one column", () => {
    const graph = routineGraphFromChain([condition([bot("a")], [bot("b")])], context);
    expect(routineGraphLayout(graph)).toMatchObject({ a: { x: 640, y: 0 }, b: { x: 640, y: 180 } });
  });
});
