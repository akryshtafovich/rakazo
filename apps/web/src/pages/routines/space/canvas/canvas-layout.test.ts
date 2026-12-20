import type { RoutineEdge, RoutineGraph, RoutineNode } from "@rakazo/contracts";
import { routineGraphLayout } from "@rakazo/core";
import { describe, expect, it } from "vitest";
import { blankNode } from "./canvas-edit";
import { clearSpot, insertBetween, needsTidy, placeBelow, tidyLayout } from "./canvas-layout";

const start: RoutineNode = { id: "start", name: "Start", kind: "start" };
const bot = (id: string) => ({ ...blankNode("bot", { botId: "b1" }, id), name: id });
const line = (from: string, to: string, port: RoutineEdge["port"] = "out"): RoutineEdge => ({
  id: `${from}-${to}`,
  from,
  port,
  to,
});

describe("tidy up", () => {
  it("puts parallel steps side by side and the step they meet in under both", () => {
    const graph: RoutineGraph = {
      nodes: [start, bot("a"), bot("b"), bot("c")],
      edges: [line("start", "a"), line("start", "b"), line("a", "c"), line("b", "c")],
    };
    const layout = tidyLayout(graph);
    expect(layout.a?.y).toBe(layout.b?.y);
    expect(layout.a?.y).toBeGreaterThan(layout.start?.y ?? 0);
    expect(layout.c?.y).toBeGreaterThan(layout.a?.y ?? 0);
    expect(Math.abs((layout.a?.x ?? 0) - (layout.b?.x ?? 0))).toBeGreaterThanOrEqual(272);
    expect(layout.c?.x).toBe(layout.start?.x);
  });

  it("keeps a condition's Yes on the left and No on the right, each branch in its lane", () => {
    const check = { ...blankNode("condition", { botId: "b1" }, "check"), name: "Check" };
    const graph: RoutineGraph = {
      nodes: [start, check, bot("no"), bot("yes"), bot("after")],
      edges: [
        line("start", "check"),
        line("check", "no", "no"),
        line("check", "yes", "yes"),
        line("yes", "after"),
      ],
    };
    const layout = tidyLayout(graph);
    expect(layout.yes?.x).toBeLessThan(layout.no?.x ?? 0);
    expect(layout.after?.x).toBe(layout.yes?.x);
  });
});

describe("placing a new step", () => {
  const layout = { start: { x: 0, y: 0 }, a: { x: 0, y: 112 } };

  it("goes under its step, beside whatever is already there", () => {
    expect(placeBelow(layout, "a")).toEqual({ x: 0, y: 224 });
    expect(placeBelow(layout, "start")).toEqual({ x: 304, y: 112 });
  });

  it("never lands on a step where it was dropped", () => {
    expect(clearSpot(layout, { x: 20, y: 120 })).toEqual({ x: 324, y: 120 });
  });

  it("put on a line, takes the place of the line's end and moves what is below down", () => {
    const below = { ...layout, b: { x: 0, y: 224 }, side: { x: 304, y: 0 } };
    const { at, layout: moved } = insertBetween(below, "start", "a");
    expect(at).toEqual({ x: 0, y: 112 });
    expect(moved.a).toEqual({ x: 0, y: 224 });
    expect(moved.b).toEqual({ x: 0, y: 336 });
    expect(moved.side).toEqual({ x: 304, y: 0 });
  });

  it("put on a long line, fits between its ends without moving anything", () => {
    const far = { start: { x: 0, y: 0 }, a: { x: 0, y: 400 } };
    expect(insertBetween(far, "start", "a")).toEqual({ at: { x: 0, y: 112 }, layout: far });
  });
});

it("tidies the server's made-up positions but keeps saved ones", () => {
  const graph: RoutineGraph = { nodes: [start, bot("a")], edges: [line("start", "a")] };
  expect(needsTidy(graph, routineGraphLayout(graph))).toBe(true);
  expect(needsTidy(graph, tidyLayout(graph))).toBe(false);
});

it("tidies a layout from the old left-to-right canvas but keeps the owner's own", () => {
  const graph: RoutineGraph = {
    nodes: [start, bot("a"), bot("b")],
    edges: [line("start", "a"), line("a", "b")],
  };
  const old = { start: { x: 0, y: 0 }, a: { x: 320, y: 0 }, b: { x: 640, y: 40 } };
  expect(needsTidy(graph, old)).toBe(true);
  // The owner put b beside a, and a above Start: their placement, kept.
  const own = { start: { x: 0, y: 112 }, a: { x: 0, y: 0 }, b: { x: 304, y: 0 } };
  expect(needsTidy(graph, own)).toBe(false);
  expect(needsTidy(graph, { ...old, b: { x: 320, y: 112 } })).toBe(false);
});
