import { Trans, useLingui } from "@lingui/react/macro";
import type {
  Routine,
  RoutineChainRun,
  RoutineGraph,
  RoutineGraphLayout,
  RoutineNodeStates,
  RoutineStartTrigger,
} from "@rakazo/contracts";
import { routineGraphFromChain, routineNodeOutputs } from "@rakazo/core";
import {
  Button,
  cn,
  Empty,
  EmptyHeader,
  EmptyTitle,
  SectionHeading,
  Spinner,
} from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { CircleAlert, RotateCcw } from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { lazyComponent } from "../../../../lib/platform/preload-recovery";
import { useSave, useSpaceQueries } from "../../../../lib/query/query";
import { tidyLayout } from "../canvas/canvas-layout";
import { useRoutineTime } from "../routine-time";
import type { SpaceBot } from "../step-look";
import { RunPanel } from "./run-panel";
import { runStatusWords, spanWords, triggerWords } from "./run-words";

const RoutineCanvas = lazyComponent(() =>
  import("../canvas/routine-canvas").then((module) => module.RoutineCanvas),
);

const NO_ISSUES = new Map();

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

/** The step a run opens on: where it failed, else where it waits. */
function firstShown(run: RoutineChainRun, states: RoutineNodeStates): string | null {
  if (run.failedNodeId) return run.failedNodeId;
  return Object.entries(states).find(([, state]) => state.status === "waiting")?.[0] ?? null;
}

/** Past runs beside the one open on its own graph, read only, and the step picked in it. */
export function RunsTab({
  routine,
  bots,
  triggers,
  layout,
  start,
  shownRunId,
  onShow,
}: {
  routine: Routine;
  bots: readonly SpaceBot[];
  triggers: readonly RoutineStartTrigger[];
  /** Where the draft's steps sit, so a run of the same steps looks the same. */
  layout: RoutineGraphLayout;
  start: { title: string; summary: string };
  shownRunId: string | null;
  onShow: (id: string) => void;
}) {
  const queries = useSpaceQueries();
  const runs = useQuery(
    queries.routines.chainRuns.queryOptions({ input: { routineId: routine.id } }),
  ).data?.runs;
  const shownId = shownRunId ?? runs?.[0]?.id ?? null;
  const run = useQuery({
    ...queries.routines.chainRun.queryOptions({ input: { chainRunId: shownId ?? "" } }),
    enabled: shownId !== null,
  }).data;
  return (
    <div className="flex min-h-0 flex-1">
      <RunList runs={runs} shownId={shownId} onShow={onShow} />
      {run ? (
        <RunView
          key={run.id}
          run={run}
          routine={routine}
          bots={bots}
          triggers={triggers}
          layout={layout}
          start={start}
          onShow={onShow}
        />
      ) : runs?.length === 0 ? (
        <Empty className="flex-1">
          <EmptyHeader>
            <EmptyTitle>
              <Trans>No runs yet</Trans>
            </EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-1 items-center justify-center">
          <Spinner />
        </div>
      )}
    </div>
  );
}

