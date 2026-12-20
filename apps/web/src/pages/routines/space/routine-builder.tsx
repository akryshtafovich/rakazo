import { Trans, useLingui } from "@lingui/react/macro";
import { useTimeout } from "@rakazo/chat-ui/hooks";
import type {
  Routine,
  RoutineChainRun,
  RoutineGraph,
  RoutineGraphIssue,
  RoutineGraphLayout,
} from "@rakazo/contracts";
import { routineGraphIssues, routineNodeOutputs, routineStartTriggers } from "@rakazo/core";
import { cronLabels } from "@rakazo/i18n/cron";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle, Spinner } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { Suspense, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { lazyComponent } from "../../../lib/platform/preload-recovery";
import { useSave, useSpaceQueries } from "../../../lib/query/query";
import { useEventListener } from "../../../lib/use-event-listener";
import { routineTriggerSummary } from "../RoutineList";
import { BuilderHeader } from "./builder-header";
import type { AddChoice } from "./canvas/add-step-menu";
import type { AddIntent, CanvasState } from "./canvas/canvas-context";
import { CanvasContext } from "./canvas/canvas-context";
import type { CanvasDraft, CanvasHistory } from "./canvas/canvas-edit";
import {
  addNode,
  blankNode,
  deleteEdges,
  deleteNodes,
  duplicateNode,
  insertOnEdge,
  join,
  moveNodes,
  record,
  redo,
  startHistory,
  undo,
  updateNode,
} from "./canvas/canvas-edit";
import {
  clearSpot,
  insertBetween,
  neverPlaced,
  placeBelow,
  tidyLayout,
} from "./canvas/canvas-layout";
import { StepPanel } from "./canvas/step-panel";
import { useStepTools } from "./canvas/step-tools";
import { useSpaceBots, useSpaceRoutines } from "./routines-data";
import { triggerWords } from "./runs/run-words";
import { RunsTab } from "./runs/runs-tab";
import type { SpaceBot } from "./step-look";

const RoutineCanvas = lazyComponent(() =>
  import("./canvas/routine-canvas").then((module) => module.RoutineCanvas),
);

export function RoutineBuilder({ routineId }: { routineId: string }) {
  const queries = useSpaceQueries();
  const routines = useSpaceRoutines();
  const { bots } = useSpaceBots();
  const routine = routines.data?.find(({ id }) => id === routineId);
  const view = useQuery({
    ...queries.routines.graph.queryOptions({ input: { routineId } }),
    enabled: routine !== undefined,
  });
  if (routine && view.data)
    return <Builder key={routine.id} routine={routine} view={view.data} bots={bots} />;
  if (routines.isPending || (routine && view.isPending))
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner />
      </div>
    );
  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyTitle>
          <Trans>This routine is gone</Trans>
        </EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <Link to="/app/routines" className="underline underline-offset-4">
          <Trans>All routines</Trans>
        </Link>
      </EmptyContent>
    </Empty>
  );
}

type GraphView = {
  graph: RoutineGraph;
  draftGraph: RoutineGraph | null;
  layout: RoutineGraphLayout;
  issues?: RoutineGraphIssue[];
};

const SAVE_AFTER_MS = 700;
const NO_ISSUES: RoutineGraphIssue[] = [];

/** The graph being edited, in its saved places; one never placed by hand opens tidied. */
const editedDraft = (view: GraphView): CanvasDraft => {
  const graph = view.draftGraph ?? view.graph;
  return { graph, layout: neverPlaced(graph, view.layout) ? tidyLayout(graph) : view.layout };
};
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
const byNode = (list: readonly RoutineGraphIssue[]) => {
  const map = new Map<string, RoutineGraphIssue[]>();
  for (const issue of list) map.set(issue.nodeId, [...(map.get(issue.nodeId) ?? []), issue]);
  return map;
};

