import type { RoutineNodeStates } from "@rakazo/contracts";
import { describe, expect, it } from "vitest";
import { capRoutineNodeOutput } from "./routine-node-outputs.js";
import {
  fillRoutineReferences,
  routineInstructionData,
  routineReferences,
  splitRoutineReferences,
} from "./routine-references.js";

const tickets = [
  { ref: "OPS-1", title: "Fix login" },
  { ref: "OPS-2", title: "Renew certificate" },
];
const states: RoutineNodeStates = {
  start: { status: "done", output: { text: "Scheduled", time: "09:00" } },
  find: { status: "done", output: { tickets, count: 2 } },
  atlas: { status: "skipped" },
  big: { status: "done", output: { items: [] }, truncated: true },
};
const scope = {
  nodes: [
    { id: "start", name: "Start" },
    { id: "find", name: "Find tickets" },
    { id: "atlas", name: "Atlas" },
    { id: "big", name: "Read page" },
  ],
  states,
};

describe("routineReferences", () => {
  it("finds references in strings at any depth", () => {
    expect(routineReferences({ a: ["{{find.tickets.0.ref}} and {{ start }}"], b: 1 })).toEqual([
      { nodeId: "find", path: ["tickets", "0", "ref"] },
      { nodeId: "start", path: [] },
    ]);
  });
});

describe("fillRoutineReferences", () => {
  it("keeps the type of a value that is one whole reference", () => {
    expect(
      fillRoutineReferences({ list: "{{find.tickets}}", n: " {{find.count}} " }, scope),
    ).toEqual({
      value: { list: tickets, n: 2 },
    });
  });

  it("writes values into text, lists and objects as JSON", () => {
    expect(
      fillRoutineReferences("At {{start.time}}: {{find.tickets.1.title}}, {{find.count}}", scope),
    ).toEqual({ value: "At 09:00: Renew certificate, 2" });
    expect(fillRoutineReferences("{{find.tickets.0}}!", scope)).toEqual({
      value: '{"ref":"OPS-1","title":"Fix login"}!',
    });
  });

  it("reads a skipped node as empty", () => {
    expect(fillRoutineReferences(["{{atlas.result}}", "Brief: {{atlas.result}}"], scope)).toEqual({
      value: [null, "Brief: "],
    });
  });

  it("fails on a field the output does not have, naming the node and the field", () => {
    expect(fillRoutineReferences({ q: "{{find.items}}" }, scope)).toEqual({
      error: "Find tickets has no field 'items'",
    });
    expect(fillRoutineReferences("{{find.tickets.5.ref}}", scope)).toEqual({
      error: "Find tickets has no field 'tickets.5'",
    });
    expect(fillRoutineReferences("{{big.items.0}}", scope)).toEqual({
      error: "Read page has no field 'items.0' (its output was too large and was cut)",
    });
    expect(fillRoutineReferences("{{find.tickets.constructor}}", scope)).toEqual({
      error: "Find tickets has no field 'tickets.constructor'",
    });
  });
});

describe("routineInstructionData", () => {
  it("names references in the text and hands their values back as data", () => {
    expect(
      routineInstructionData("Write a brief from {{find.tickets}}. Again: {{find.tickets}}", scope),
    ).toEqual({
      text: "Write a brief from [Find tickets.tickets]. Again: [Find tickets.tickets]",
      data: [{ label: "Find tickets.tickets", value: JSON.stringify(tickets) }],
    });
  });

  it("fails like a fill when a field is missing", () => {
    expect(routineInstructionData("Use {{find.items}}", scope)).toEqual({
      error: "Find tickets has no field 'items'",
    });
  });
});

describe("capRoutineNodeOutput", () => {
  it("keeps an output that fits", () => {
    expect(capRoutineNodeOutput({ a: 1 }, 100)).toEqual({ output: { a: 1 }, truncated: false });
  });

  it("cuts strings and drops trailing items until the JSON fits", () => {
    const output = { title: "Page", text: "x\n".repeat(500), results: Array(50).fill("item") };
    const capped = capRoutineNodeOutput(output, 400);
    expect(capped.truncated).toBe(true);
    expect(JSON.stringify(capped.output).length).toBeLessThanOrEqual(400);
    expect(capped.output).toMatchObject({ title: "Page" });
  });
});

describe("splitRoutineReferences", () => {
  it("splits text around references and joins back to the same text", () => {
    const text = "Brief from {{find.tickets}} and {{start}}.";
    const parts = splitRoutineReferences(text);
    expect(parts).toEqual([
      { text: "Brief from " },
      { nodeId: "find", path: ["tickets"], token: "{{find.tickets}}" },
      { text: " and " },
      { nodeId: "start", path: [], token: "{{start}}" },
      { text: "." },
    ]);
    expect(parts.map((part) => ("token" in part ? part.token : part.text)).join("")).toBe(text);
  });
});