function RunList({
  runs,
  shownId,
  onShow,
}: {
  runs: readonly RoutineChainRun[] | undefined;
  shownId: string | null;
  onShow: (id: string) => void;
}) {
  const { t } = useLingui();
  const time = useRoutineTime();
  return (
    <nav
      aria-label={t`Runs`}
      className="flex w-72 shrink-0 flex-col overflow-y-auto border-border border-e px-2 py-3"
    >
      {runs === undefined ? <Spinner className="m-3" /> : null}
      <ul className="flex flex-col gap-0.5">
        {runs?.map((run) => {
          const took = spanWords(run.createdAt, run.finishedAt);
          return (
            <li key={run.id}>
              <button
                type="button"
                aria-current={shownId === run.id ? "true" : undefined}
                onClick={() => onShow(run.id)}
                className={cn(
                  "grid w-full grid-cols-[1fr_auto] gap-x-2 rounded-[11px] px-3 py-2 text-start outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                  shownId === run.id && "bg-secondary hover:bg-secondary",
                )}
              >
                <span className="truncate text-body tabular-nums">
                  {time.dayTime(run.createdAt)}
                </span>
                <span
                  className={cn(
                    "flex items-center gap-1 self-center text-body-sm",
                    run.status === "waiting" || run.status === "failed"
                      ? "font-medium text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {run.status === "failed" ? (
                    <CircleAlert aria-hidden className="size-3.5 text-destructive" />
                  ) : null}
                  {runStatusWords(run.status)}
                </span>
                <span className="col-span-2 truncate text-body-sm text-muted-foreground">
                  {took ? `${triggerWords(run.trigger)}, ${took}` : triggerWords(run.trigger)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function RunView({
  run,
  routine,
  bots,
  triggers,
  layout,
  start,
  onShow,
}: {
  run: RoutineChainRun;
  routine: Routine;
  bots: readonly SpaceBot[];
  triggers: readonly RoutineStartTrigger[];
  layout: RoutineGraphLayout;
  start: { title: string; summary: string };
  onShow: (id: string) => void;
}) {
  const { t } = useLingui();
  const time = useRoutineTime();
  const queries = useSpaceQueries();
  const shown = useMemo(() => runOnCanvas(run, routine, bots), [run, routine, bots]);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => {
    const first = firstShown(run, shown.states);
    return new Set(first ? [first] : []);
  });
  const runLayout = useMemo(
    () => (shown.graph.nodes.every((node) => layout[node.id]) ? layout : tidyLayout(shown.graph)),
    [shown.graph, layout],
  );
  const outputs = useMemo(() => {
    const byId = new Map(
      shown.graph.nodes.map((node) => [node.id, routineNodeOutputs(node, triggers)]),
    );
    return (id: string) => byId.get(id);
  }, [shown.graph, triggers]);
  const stop = useSave({
    save: (_input, rpc) => rpc.routines.stopChainRun({ chainRunId: run.id }),
    stale: [queries.routines.key()],
    failed: t`Could not stop the run`,
  });
  const again = useSave({
    save: async (_input, rpc) =>
      run.test
        ? (await rpc.routines.test({ routineId: routine.id, version: "draft" })).id
        : ((await rpc.routines.testRun({ routineId: routine.id })).chainRunId ?? null),
    stale: [queries.routines.key()],
    onSaved: (id) => {
      if (id) onShow(id);
    },
    failed: t`Could not start the routine`,
  });
  const live = run.status === "running" || run.status === "waiting";
  const failedAt = shown.graph.nodes.find((node) => node.id === run.failedNodeId)?.name;
  const took = spanWords(run.createdAt, run.finishedAt);
  const outcome =
    run.status === "failed" && failedAt
      ? took
        ? t`Failed at ${failedAt} after ${took}`
        : t`Failed at ${failedAt}`
      : took
        ? `${runStatusWords(run.status)}, ${took}`
        : runStatusWords(run.status);
  const nodeId = picked.size === 1 ? [...picked][0] : undefined;
  const node = shown.graph.nodes.find((item) => item.id === nodeId);
  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-border border-b px-6 py-3">
          <div className="min-w-0 flex-1">
            <SectionHeading as="h2" className="truncate text-body tabular-nums">
              {time.longDayTime(run.createdAt)}
            </SectionHeading>
            <p className="truncate text-body-sm text-muted-foreground">
              {triggerWords(run.trigger)}. {outcome}
            </p>
          </div>
          {live ? (
            <Button variant="secondary" disabled={stop.pending} onClick={() => stop.run()}>
              <Trans>Stop run</Trans>
            </Button>
          ) : routine.editable !== false && (run.test || routine.live) ? (
            <Button
              variant={run.status === "failed" ? "default" : "secondary"}
              disabled={again.pending}
              onClick={() => again.run()}
            >
              <RotateCcw />
              <Trans>Run again</Trans>
            </Button>
          ) : null}
        </div>
        <div className="min-h-0 flex-1">
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center">
                <Spinner />
              </div>
            }
          >
            <RoutineCanvas
              state={{
                graph: shown.graph,
                bots,
                outputs,
                issues: NO_ISSUES,
                warnings: NO_ISSUES,
                run: { run, states: shown.states },
                readOnly: true,
                start,
              }}
              layout={runLayout}
              tools={undefined}
              botId={routine.botId}
              selected={picked}
              onSelect={setPicked}
            />
          </Suspense>
        </div>
      </div>
      {node ? (
        <RunPanel
          run={run}
          node={node}
          startTitle={start.title}
          state={shown.states[node.id]}
          declared={outputs(node.id) ?? null}
          onClose={() => setPicked(new Set())}
        />
      ) : null}
    </>
  );
}
