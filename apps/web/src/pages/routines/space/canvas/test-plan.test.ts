import type { RoutineGraph, RoutineNode } from "@rakazo/contracts";
import { expect, it } from "vitest";
import { blankNode } from "./canvas-edit";
import { testPlan } from "./test-plan";

const node = (kind: Parameters<typeof blankNode>[0], id: string, tool?: string): RoutineNode =>
  blankNode(kind, { botId: "b1", ...(tool ? { tool } : {}) }, id);

it("runs bots, conditions and reads for real, waits at ask me, and only shows sends and changes", () => {
  const graph: RoutineGraph = {
    nodes: [
      { id: "start", name: "Start", kind: "start" },
      node("action", "find", "board_tickets"),
      node("bot", "write"),
      node("condition", "check"),
      node("ask", "ask"),
      node("send", "post"),
      node("action", "save", "save_page"),
      node("action", "app", "mcp__notes__append"),
      node("bot", "loose"),
    ],
    edges: [
      { id: "e1", from: "start", port: "out", to: "find" },
      { id: "e2", from: "find", port: "out", to: "write" },
      { id: "e3", from: "write", port: "out", to: "check" },
      { id: "e4", from: "check", port: "yes", to: "ask" },
      { id: "e5", from: "ask", port: "out", to: "post" },
      { id: "e6", from: "post", port: "out", to: "save" },
      { id: "e7", from: "check", port: "no", to: "app" },
    ],
  };
  const effects: Record<string, "reads" | "changes"> = {
    board_tickets: "reads",
    save_page: "changes",
  };
  const plan = testPlan(graph, (action) => effects[action.tool]);
  const ids = (nodes: RoutineNode[]) => nodes.map(({ id }) => id);
  expect(ids(plan.real)).toEqual(["find", "write", "check"]);
  expect(ids(plan.waits)).toEqual(["ask"]);
  // An app tool whose effect is unknown is not called in a test either; a step nothing reaches
  // is not in the test at all.
  expect(ids(plan.preview).sort()).toEqual(["app", "post", "save"]);
});
