import { i18n } from "@lingui/core";
import type { RoutineGraph, RoutineNode } from "@rakazo/contracts";
import { beforeAll, expect, it } from "vitest";
import type { StepKind } from "./canvas-edit";
import { blankNode } from "./canvas-edit";
import { stepSummary } from "./step-summary";
import type { StepTool } from "./step-tools";

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

/** A blank step of `kind`, typed as that kind. */
const blank = <K extends StepKind>(kind: K, tool?: string, id?: string) =>
  blankNode(kind, { botId: "b1", ...(tool ? { tool } : {}) }, id) as Extract<
    RoutineNode,
    { kind: K }
  >;

const tickets: RoutineNode = {
  ...blank("action", "board_tickets", "tickets"),
  name: "Find tickets",
  args: { status: "open", query: "changed since yesterday" },
};
const web: RoutineNode = {
  ...blank("action", "web_search", "web"),
  name: "Search the web",
  args: { query: "Container freight rates" },
};
const graph: RoutineGraph = {
  nodes: [{ id: "start", name: "Start", kind: "start" }, tickets, web],
  edges: [],
};
const outputs = (id: string) =>
  id === "tickets"
    ? [{ path: "tickets", label: "Tickets" }]
    : id === "web"
      ? [{ path: "results", label: "Results" }]
      : null;
const board: StepTool = {
  name: "board_tickets",
  description: "",
  app: false,
  label: "Find tickets",
  fields: [{ name: "status", label: "Status" }],
  inputSchema: { properties: { status: { type: "string", enum: ["open", "done"] } } },
  effect: "reads",
};

it("lists an action's filled fields in the catalog's order, options by name and text quoted", () => {
  expect(stepSummary(tickets, { graph, outputs, tool: board })).toBe(
    "Open, “changed since yesterday”",
  );
  expect(stepSummary(web, { graph, outputs })).toBe("“Container freight rates”");
});

it("says an empty action that changes something asks first", () => {
  const page = { ...blank("action", "save_page"), askFirst: true };
  const tool = { ...board, name: "save_page", effect: "changes" as const, fields: [] };
  expect(stepSummary(page, { graph, outputs, tool })).toBe("Asks you first");
});

it("names what a bot works from by the results it refers to", () => {
  const brief = {
    ...blank("bot"),
    instruction: "Write a brief from {{tickets.tickets}} and {{web.results}}. Keep it short.",
  };
  expect(stepSummary(brief, { graph, outputs })).toBe("From Tickets and Results");
  expect(stepSummary({ ...brief, instruction: "Say hello\nto everyone" }, { graph, outputs })).toBe(
    "Say hello",
  );
});

it("reads a condition and an ask me by their question, and a send by what it sends", () => {
  const check = { ...blank("condition"), question: "Is anything blocked?" };
  expect(stepSummary(check, { graph, outputs })).toBe("Is anything blocked?");
  const ask = { ...blank("ask"), show: "{{tickets.tickets}}" };
  expect(stepSummary(ask, { graph, outputs })).toBe("Shows you Find tickets");
  expect(stepSummary({ ...ask, question: "Send this?" }, { graph, outputs })).toBe("Send this?");
  const named = { ...ask, name: "Send this?", question: "Send this?" };
  expect(stepSummary(named, { graph, outputs })).toBe("Shows you Find tickets");
  const send = { ...blank("send"), text: "{{web.results}}" };
  expect(stepSummary(send, { graph, outputs })).toBe("Results");
});
