import type { RoutineNodeStates } from "@rakazo/contracts";
import { describe, expect, it } from "vitest";
import {
  nextRoutineNodes,
  routineGraphRunStatus,
  routineNodesToCancel,
} from "./routine-graph-run.js";

type Kind = "start" | "bot" | "condition";
const graph = (kinds: Record<string, Kind>, lines: string[]) => ({
  nodes: Object.entries(kinds).map(([id, kind]) => ({ id, kind })),
  edges: lines.map((line, index) => {
    const [from = "", port = "", to = ""] = line.split(" ");
    return { id: `e${index}`, from, port: port as "out" | "yes" | "no", to };
  }),
});
const done = (output: Record<string, string> = {}) => ({ status: "done" as const, output });

describe("nextRoutineNodes", () => {
  const fork = graph({ start: "start", a: "bot", b: "bot", m: "bot" }, [
    "start out a",
    "start out b",
    "a out m",
    "b out m",
  ]);

  it("starts Start, then every node it leads to at once", () => {
    expect(nextRoutineNodes(fork, {}).start).toEqual(["start"]);
    expect(nextRoutineNodes(fork, { start: done() }).start).toEqual(["a", "b"]);
  });

  it("starts a merge only once every line into it is settled", () => {
    const states: RoutineNodeStates = { start: done(), a: done(), b: { status: "running" } };
    expect(nextRoutineNodes(fork, states)).toEqual({ start: [], skip: [], block: [] });
    expect(nextRoutineNodes(fork, { ...states, b: done() }).start).toEqual(["m"]);
  });

  it("skips the side a condition did not choose, and what only it reaches", () => {
    const branch = graph({ start: "start", c: "condition", a: "bot", x: "bot", b: "bot" }, [
      "start out c",
      "c yes a",
      "a out x",
      "c no b",
    ]);
    expect(nextRoutineNodes(branch, { start: done(), c: done({ answer: "no" }) })).toEqual({
      start: ["b"],
      skip: ["a", "x"],
      block: [],
    });
  });

  it("runs the step where both sides of a condition meet again", () => {
    const rejoin = graph({ start: "start", c: "condition", a: "bot", m: "bot" }, [
      "start out c",
      "c yes a",
      "a out m",
      "c no m",
    ]);
    expect(nextRoutineNodes(rejoin, { start: done(), c: done({ answer: "no" }) })).toEqual({
      start: ["m"],
      skip: ["a"],
      block: [],
    });
  });

  it("blocks what depends on a failure and lets the sibling branch run", () => {
    const chain = graph({ start: "start", a: "bot", a2: "bot", a3: "bot", b: "bot" }, [
      "start out a",
      "a out a2",
      "a2 out a3",
      "start out b",
    ]);
    const states: RoutineNodeStates = { start: done(), a: { status: "failed" } };
    expect(nextRoutineNodes(chain, states)).toEqual({
      start: ["b"],
      skip: [],
      block: ["a2", "a3"],
    });
  });

  it("blocks a merge after a failed branch even though the other line is live", () => {
    const states: RoutineNodeStates = { start: done(), a: { status: "failed" }, b: done() };
    expect(nextRoutineNodes(fork, states)).toEqual({ start: [], skip: [], block: ["m"] });
  });

  it("never runs a node nothing leads to", () => {
    const loose = graph({ start: "start", a: "bot" }, []);
    expect(nextRoutineNodes(loose, {})).toEqual({ start: ["start"], skip: ["a"], block: [] });
  });
});

describe("routineGraphRunStatus", () => {
  const pair = graph({ start: "start", a: "bot", b: "bot" }, ["start out a", "start out b"]);

  it("is running while any node is pending, running or waiting", () => {
    expect(routineGraphRunStatus(pair, { start: done(), a: done() })).toBe("running");
    expect(
      routineGraphRunStatus(pair, { start: done(), a: done(), b: { status: "waiting" } }),
    ).toBe("running");
  });

  it("is the worst outcome once nothing is left", () => {
    const end = (a: "failed" | "declined" | "cancelled" | "skipped", b: "declined" | "done") =>
      routineGraphRunStatus(pair, { start: done(), a: { status: a }, b: { status: b } });
    expect(end("failed", "declined")).toBe("failed");
    expect(end("declined", "done")).toBe("stopped");
    expect(end("cancelled", "done")).toBe("stopped");
    expect(end("skipped", "done")).toBe("completed");
  });
});

describe("routineNodesToCancel", () => {
  it("names every node not settled yet", () => {
    const pair = graph({ start: "start", a: "bot", b: "bot" }, ["start out a", "start out b"]);
    expect(routineNodesToCancel(pair, { start: done(), a: { status: "running" } })).toEqual([
      "a",
      "b",
    ]);
  });
});
