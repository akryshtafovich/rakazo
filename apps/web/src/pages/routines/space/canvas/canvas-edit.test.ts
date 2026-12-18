import type { RoutineGraph, RoutineNode } from "@rakazo/contracts";
import { describe, expect, it } from "vitest";
import type { CanvasDraft } from "./canvas-edit";
import {
  addNode,
  blankNode,
  deleteNodes,
  duplicateNode,
  insertOnEdge,
  join,
  joinRefusal,
  moveNodes,
  record,
  redo,
  startHistory,
  undo,
} from "./canvas-edit";
import { referenceChoices } from "./canvas-refs";

const start: RoutineNode = { id: "start", name: "Start", kind: "start" };
const bot = (id: string, name = id) => ({ ...blankNode("bot", { botId: "b1" }, id), name });
const condition = { ...blankNode("condition", { botId: "b1" }, "c"), name: "Check" };

/** Start → a → b, and a condition c after b. */
function draft(): CanvasDraft {
  const graph: RoutineGraph = {
    nodes: [start, bot("a"), bot("b"), condition],
    edges: [
      { id: "e1", from: "start", port: "out", to: "a" },
      { id: "e2", from: "a", port: "out", to: "b" },
      { id: "e3", from: "b", port: "out", to: "c" },
    ],
  };
  return { graph, layout: { start: { x: 0, y: 0 }, a: { x: 320, y: 0 }, b: { x: 640, y: 0 } } };
}

const lines = (value: CanvasDraft) =>
  value.graph.edges.map((edge) => `${edge.from}:${edge.port}>${edge.to}`).sort();

describe("joining steps", () => {
  it("refuses a line that closes a loop", () => {
    expect(joinRefusal(draft().graph, "b", "out", "a")).toBe("loop");
    expect(join(draft(), "b", "out", "a")).toBeNull();
  });

  it("refuses a line into Start", () => {
    expect(joinRefusal(draft().graph, "a", "out", "start")).toBe("into-start");
  });

  it("refuses a second line from one condition port, and allows the other port", () => {
    const added = addNode(draft(), bot("x"), { x: 0, y: 0 });
    const yes = join(added, "c", "yes", "x");
    expect(yes).not.toBeNull();
    const another = addNode(yes ?? added, bot("y"), { x: 0, y: 0 });
    expect(joinRefusal(another.graph, "c", "yes", "y")).toBe("port-taken");
    expect(joinRefusal(another.graph, "c", "no", "y")).toBeNull();
  });

  it("refuses the same line twice and a port the step does not have", () => {
    expect(joinRefusal(draft().graph, "a", "out", "b")).toBe("twice");
    expect(joinRefusal(draft().graph, "a", "yes", "c")).toBe("wrong-port");
  });
});

describe("editing steps", () => {
  it("adds a step joined after the line it was dropped from, with a unique name", () => {
    const next = addNode(draft(), bot("n", "a"), { x: 5, y: 6 }, { from: "b", port: "out" });
    expect(lines(next)).toContain("b:out>n");
    expect(next.layout.n).toEqual({ x: 5, y: 6 });
    expect(next.graph.nodes.find((node) => node.id === "n")?.name).toBe("a 2");
  });

  it("inserts a step on a line between its ends", () => {
    const next = insertOnEdge(draft(), "e2", bot("n"), { x: 0, y: 0 });
    expect(lines(next)).toEqual(["a:out>n", "b:out>c", "n:out>b", "start:out>a"]);
  });

  it("deletes a step with its lines and keeps Start", () => {
    const next = deleteNodes(draft(), ["b", "start"]);
    expect(next.graph.nodes.map((node) => node.id)).toEqual(["start", "a", "c"]);
    expect(lines(next)).toEqual(["start:out>a"]);
    expect(next.layout.b).toBeUndefined();
  });

  it("duplicates a step unjoined beside it, with a deduped name", () => {
    const next = duplicateNode(draft(), "a");
    const copy = next.graph.nodes.at(-1);
    expect(copy?.id).not.toBe("a");
    expect(copy?.name).toBe("a 2");
    expect(lines(next)).toEqual(lines(draft()));
    expect(next.layout[copy?.id ?? ""]).toEqual({ x: 360, y: 60 });
  });
});

describe("undo and redo", () => {
  it("undoing a delete brings the step and its lines back, and redo removes them again", () => {
    const history = record(startHistory(draft()), deleteNodes(draft(), ["b"]));
    const undone = undo(history);
    expect(lines(undone.present)).toEqual(lines(draft()));
    expect(undone.present.layout.b).toEqual({ x: 640, y: 0 });
    expect(lines(redo(undone).present)).toEqual(["start:out>a"]);
  });

  it("keeps where steps were moved when an edit is undone", () => {
    const history = record(startHistory(draft()), deleteNodes(draft(), ["b"]));
    const moved = moveNodes(history, { a: { x: 1, y: 2 } });
    expect(undo(moved).present.layout.a).toEqual({ x: 1, y: 2 });
  });
});

describe("the reference picker", () => {
  it("offers the outputs of the steps before a step only", () => {
    const outputs = (id: string) =>
      id === "start"
        ? [{ path: "text", label: "What started it" }]
        : [{ path: "result", label: "Result" }];
    const offered = referenceChoices(draft().graph, "b", outputs);
    expect(offered.map((choice) => choice.nodeId)).toEqual(["start", "a"]);
    expect(offered[1]?.fields).toEqual([{ token: "{{a.result}}", label: "Result" }]);
    expect(referenceChoices(draft().graph, "start", outputs)).toEqual([]);
  });

  it("offers a whole output when the step declares no fields", () => {
    const offered = referenceChoices(draft().graph, "b", () => null);
    expect(offered[1]?.fields).toEqual([{ token: "{{a}}", label: "" }]);
  });
});
