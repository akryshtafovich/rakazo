import { Trans, useLingui } from "@lingui/react/macro";
import { useTimeout } from "@rakazo/chat-ui/hooks";
import type {
  Routine,
  RoutineChainRun,
  RoutineGraph,
  RoutineGraphIssue,
  RoutineGraphLayout,
  RoutineNodeStates,
} from "@rakazo/contracts";
import {
  routineGraphFromChain,
  routineGraphIssues,
  routineGraphLayout,
  routineNodeOutputs,
  routineStartTriggers,
} from "@rakazo/core";
import { cronLabels } from "@rakazo/i18n/cron";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyTitle,
  Input,
  Label,
  Spinner,
  Textarea,
  toast,
} from "@rakazo/ui-web";
import { Popover, PopoverContent, PopoverTrigger } from "@rakazo/ui-web/components/ui/popover";
import { useQuery } from "@tanstack/react-query";
import { Ellipsis, FlaskConical, History } from "lucide-react";
import { Suspense, useId, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { formatRelativeTime } from "../../../lib/locale/relative-time";
import { lazyComponent } from "../../../lib/platform/preload-recovery";
import { useSave, useSpaceQueries } from "../../../lib/query/query";
import { useEventListener } from "../../../lib/use-event-listener";
import { routineTriggerSummary } from "../RoutineList";
import { useStepTools } from "./canvas/action-fields";
import type { AddChoice } from "./canvas/add-step-menu";
import type { AddIntent } from "./canvas/canvas-context";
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
import { RunsPanel } from "./canvas/runs-panel";
import { PageBar } from "./page-bar";
import { useSpaceBots, useSpaceRoutines } from "./routines-data";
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
};

