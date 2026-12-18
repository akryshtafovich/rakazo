import { Trans, useLingui } from "@lingui/react/macro";
import type { Routine } from "@rakazo/contracts";
import { cronFromPreset, defaultCronPreset } from "@rakazo/core";
import {
  Button,
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyTitle,
  Spinner,
  Switch,
} from "@rakazo/ui-web";
import { Plus, X } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Notice } from "../../../components/Notice";
import { formatRelativeTime } from "../../../lib/locale/relative-time";
import { useSave, useSpaceQueries } from "../../../lib/query/query";
import { errorText } from "../../../lib/query/user-error";
import { AskSlip } from "./ask-slip";
import { PageBar } from "./page-bar";
import {
  editedSteps,
  hasUnpublishedDraft,
  routineBotIds,
  useSpaceBots,
  useSpaceRoutines,
  useWaitingRuns,
} from "./routines-data";
import type { SpaceBot } from "./step-look";
import { StepMark, useStepWords } from "./step-look";

/** Every routine in the Space, what waits for the person first. */
export function RoutinesHome() {
  const { t } = useLingui();
  const navigate = useNavigate();
  const queries = useSpaceQueries();
  const [params, setParams] = useSearchParams();
  const { bots, timezone } = useSpaceBots();
  const routines = useSpaceRoutines();
  const waiting = useWaitingRuns().data ?? [];
  const botFilter = params.get("bot");
  const filterBot = botFilter ? bots.find(({ id }) => id === botFilter) : undefined;
  const shown = (routines.data ?? []).filter(
    (routine) => !botFilter || routineBotIds(routine).includes(botFilter),
  );

  const create = useSave({
    save: (_input, rpc) => {
      const botId = filterBot?.id ?? bots[0]?.id;
      if (!botId) throw new Error(t`Make a bot first`);
      return rpc.routines.createDraft({
        botId,
        name: t`New routine`,
        graph: { nodes: [{ id: "start", name: "Start", kind: "start" }], edges: [] },
        crons: [cronFromPreset(defaultCronPreset())],
        timezone,
      });
    },
    stale: [queries.routines.key()],
    onSaved: (routine) => navigate(`/app/routines/${routine.id}`),
    failed: t`Could not make the routine`,
  });
  const toggle = useSave({
    save: (input: { routineId: string; active: boolean }, rpc) => rpc.routines.update(input),
    stale: [queries.routines.key()],
    failed: t`Could not change the routine`,
  });

  const newButton = (
    <Button disabled={create.pending || bots.length === 0} onClick={() => create.run()}>
      <Plus />
      <Trans>New routine</Trans>
    </Button>
  );
  return (
    <div className="flex h-full min-w-0 flex-col bg-background">
      <PageBar title={t`Routines`}>{newButton}</PageBar>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-6">
          {filterBot ? (
            <div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setParams((current) => {
                    const next = new URLSearchParams(current);
                    next.delete("bot");
                    return next;
                  })
                }
              >
                <Trans>Only {filterBot.name}</Trans>
                <X aria-label={t`Show every routine`} />
              </Button>
            </div>
          ) : null}
          {waiting.length > 0 ? (
            <section className="flex flex-col gap-3" aria-label={t`Waiting for you`}>
              {waiting.map(({ run, routineName }) =>
                run.waiting ? (
                  <AskSlip
                    key={run.id}
                    run={{ ...run, waiting: run.waiting }}
                    routineName={routineName}
                  />
                ) : null,
              )}
            </section>
          ) : null}
          {routines.isPending ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : routines.isError ? (
            <Notice tone="error">{errorText(routines.error)}</Notice>
          ) : shown.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>
                  <Trans>No routines yet</Trans>
                </EmptyTitle>
              </EmptyHeader>
              <EmptyContent>{newButton}</EmptyContent>
            </Empty>
          ) : (
            <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {shown.map((routine) => (
                <RoutineRow
                  key={routine.id}
                  routine={routine}
                  bots={bots}
                  onOpen={() => navigate(`/app/routines/${routine.id}`)}
                  onToggle={(active) => toggle.run({ routineId: routine.id, active })}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function RoutineRow({
  routine,
  bots,
  onOpen,
  onToggle,
}: {
  routine: Routine;
  bots: readonly SpaceBot[];
  onOpen: () => void;
  onToggle: (active: boolean) => void;
}) {
  const { t } = useLingui();
  const words = useStepWords();
  const steps = editedSteps(routine);
  const first = steps[0];
  const status = !routine.live
    ? t`Draft, not turned on`
    : hasUnpublishedDraft(routine)
      ? t`Has changes that are not live`
      : !routine.active
        ? t`Off`
        : routine.lastRunAt
          ? t`Last ran ${formatRelativeTime(routine.lastRunAt)}`
          : t`Not run yet`;
  return (
    <li className="flex items-center gap-4 px-4 py-3 hover:bg-muted/50">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-4 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex shrink-0 items-center gap-1" aria-hidden="true">
          {steps.slice(0, 4).map((step) => (
            <StepMark
              key={step.id}
              step={step}
              size={22}
              bot={step.kind === "bot" ? bots.find(({ id }) => id === step.botId) : undefined}
            />
          ))}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body font-medium">{routine.name}</span>
          {first ? (
            <span className="truncate text-body-sm text-muted-foreground">
              {words.text(first).text}
            </span>
          ) : null}
        </span>
        <span className="hidden shrink-0 text-body-sm text-muted-foreground sm:block">
          {status}
        </span>
      </button>
      {routine.live ? (
        <Switch
          checked={routine.active}
          aria-label={t`${routine.name} on`}
          onCheckedChange={onToggle}
        />
      ) : (
        <span className="w-8" />
      )}
    </li>
  );
}
