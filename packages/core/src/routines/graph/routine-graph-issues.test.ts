import { RoutineGraphSchema } from "@rakazo/contracts";
import { describe, expect, it } from "vitest";
import { dedupeRoutineNodeNames, routineGraphIssues } from "./routine-graph-issues.js";

const context = { usableBotIds: new Set(["bot_1"]), triggers: ["schedule" as const] };
const start = { id: "start", name: "Start", kind: "start" };
const line = (from: string, to: string, port = "out") => ({ id: `${from}-${to}`, from, port, to });

const issues = (nodes: unknown[], edges: unknown[]) =>
  routineGraphIssues(RoutineGraphSchema.parse({ nodes: [start, ...nodes], edges }), context).map(
    ({ nodeId, message }) => `${nodeId}: ${message}`,
  );

describe("routineGraphIssues", () => {
  const find = {
    id: "find",
    name: "Find tickets",
    kind: "action",
    botId: "bot_1",
    tool: "board_tickets",
  };

  it("passes the morning brief", () => {
    const brief = {
      id: "brief",
      name: "Atlas",
      kind: "bot",
      botId: "bot_1",
      instruction: "Brief {{find.tickets}} at {{start.time}}",
    };
    const ask = {
      id: "ask",
      name: "Ask me",
      kind: "ask",
      show: "{{brief.result}}",
      question: "Send this brief?",
    };
    const send = { id: "send", name: "Send", kind: "send", to: "chat", text: "{{ask.text}}" };
    expect(
      issues(
        [find, brief, ask, send],
        [line("start", "find"), line("find", "brief"), line("brief", "ask"), line("ask", "send")],
      ),
    ).toEqual([]);
  });

  it("lists a node Start cannot reach and blank fields", () => {
    expect(
      issues(
        [
          { id: "a", name: "A", kind: "bot", botId: "bot_1", instruction: " " },
          { id: "s", name: "S", kind: "send", to: "chat", text: "" },
        ],
        [line("start", "s")],
      ),
    ).toEqual([
      "a: Connect this step to the routine",
      "a: Say what this step should do",
      "s: Say what to send",
    ]);
  });

  it("lists a bot the owner cannot use and a reply without an email start", () => {
    expect(
      issues(
        [
          { id: "c", name: "C", kind: "condition", botId: "bot_2", question: "Urgent?" },
          { id: "s", name: "S", kind: "send", to: "email_sender", text: "Hi" },
        ],
        [line("start", "c"), line("c", "s", "yes")],
      ),
    ).toEqual([
      "c: This bot is not one you can use",
      "s: Only a routine that starts from email can reply to the sender",
    ]);
  });

  it("lists references to steps that are missing, not before, or lack the field", () => {
    const send = {
      id: "s",
      name: "S",
      kind: "send",
      to: "chat",
      title: "{{gone.x}}",
      text: "{{later.result}} {{find.items}} {{start.subject}}",
    };
    const later = { id: "later", name: "Later", kind: "bot", botId: "bot_1", instruction: "Go" };
    expect(
      issues([find, send, later], [line("start", "find"), line("find", "s"), line("s", "later")]),
    ).toEqual([
      "s: This refers to a step that is not in this routine",
      "s: Later does not run before this step",
      "s: Find tickets has no field 'items'",
      "s: Start has no field 'subject'",
    ]);
  });

  it("accepts any field of a connected app's tool", () => {
    const app = { ...find, tool: "acme_list_orders", name: "Orders" };
    const send = { id: "s", name: "S", kind: "send", to: "chat", text: "{{find.orders.0.id}}" };
    expect(issues([app, send], [line("start", "find"), line("find", "s")])).toEqual([]);
  });
});

describe("dedupeRoutineNodeNames", () => {
  it("fills blank names and numbers repeats, ignoring case", () => {
    const graph = RoutineGraphSchema.parse({
      nodes: [
        { ...start, name: "Begin" },
        { id: "a", name: "Atlas", kind: "bot", botId: "bot_1", instruction: "x" },
        { id: "b", name: "atlas", kind: "bot", botId: "bot_1", instruction: "x" },
        { id: "c", name: "", kind: "ask", show: "x", question: "?" },
        { id: "d", name: "Start", kind: "send", to: "chat", text: "x" },
      ],
      edges: [],
    });
    expect(dedupeRoutineNodeNames(graph).nodes.map((node) => node.name)).toEqual([
      "Start",
      "Atlas",
      "atlas 2",
      "Ask me",
      "Start 2",
    ]);
  });
});