function Builder({
  routine,
  view,
  bots,
}: {
  routine: Routine;
  view: GraphView;
  bots: readonly SpaceBot[];
}) {
  const { t, i18n } = useLingui();
  const queries = useSpaceQueries();
  const editable = routine.editable !== false;
  const stale = [queries.routines.key()];
  const graphKey = queries.routines.graph.key({ input: { routineId: routine.id } });

  // Edits stay here until saved; the server's copy replaces them only when none are pending.
  const [history, setHistory] = useState<CanvasHistory>(() => startHistory(editedDraft(view)));
  const [unsaved, setUnsaved] = useState(false);
  const [layoutUnsaved, setLayoutUnsaved] = useState(false);
  const serverGraph = JSON.stringify(view.draftGraph ?? view.graph);
  const [seen, setSeen] = useState(serverGraph);
  if (seen !== serverGraph) {
    setSeen(serverGraph);
    if (!unsaved)
      setHistory((now) => ({
        ...now,
        present: {
          graph: view.draftGraph ?? view.graph,
          layout: { ...view.layout, ...now.present.layout },
        },
      }));
  }
  const draft = history.present;
  const [tab, setTab] = useState<"steps" | "runs">("steps");
  const [shownRunId, setShownRunId] = useState<string | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [focus, setFocus] = useState<{ id: string; at: number } | null>(null);

  const triggers = useMemo(() => routineStartTriggers(routine), [routine]);
  const issues = useMemo(() => {
    const list = routineGraphIssues(draft.graph, {
      usableBotIds: new Set(bots.map(({ id }) => id)),
      triggers,
    });
    return { list, byNode: byNode(list) };
  }, [draft.graph, bots, triggers]);
  const warnings = useMemo(
    () => byNode((view.issues ?? NO_ISSUES).filter((issue) => issue.warning)),
    [view.issues],
  );

  const edit = (change: (now: CanvasDraft) => CanvasDraft | null) => {
    if (!editable) return;
    setHistory((now) => {
      const next = change(now.present);
      return next ? record(now, next) : now;
    });
    // A new step's place is saved with its graph, so it opens where it was put.
    setUnsaved(true);
    setLayoutUnsaved(true);
  };
  const step = (move: (now: CanvasHistory) => CanvasHistory) => {
    if (!editable) return;
    setHistory(move);
    setUnsaved(true);
    setLayoutUnsaved(true);
  };
  useEventListener(window, "keydown", (event) => {
    if (
      tab !== "steps" ||
      !(event.metaKey || event.ctrlKey) ||
      event.key.toLowerCase() !== "z" ||
      isTyping(event.target)
    )
      return;
    event.preventDefault();
    step(event.shiftKey ? redo : undo);
  });

  const sent = useRef<string | null>(null);
  const graphRef = useRef(draft.graph);
  graphRef.current = draft.graph;
  const saveGraph = useSave({
    save: (graph: RoutineGraph, rpc) => {
      sent.current = JSON.stringify(graph);
      return rpc.routines.saveGraph({ routineId: routine.id, graph });
    },
    stale: [graphKey, ...stale],
    onSaved: (_, graph) => {
      if (JSON.stringify(graph) === JSON.stringify(graphRef.current)) setUnsaved(false);
    },
    failed: t`Could not save the steps`,
  });
  useTimeout(
    () => saveGraph.run(draft.graph),
    unsaved && !saveGraph.pending && sent.current !== JSON.stringify(draft.graph)
      ? SAVE_AFTER_MS
      : null,
    draft.graph,
  );
  const saveLayout = useSave({
    save: (layout: RoutineGraphLayout, rpc) =>
      rpc.routines.saveLayout({ routineId: routine.id, layout }),
    onSaved: () => setLayoutUnsaved(false),
    failed: t`Could not save where the steps are`,
  });
  const ownLayout = () => {
    const ids = new Set(draft.graph.nodes.map((node) => node.id));
    return Object.fromEntries(Object.entries(draft.layout).filter(([id]) => ids.has(id)));
  };
  useTimeout(
    () => saveLayout.run(ownLayout()),
    layoutUnsaved && !saveLayout.pending ? SAVE_AFTER_MS : null,
    draft.layout,
  );
  const saveFirst = async (rpc: Parameters<Parameters<typeof useSave>[0]["save"]>[1]) => {
    if (unsaved) await rpc.routines.saveGraph({ routineId: routine.id, graph: draft.graph });
  };
  const update = useSave({
    save: (input: { name?: string; crons?: string[] }, rpc) =>
      rpc.routines.update({ routineId: routine.id, ...input }),
    stale,
    failed: t`Could not change the routine`,
  });
  const test = useSave({
    save: async (sample: string, rpc) => {
      await saveFirst(rpc);
      return rpc.routines.test({
        routineId: routine.id,
        version: "draft",
        ...(sample.trim() ? { sample: sample.trim() } : {}),
      });
    },
    stale,
    onSaved: (run: RoutineChainRun) => {
      setUnsaved(false);
      setShownRunId(run.id);
      setTab("runs");
    },
    failed: t`Could not start the test`,
  });

  const tools = useStepTools(routine.botId).data;
  const outputs = useMemo(() => {
    const byId = new Map(
      draft.graph.nodes.map((node) => [node.id, routineNodeOutputs(node, triggers)]),
    );
    return (id: string) => byId.get(id);
  }, [draft.graph, triggers]);
  const start = useMemo(() => {
    const kinds = triggers.filter((trigger) => trigger !== "manual").map(triggerWords);
    return {
      title:
        routineTriggerSummary({ ...routine, active: true }, cronLabels(i18n.locale), i18n.locale) ||
        t`Runs by hand`,
      summary: kinds.join(", ") || t`By hand`,
    };
  }, [routine, triggers, i18n.locale, t]);
  const canvasState = useMemo<Omit<CanvasState, "onAdd">>(
    () => ({
      graph: draft.graph,
      bots,
      outputs,
      issues: issues.byNode,
      warnings,
      run: null,
      readOnly: !editable,
      start,
    }),
    [draft.graph, bots, outputs, issues.byNode, warnings, editable, start],
  );

  const hasDraft = view.draftGraph !== null || unsaved;

  /** The step the add menu places a new one under: the one picked, else the last to run. */
  const anchorId = () => {
    const picked = [...selected].find((id) => draft.graph.nodes.some((node) => node.id === id));
    return picked ?? draft.graph.nodes.at(-1)?.id ?? "start";
  };
  const addStep = (choice: AddChoice, intent: AddIntent, dropAt?: { x: number; y: number }) => {
    const node = blankNode(choice.kind, {
      botId: routine.botId,
      ...(choice.kind === "action"
        ? {
            tool: choice.tool.name,
            name: choice.tool.label ?? undefined,
            askFirst: choice.tool.effect !== "reads",
          }
        : {}),
    });
    edit((now) => {
      if (intent.kind === "edge") {
        const edge = now.graph.edges.find((item) => item.id === intent.edgeId);
        const placed = edge
          ? insertBetween(now.layout, edge.from, edge.to)
          : { at: placeBelow(now.layout, anchorId()), layout: now.layout };
        return insertOnEdge({ ...now, layout: placed.layout }, intent.edgeId, node, placed.at);
      }
      if (intent.kind === "after")
        return addNode(
          now,
          node,
          dropAt ? clearSpot(now.layout, dropAt) : placeBelow(now.layout, intent.from),
          intent,
        );
      return addNode(now, node, placeBelow(now.layout, anchorId()));
    });
    setSelected(new Set([node.id]));
  };

  const panelId = selected.size === 1 ? [...selected][0] : undefined;
  const panelNode = draft.graph.nodes.find((node) => node.id === panelId);

  return (
    <div className="flex h-full min-w-0 flex-col bg-background">
      <BuilderHeader
        routine={routine}
        graph={draft.graph}
        tools={tools}
        tab={tab}
        onTab={setTab}
        hasDraft={hasDraft}
        issueCount={issues.list.length}
        onFix={() => {
          const first = issues.list[0];
          if (!first) return;
          setTab("steps");
          setSelected(new Set([first.nodeId]));
          setFocus({ id: first.nodeId, at: Date.now() });
        }}
        saveFirst={saveFirst}
        onSaved={() => setUnsaved(false)}
        onDiscarded={() => {
          setUnsaved(false);
          setHistory(startHistory({ graph: view.graph, layout: draft.layout }));
        }}
        onRename={(name) => update.run({ name })}
        test={{ pending: test.pending, run: (sample) => test.run(sample) }}
        onRunStarted={(chainRunId) => {
          setShownRunId(chainRunId);
          setTab("runs");
        }}
      />
      {tab === "runs" ? (
        <RunsTab
          routine={routine}
          bots={bots}
          triggers={triggers}
          layout={draft.layout}
          start={start}
          shownRunId={shownRunId}
          onShow={setShownRunId}
        />
      ) : (
        <div className="flex min-h-0 flex-1">
          <div className="min-h-0 min-w-0 flex-1">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center">
                  <Spinner />
                </div>
              }
            >
              <RoutineCanvas
                state={canvasState}
                layout={draft.layout}
                tools={tools}
                botId={routine.botId}
                selected={selected}
                onSelect={setSelected}
                focus={focus}
                onMove={(moved, done) => {
                  setHistory((now) => moveNodes(now, moved));
                  if (done && editable) setLayoutUnsaved(true);
                }}
                onJoin={(from, port, to) => edit((now) => join(now, from, port, to))}
                onRemove={(nodeIds, edgeIds) =>
                  edit((now) => deleteEdges(deleteNodes(now, nodeIds), edgeIds))
                }
                onAdd={addStep}
                onTidy={() => {
                  setHistory((now) => moveNodes(now, tidyLayout(now.present.graph)));
                  setLayoutUnsaved(true);
                }}
              />
            </Suspense>
          </div>
          {panelNode ? (
            <CanvasContext.Provider value={{ ...canvasState, onAdd: () => {} }}>
              <StepPanel
                key={panelNode.id}
                node={panelNode}
                routine={routine}
                bots={bots}
                readOnly={!editable}
                issues={[
                  ...(issues.byNode.get(panelNode.id) ?? []),
                  ...(warnings.get(panelNode.id) ?? []),
                ]}
                onChange={(node) => edit((now) => updateNode(now, node))}
                onDuplicate={() => edit((now) => duplicateNode(now, panelNode.id))}
                onDelete={() => {
                  edit((now) => deleteNodes(now, [panelNode.id]));
                  setSelected(new Set());
                }}
                onCrons={(crons) => update.run({ crons })}
                onClose={() => setSelected(new Set())}
              />
            </CanvasContext.Provider>
          ) : null}
        </div>
      )}
    </div>
  );
}
