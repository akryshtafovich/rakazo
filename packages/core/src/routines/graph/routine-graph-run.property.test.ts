import type { RoutineGraph, RoutineNodeStates } from "@rakazo/contracts";
import { RoutineGraphSchema } from "@rakazo/contracts";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { nextRoutineNodes, routineGraphRunStatus } from "./routine-graph-run.js";

const KINDS = ["bot", "action", "condition", "ask", "send"] as const;
type Kind = (typeof KINDS)[number];
type Outcome = { result: "done" | "failed" | "declined"; answer: "yes" | "no" };

function buildGraph(kinds: Kind[], parents: number[][], ports: boolean[][]): RoutineGraph {
  const ids = ["start", ...kinds.map((_, index) => `n${index + 1}`)];
  const kindOf = (index: number) => (index === 0 ? "start" : kinds[index - 1]);
  const nodes = ids.map((id, index) => {
    const kind = kindOf(index);
    if (kind === "start") return { id, name: id, kind };
    if (kind === "ask") return { id, name: id, kind, show: "x", question: "?" };
    if (kind === "send") return { id, name: id, kind, to: "chat", text: "x" };
    if (kind === "action") return { id, name: id, kind, botId: "bot", tool: "web_search" };
    if (kind === "condition") return { id, name: id, kind, botId: "bot", question: "?" };
    return { id, name: id, kind, botId: "bot", instruction: "x" };
  });
  const edges: { id: string; from: string; port: "out" | "yes" | "no"; to: string }[] = [];
  const usedPorts = new Set<string>();
  for (let to = 1; to < ids.length; to++) {
    const from = new Set((parents[to - 1] ?? [0]).map((pick) => pick % to));
    [...from].forEach((source, index) => {
      let port: "out" | "yes" | "no" = "out";
      if (kindOf(source) === "condition") {
        const yesFirst = ports[to - 1]?.[index];
        const free = (yesFirst ? (["yes", "no"] as const) : (["no", "yes"] as const)).find(
          (candidate) => !usedPorts.has(`${source}:${candidate}`),
        );
        if (!free) return;
        port = free;
        usedPorts.add(`${source}:${port}`);
      }
      edges.push({ id: `e${edges.length}`, from: ids[source] ?? "", port, to: ids[to] ?? "" });
    });
  }
  return RoutineGraphSchema.parse({ nodes, edges });
}

const caseArb = fc
  .integer({ min: 1, max: 19 })
  .chain((size) =>
    fc.record({
      kinds: fc.array(fc.constantFrom(...KINDS), { minLength: size, maxLength: size }),
      parents: fc.array(fc.array(fc.nat(), { minLength: 1, maxLength: 3 }), {
        minLength: size,
        maxLength: size,
      }),
      ports: fc.array(fc.array(fc.boolean(), { minLength: 3, maxLength: 3 }), {
        minLength: size,
        maxLength: size,
      }),
      outcomes: fc.array(
        fc.record({
          result: fc.constantFrom("done", "done", "done", "failed", "declined"),
          answer: fc.constantFrom("yes", "no"),
        }),
        { minLength: size + 1, maxLength: size + 1 },
      ),
      orderA: fc.array(fc.nat(), { maxLength: 40 }),
      orderB: fc.array(fc.nat(), { maxLength: 40 }),
    }),
  )
  .map((input) => ({ ...input, graph: buildGraph(input.kinds, input.parents, input.ports) }));

const SETTLED = new Set(["done", "skipped", "blocked", "failed", "declined", "cancelled"]);

/** The edge rules restated on their own, to check the executor against. */
function edgeState(
  graph: RoutineGraph,
  edge: RoutineGraph["edges"][number],
  states: RoutineNodeStates,
) {
  const state = states[edge.from];
  if (!state || !SETTLED.has(state.status)) return null;
  if (state.status === "skipped") return "skipped";
  if (state.status !== "done") return "blocked";
  const source = graph.nodes.find((node) => node.id === edge.from);
  if (source?.kind !== "condition") return "live";
  return (state.output as { answer?: string }).answer === edge.port ? "live" : "skipped";
}

/**
 * Runs a graph to its end the way the server would: record what `nextRoutineNodes` returns,
 * then finish one running node, picked by `order`, with its fixed outcome. Checks P2, P4 and P5
 * at every start and P1 at the end.
 */
function simulate(graph: RoutineGraph, outcomes: Outcome[], order: number[]): RoutineNodeStates {
  const states: RoutineNodeStates = {};
  const running: string[] = [];
  const indexOf = new Map(graph.nodes.map((node, index) => [node.id, index]));
  for (let turn = 0; ; turn++) {
    const next = nextRoutineNodes(graph, states);
    for (const id of next.skip) states[id] = { status: "skipped" };
    for (const id of next.block) states[id] = { status: "blocked" };
    for (const id of next.start) {
      // P2: only a pending node starts, so each starts once.
      expect(states[id]).toBeUndefined();
      const incoming = graph.edges
        .filter((edge) => edge.to === id)
        .map((edge) => edgeState(graph, edge, states));
      // P4: every line in is settled.
      expect(incoming).not.toContain(null);
      // P5: reached by a live line and by no blocked one.
      expect(incoming).not.toContain("blocked");
      if (id !== "start") expect(incoming).toContain("live");
      const kind = graph.nodes.find((node) => node.id === id)?.kind;
      states[id] = { status: kind === "ask" ? "waiting" : "running" };
      running.push(id);
    }
    if (!running.length) {
      // P1: nothing runs and nothing is left pending.
      expect(graph.nodes.filter((node) => !states[node.id])).toEqual([]);
      expect(routineGraphRunStatus(graph, states)).not.toBe("running");
      return states;
    }
    const [id = ""] = running.splice((order[turn % (order.length || 1)] ?? 0) % running.length, 1);
    const outcome = outcomes[indexOf.get(id) ?? 0] as Outcome;
    const kind = graph.nodes.find((node) => node.id === id)?.kind;
    states[id] =
      id === "start" || outcome.result === "done"
        ? { status: "done", output: kind === "condition" ? { answer: outcome.answer } : {} }
        : { status: outcome.result };
  }
}

describe("routine graph runs on random graphs", () => {
  it("end, start each node once and only when settled and live (P1, P2, P4, P5)", () => {
    fc.assert(
      fc.property(caseArb, ({ graph, outcomes, orderA }) => {
        simulate(graph, outcomes, orderA);
      }),
    );
  });

  it("end the same whatever order parallel nodes finish in (P3)", () => {
    fc.assert(
      fc.property(caseArb, ({ graph, outcomes, orderA, orderB }) => {
        expect(simulate(graph, outcomes, orderA)).toEqual(simulate(graph, outcomes, orderB));
      }),
    );
  });
});
