import { describe, expect, it } from "vitest";
import { ROUTINE_GRAPH_STEPS_SENTINEL, RoutineGraphSchema } from "./routine-graph.js";
import { RoutineStepSchema, RoutineStepsSchema } from "./routine-steps.js";

const start = { id: "start", name: "Start", kind: "start" };
const bot = (id: string) => ({ id, name: id, kind: "bot", botId: "bot_1", instruction: "Go" });
const condition = (id: string) => ({
  id,
  name: id,
  kind: "condition",
  botId: "bot_1",
  question: "?",
});
const edge = (from: string, to: string, port = "out", id = `${from}-${port}-${to}`) => ({
  id,
  from,
  port,
  to,
});

const messages = (graph: unknown) =>
  RoutineGraphSchema.safeParse(graph).error?.issues.map((issue) => issue.message) ?? [];

describe("RoutineGraphSchema", () => {
  it("accepts a draft with a node nothing reaches", () => {
    expect(messages({ nodes: [start, bot("a"), bot("b")], edges: [edge("start", "a")] })).toEqual(
      [],
    );
  });

  it("refuses a graph without exactly one Start", () => {
    expect(messages({ nodes: [bot("a")], edges: [] })).toContain("A routine has exactly one Start");
    expect(messages({ nodes: [start, { ...start, id: "start2" }], edges: [] })).toContain(
      "A routine has exactly one Start",
    );
  });

  it("refuses a loop", () => {
    const graph = {
      nodes: [start, bot("a"), bot("b")],
      edges: [edge("start", "a"), edge("a", "b"), edge("b", "a")],
    };
    expect(messages(graph)).toEqual(["The routine has a loop"]);
  });

  it("refuses ports that do not fit the node", () => {
    expect(
      messages({ nodes: [start, bot("a"), bot("b")], edges: [edge("a", "b", "yes")] }),
    ).toContain("Only a condition has Yes and No");
    expect(
      messages({ nodes: [start, condition("c"), bot("b")], edges: [edge("c", "b")] }),
    ).toContain("A condition's lines leave from Yes or No");
  });

  it("refuses two lines from one condition port", () => {
    const graph = {
      nodes: [start, condition("c"), bot("a"), bot("b")],
      edges: [edge("start", "c"), edge("c", "a", "yes"), edge("c", "b", "yes")],
    };
    expect(messages(graph)).toEqual(["A condition's Yes and No each lead to one step"]);
  });

  it("refuses lines to missing nodes, into Start, onto themselves or drawn twice", () => {
    expect(messages({ nodes: [start], edges: [edge("start", "x")] })).toContain(
      "Line start-out-x joins a step that is not in this routine",
    );
    expect(messages({ nodes: [start, bot("a")], edges: [edge("a", "start")] })).toContain(
      "Nothing leads into Start",
    );
    expect(messages({ nodes: [start, bot("a")], edges: [edge("a", "a")] })).toContain(
      "A step cannot lead to itself",
    );
    expect(
      messages({
        nodes: [start, bot("a")],
        edges: [edge("start", "a", "out", "e1"), edge("start", "a", "out", "e2")],
      }),
    ).toContain("The same line is drawn twice");
  });

  it("refuses ids a reference could not name and graphs past the caps", () => {
    expect(messages({ nodes: [start, bot("a.b")], edges: [] })).toContain("Not a step id");
    const many = Array.from({ length: 40 }, (_, index) => bot(`n${index}`));
    expect(messages({ nodes: [start, ...many], edges: [] }).length).toBeGreaterThan(0);
  });
});

describe("ROUTINE_GRAPH_STEPS_SENTINEL", () => {
  it("fails every way the previous release reads tree steps", () => {
    expect(RoutineStepsSchema.safeParse(ROUTINE_GRAPH_STEPS_SENTINEL).success).toBe(false);
    expect(RoutineStepSchema.array().safeParse(ROUTINE_GRAPH_STEPS_SENTINEL).success).toBe(false);
  });
});
