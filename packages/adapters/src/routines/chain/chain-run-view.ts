import type {
  RoutineChainRun,
  RoutineChainRunStatus,
  RoutineGraph,
  RoutineNode,
  RoutineNodeState,
  RoutineNodeStates,
  RoutineStepState,
} from "@rakazo/contracts";
import {
  RoutineChainEventSchema,
  RoutineGraphSchema,
  RoutineNodeStateSchema,
  RoutineStepSchema,
  RoutineStepStateSchema,
  routineGraphOrder,
} from "@rakazo/contracts";
import {
  allRoutineSteps,
  findRoutineStep,
  routineGraphSteps,
  routineResultBefore,
} from "@rakazo/core";
import * as z from "zod";

const StepsSchema = z.array(RoutineStepSchema);
const StatesSchema = z.record(z.string(), RoutineStepStateSchema);
const NodeStatesSchema = z.record(z.string(), RoutineNodeStateSchema);

type RunWaiting = NonNullable<RoutineChainRun["waiting"]>;

/** A node's output in one line, as a list of steps shows a result. */
function nodeResult(node: RoutineNode, state: RoutineNodeState): string | undefined {
  if (state.summary) return state.summary;
  const output = state.output;
  if (output == null) return undefined;
  if (typeof output === "string") return output;
  const field = output as Record<string, unknown>;
  if (node.kind === "condition") return field.answer === "yes" ? "Yes" : "No";
  const named = { bot: "result", ask: "text", send: "sent" } as Record<string, string>;
  const text = named[node.kind] ? field[named[node.kind] ?? ""] : undefined;
  return typeof text === "string" ? text : JSON.stringify(output);
}

/** A node's state as a tree step's, for clients from before graphs. */
function stepState(node: RoutineNode, state: RoutineNodeState): RoutineStepState {
  const status =
    state.status === "blocked" ? "skipped" : state.status === "cancelled" ? "failed" : state.status;
  const result = nodeResult(node, state);
  const reason =
    state.reason ??
    (node.kind === "condition"
      ? ((state.output as { reason?: string } | undefined)?.reason ?? undefined)
      : undefined);
  return {
    status,
    ...(result !== undefined ? { result } : {}),
    ...(reason !== undefined ? { reason } : {}),
    ...(state.runId ? { runId: state.runId } : {}),
    ...(state.startedAt ? { startedAt: state.startedAt } : {}),
    ...(state.endedAt ? { endedAt: state.endedAt } : {}),
  };
}

/** Each Ask me node of a graph run that waits for the owner, with the text it shows. */
export function graphRunWaiting(graph: RoutineGraph, states: RoutineNodeStates): RunWaiting[] {
  return graph.nodes.flatMap((node) => {
    const state = states[node.id];
    if (node.kind !== "ask" || state?.status !== "waiting") return [];
    const shown = (state.output as { text?: unknown } | undefined)?.text;
    return [
      {
        stepId: node.id,
        question: node.question.trim() || node.name,
        result: typeof shown === "string" ? shown : "",
      },
    ];
  });
}

/**
 * The run as clients read it. A graph run carries its graph and node states, and, for clients
 * from before graphs, its nodes as flat steps with their states.
 */
export function chainRunView(row: {
  id: string;
  routineId: string;
  version: number;
  status: string;
  test: boolean;
  steps: unknown;
  state: unknown;
  startEvent: unknown;
  waitingStepId: string | null;
  createdAt: Date;
  finishedAt: Date | null;
  graph?: unknown;
}): RoutineChainRun {
  const event = RoutineChainEventSchema.parse(row.startEvent);
  const base = {
    id: row.id,
    routineId: row.routineId,
    version: row.version,
    status: row.status as RoutineChainRunStatus,
    test: row.test,
    event,
    trigger: row.test ? ("test" as const) : event.kind,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
  if (row.graph != null) {
    const graph = RoutineGraphSchema.parse(row.graph);
    const nodes = NodeStatesSchema.parse(row.state);
    const byId = new Map(graph.nodes.map((node) => [node.id, node]));
    const state: Record<string, RoutineStepState> = {};
    for (const [id, node] of Object.entries(nodes)) {
      const found = byId.get(id);
      if (found && found.kind !== "start") state[id] = stepState(found, node);
    }
    const order = routineGraphOrder(graph) ?? graph.nodes.map((node) => node.id);
    const failedNodeId = order.find((id) => nodes[id]?.status === "failed");
    return {
      ...base,
      ...(failedNodeId ? { failedNodeId } : {}),
      steps: routineGraphSteps(graph),
      state,
      waiting: graphRunWaiting(graph, nodes)[0] ?? null,
      graph,
      nodes,
    };
  }
  // A run the previous release started on a graph routine: it never ran anything.
  const steps = StepsSchema.safeParse(row.steps).data;
  if (!steps)
    return {
      ...base,
      status: "failed",
      finishedAt: base.finishedAt ?? base.createdAt,
      steps: [],
      state: {},
      waiting: null,
    };
  const state = StatesSchema.parse(row.state);
  const waitingStep = row.waitingStepId ? findRoutineStep(steps, row.waitingStepId) : undefined;
  const failedNodeId = allRoutineSteps(steps).find(
    (step) => state[step.id]?.status === "failed",
  )?.id;
  return {
    ...base,
    ...(failedNodeId ? { failedNodeId } : {}),
    steps,
    state,
    waiting:
      waitingStep?.kind === "ask"
        ? {
            stepId: waitingStep.id,
            question: waitingStep.question,
            result: routineResultBefore(steps, state, waitingStep.id),
          }
        : null,
  };
}