const SAVE_AFTER_MS = 700;
const editedDraft = (view: GraphView): CanvasDraft => ({
  graph: view.draftGraph ?? view.graph,
  layout: view.layout,
});
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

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
  const navigate = useNavigate();
  const queries = useSpaceQueries();
  const editable = routine.editable !== false;
  const stale = [queries.routines.key()];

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
  const [shownRunId, setShownRunId] = useState<string | null>(null);
  const [runsOpen, setRunsOpen] = useState(false);
  const [focus, setFocus] = useState<{ id: string; at: number } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const triggers = useMemo(() => routineStartTriggers(routine), [routine]);
  const issues = useMemo(() => {
    const list = routineGraphIssues(draft.graph, {
      usableBotIds: new Set(bots.map(({ id }) => id)),
      triggers,
    });
    const byNode = new Map<string, RoutineGraphIssue[]>();
    for (const issue of list)
      byNode.set(issue.nodeId, [...(byNode.get(issue.nodeId) ?? []), issue]);
    return { list, byNode };
  }, [draft.graph, bots, triggers]);

  const edit = (change: (now: CanvasDraft) => CanvasDraft | null) => {
    if (!editable || shownRunId) return;
    setHistory((now) => {
      const next = change(now.present);
      return next ? record(now, next) : now;
    });
    // A new step's place is saved with its graph, so it opens where it was put.
    setUnsaved(true);
    setLayoutUnsaved(true);
  };
  const step = (move: (now: CanvasHistory) => CanvasHistory) => {
    if (!editable || shownRunId) return;
    setHistory(move);
    setUnsaved(true);
    setLayoutUnsaved(true);
  };
  useEventListener(window, "keydown", (event) => {
    if (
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
    stale: [queries.routines.graph.key({ input: { routineId: routine.id } }), ...stale],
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
    layoutUnsaved && !saveLayout.pending && !shownRunId ? SAVE_AFTER_MS : null,
    draft.layout,
  );

  const update = useSave({
    save: (input: { name?: string; crons?: string[] }, rpc) =>
      rpc.routines.update({ routineId: routine.id, ...input }),
    stale,
    failed: t`Could not change the routine`,
  });
  const saveFirst = async (rpc: Parameters<Parameters<typeof useSave>[0]["save"]>[1]) => {
    if (unsaved) await rpc.routines.saveGraph({ routineId: routine.id, graph: draft.graph });
  };
  const publish = useSave({
    save: async (_input, rpc) => {
      await saveFirst(rpc);
      return rpc.routines.publish({ routineId: routine.id, turnOn: !routine.live });
    },
    stale: [queries.routines.graph.key({ input: { routineId: routine.id } }), ...stale],
    onSaved: () => {
      setUnsaved(false);
      toast.success(routine.live ? t`Updated` : t`Turned on`);
    },
    failed: t`Could not update the routine`,
  });
  const discard = useSave({
    save: (_input, rpc) => rpc.routines.discardDraft({ routineId: routine.id }),
    stale: [queries.routines.graph.key({ input: { routineId: routine.id } }), ...stale],
    onSaved: () => {
      setUnsaved(false);
      setHistory(startHistory({ graph: view.graph, layout: draft.layout }));
    },
    failed: t`Could not drop the changes`,
  });
  const remove = useSave({
    save: (_input, rpc) => rpc.routines.remove({ routineId: routine.id }),
    stale,
    closesScreen: true,
    onSaved: () => navigate("/app/routines"),
    failed: t`Could not delete the routine`,
  });
  const runNow = useSave({
    save: (_input, rpc) => rpc.routines.testRun({ routineId: routine.id }),
    stale,
    onSaved: (started) => {
      toast.success(t`Started`);
      if (started.chainRunId) setShownRunId(started.chainRunId);
    },
    failed: t`Could not start the routine`,
  });
  const sampleId = useId();
  const [sample, setSample] = useState("");
  const [testOpen, setTestOpen] = useState(false);
  const test = useSave({
    save: async (_input, rpc) => {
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
      setTestOpen(false);
      setShownRunId(run.id);
    },
    failed: t`Could not start the test`,
  });
  const stop = useSave({
    save: (chainRunId: string, rpc) => rpc.routines.stopChainRun({ chainRunId }),
    stale,
    failed: t`Could not stop the run`,
  });

  const shownRun = useQuery({
    ...queries.routines.chainRun.queryOptions({ input: { chainRunId: shownRunId ?? "" } }),
    enabled: shownRunId !== null,
  }).data;
  const runs = useQuery({
    ...queries.routines.chainRuns.queryOptions({ input: { routineId: routine.id } }),
    enabled: runsOpen,
  }).data?.runs;
  const tools = useStepTools(routine.botId).data;

  const runView = useMemo(
    () => (shownRun ? runOnCanvas(shownRun, routine, bots) : null),
    [shownRun, routine, bots],
  );
  const shownGraph = runView?.graph ?? draft.graph;
  const shownLayout = useMemo(
    () => (runView ? { ...routineGraphLayout(runView.graph), ...draft.layout } : draft.layout),
    [runView, draft.layout],
  );
  const outputs = useMemo(() => {
    const byId = new Map(
      shownGraph.nodes.map((node) => [node.id, routineNodeOutputs(node, triggers)]),
    );
    return (id: string) => byId.get(id);
  }, [shownGraph, triggers]);

  const hasDraft = view.draftGraph !== null || unsaved;
  const blocked = issues.list.length > 0;
  const startText = routineTriggerSummary(
    { ...routine, active: true },
    cronLabels(i18n.locale),
    i18n.locale,
  );
  const status = !routine.live
    ? t`Draft, not turned on`
    : hasDraft
      ? t`Has changes that are not live`
      : routine.active
        ? t`On`
        : t`Off`;

  const addStep = (choice: AddChoice, intent: AddIntent, at: { x: number; y: number }) => {
    const node = blankNode(choice.kind, {
      botId: routine.botId,
      ...(choice.kind === "action"
        ? {
            tool: choice.tool.name,
            name: choice.tool.label ?? undefined,
            askFirst: choice.tool.readOnly !== true,
          }
        : {}),
    });
    edit((now) =>
      intent.kind === "edge"
        ? insertOnEdge(now, intent.edgeId, node, at)
        : addNode(now, node, at, intent.kind === "after" ? intent : undefined),
    );
  };
  const firstIssue = issues.list[0];

  return (
    <div className="flex h-full min-w-0 flex-col bg-background">
      <PageBar
        back={{ to: "/app/routines", label: t`All routines` }}
        title={
          <>
            <NameField
              name={routine.name}
              disabled={!editable}
              onSave={(name) => update.run({ name })}
            />
            <span className="hidden truncate text-body-sm text-muted-foreground md:block">
              {status}
            </span>
          </>
        }
      >
        {editable && blocked && !shownRun ? (
          <Button
            variant="ghost"
            className="text-warning hover:text-warning"
            onClick={() => firstIssue && setFocus({ id: firstIssue.nodeId, at: Date.now() })}
          >
            {t`${issues.list.length} to fix`}
          </Button>
        ) : null}
        <Button
          variant={runsOpen ? "secondary" : "ghost"}
          aria-pressed={runsOpen}
          onClick={() => setRunsOpen((open) => !open)}
        >
          <History />
          <Trans>Runs</Trans>
        </Button>
        {editable ? (
          <>
            <Popover open={testOpen} onOpenChange={setTestOpen}>
              <PopoverTrigger
                render={
                  <Button variant="secondary" disabled={blocked}>
                    <FlaskConical />
                    <Trans>Test</Trans>
                  </Button>
                }
              />
              <PopoverContent align="end" className="flex w-80 flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={sampleId} className="text-body-sm text-muted-foreground">
                    <Trans>What starts the test (optional)</Trans>
                  </Label>
                  <Textarea
                    id={sampleId}
                    rows={4}
                    value={sample}
                    placeholder={t`An email asking where an order is`}
                    onChange={(event) => setSample(event.target.value)}
                  />
                </div>
                <Button disabled={test.pending || blocked} onClick={() => test.run()}>
                  <Trans>Run the test</Trans>
                </Button>
              </PopoverContent>
            </Popover>
            {routine.live && hasDraft ? (
              <Button variant="secondary" disabled={discard.pending} onClick={() => discard.run()}>
                <Trans>Discard</Trans>
              </Button>
            ) : null}
            <Button
              disabled={publish.pending || blocked || (routine.live && !hasDraft)}
              onClick={() => publish.run()}
            >
              {routine.live ? <Trans>Update</Trans> : <Trans>Turn on</Trans>}
            </Button>
          </>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon" aria-label={t`More`}>
                <Ellipsis />
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem disabled={!routine.live} onClick={() => runNow.run()}>
              <Trans>Run now</Trans>
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => setConfirmDelete(true)}>
              <Trans>Delete</Trans>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </PageBar>
      {shownRun ? (
        <div className="flex items-center gap-3 border-border border-b bg-muted/50 px-4 py-2 text-body-sm">
          <span className="text-muted-foreground">
            {shownRun.test
              ? t`Test run, ${formatRelativeTime(shownRun.createdAt)}`
              : t`Run, ${formatRelativeTime(shownRun.createdAt)}`}
          </span>
          <span className="ms-auto flex gap-2">
            {shownRun.status === "running" || shownRun.status === "waiting" ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={stop.pending}
                onClick={() => stop.run(shownRun.id)}
              >
                <Trans>Stop</Trans>
              </Button>
            ) : null}
            <Button variant="secondary" size="sm" onClick={() => setShownRunId(null)}>
              <Trans>Back to editing</Trans>
            </Button>
          </span>
        </div>
      ) : null}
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
              key={shownRun?.id ?? "draft"}
              state={{
                routine,
                graph: shownGraph,
                bots,
                outputs,
                issues: issues.byNode,
                run: runView && shownRun ? { run: shownRun, states: runView.states } : null,
                readOnly: !editable,
                startText,
                onChange: (node) => edit((now) => updateNode(now, node)),
                onDelete: (id) => edit((now) => deleteNodes(now, [id])),
                onDuplicate: (id) => edit((now) => duplicateNode(now, id)),
                onCrons: (crons) => update.run({ crons }),
              }}
              layout={shownLayout}
              tools={tools}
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
            />
          </Suspense>
        </div>
        {runsOpen ? (
          <RunsPanel
            runs={runs}
            shownRunId={shownRunId}
            onShow={(id) => setShownRunId((now) => (now === id ? null : id))}
            onClose={() => setRunsOpen(false)}
          />
        ) : null}
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onCancel={() => setConfirmDelete(false)}
        title={t`Delete ${routine.name}?`}
        description={t`It stops running, and its runs are no longer listed.`}
        confirmLabel={t`Delete`}
        busy={remove.pending}
        onConfirm={() => remove.run()}
      />
    </div>
  );
}

/**
 * A run as the canvas draws it: a graph run on its own graph; a run from before graphs on its
 * steps converted, each step's state as its node's.
 */
function runOnCanvas(
  run: RoutineChainRun,
  routine: Routine,
  bots: readonly SpaceBot[],
): { graph: RoutineGraph; states: RoutineNodeStates } {
  if (run.graph) return { graph: run.graph, states: run.nodes ?? {} };
  const graph = routineGraphFromChain(run.steps, {
    botId: routine.botId,
    botNames: new Map(bots.map((bot) => [bot.id, bot.name])),
  });
  const states: RoutineNodeStates = {};
  for (const [id, state] of Object.entries(run.state)) {
    states[id] = {
      status: state.status,
      ...(state.result ? { output: { result: state.result } } : {}),
      ...(state.reason ? { reason: state.reason } : {}),
    };
  }
  return { graph, states };
}

function NameField({
  name,
  disabled,
  onSave,
}: {
  name: string;
  disabled: boolean;
  onSave: (name: string) => void;
}) {
  const { t } = useLingui();
  const [value, setValue] = useState(name);
  const [shown, setShown] = useState(name);
  if (shown !== name) {
    setShown(name);
    setValue(name);
  }
  return (
    <Input
      aria-label={t`Routine name`}
      value={value}
      disabled={disabled}
      maxLength={120}
      size="lg"
      className="max-w-72 border-transparent bg-transparent text-body-lg font-medium shadow-none hover:border-border"
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => {
        const next = value.trim();
        if (next && next !== name) onSave(next);
        else setValue(name);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}
