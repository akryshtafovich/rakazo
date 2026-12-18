import { Trans, useLingui } from "@lingui/react/macro";
import { useTimeout } from "@rakazo/chat-ui/hooks";
import type { Routine, RoutineChainRun, RoutineStep } from "@rakazo/contracts";
import { findRoutineStep, routineChainIssues } from "@rakazo/core";
import { cronLabels } from "@rakazo/i18n/cron";
import {
  Button,
  cn,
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
  SectionHeading,
  Spinner,
  Textarea,
  toast,
} from "@rakazo/ui-web";
import { Popover, PopoverContent, PopoverTrigger } from "@rakazo/ui-web/components/ui/popover";
import { useQuery } from "@tanstack/react-query";
import { Ellipsis, FlaskConical } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { formatRelativeTime } from "../../../lib/locale/relative-time";
import { useSave, useSpaceQueries } from "../../../lib/query/query";
import { routineTriggerSummary } from "../RoutineList";
import { AskSlip } from "./ask-slip";
import type { Slot, StepKind } from "./chain-edit";
import { blankStep, insertStep, lastBotId, removeStep, updateStep } from "./chain-edit";
import { ChainView, START } from "./chain-view";
import { PageBar } from "./page-bar";
import { editedSteps, hasUnpublishedDraft, useSpaceBots, useSpaceRoutines } from "./routines-data";
import type { SpaceBot } from "./step-look";
import { StepMark } from "./step-look";
import { StartSettings, StepSettings } from "./step-settings";

export function RoutineBuilder({ routineId }: { routineId: string }) {
  const routines = useSpaceRoutines();
  const { bots } = useSpaceBots();
  const routine = routines.data?.find(({ id }) => id === routineId);
  if (routine) return <Builder key={routine.id} routine={routine} bots={bots} />;
  if (routines.isPending)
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

const SAVE_AFTER_MS = 700;

function Builder({ routine, bots }: { routine: Routine; bots: readonly SpaceBot[] }) {
  const { t, i18n } = useLingui();
  const navigate = useNavigate();
  const queries = useSpaceQueries();
  const editable = routine.editable !== false;

  // Edits stay here until saved; the server's copy replaces them only when none are pending.
  const [steps, setSteps] = useState(() => editedSteps(routine));
  const [unsaved, setUnsaved] = useState(false);
  const serverSteps = JSON.stringify(editedSteps(routine));
  const [seen, setSeen] = useState(serverSteps);
  if (seen !== serverSteps) {
    setSeen(serverSteps);
    if (!unsaved) setSteps(editedSteps(routine));
  }
  const [selected, setSelected] = useState<string | null>(null);
  const [armed, setArmed] = useState<StepKind | null>(null);
  const [shownRunId, setShownRunId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const issues = useMemo(
    () =>
      new Map(
        routineChainIssues(steps, {
          usableBotIds: new Set(bots.map(({ id }) => id)),
          startsFromEmail: routine.emailSenders != null,
        }).map((issue) => [issue.stepId, issue.message]),
      ),
    [steps, bots, routine.emailSenders],
  );

  const stale = [queries.routines.key()];
  const sent = useRef<string | null>(null);
  const saveDraft = useSave({
    save: (next: RoutineStep[], rpc) => {
      sent.current = JSON.stringify(next);
      return rpc.routines.saveDraft({ routineId: routine.id, steps: next });
    },
    stale,
    onSaved: (_, next) => {
      if (JSON.stringify(next) === JSON.stringify(stepsRef.current)) setUnsaved(false);
    },
    failed: t`Could not save the steps`,
  });
  const stepsRef = useRef(steps);
  stepsRef.current = steps;
  useTimeout(
    () => saveDraft.run(steps),
    unsaved && !saveDraft.pending && sent.current !== JSON.stringify(steps) ? SAVE_AFTER_MS : null,
    steps,
  );

  const edit = (next: RoutineStep[]) => {
    setSteps(next);
    setUnsaved(true);
  };
  const add = (slot: Slot, kind: StepKind) => {
    const step = blankStep(kind, lastBotId(steps, bots[0]?.id ?? routine.botId));
    edit(insertStep(steps, slot, step));
    setArmed(null);
    setSelected(step.id);
    setShownRunId(null);
  };

  const update = useSave({
    save: (input: { name?: string; crons?: string[] }, rpc) =>
      rpc.routines.update({ routineId: routine.id, ...input }),
    stale,
    failed: t`Could not change the routine`,
  });
  const publish = useSave({
    save: async (_input, rpc) => {
      if (unsaved) await rpc.routines.saveDraft({ routineId: routine.id, steps });
      return rpc.routines.publish({ routineId: routine.id, turnOn: !routine.live });
    },
    stale,
    onSaved: () => {
      setUnsaved(false);
      toast.success(routine.live ? t`Updated` : t`Turned on`);
    },
    failed: t`Could not update the routine`,
  });
  const discard = useSave({
    save: (_input, rpc) => rpc.routines.discardDraft({ routineId: routine.id }),
    stale,
    onSaved: (saved) => {
      setUnsaved(false);
      setSteps(editedSteps(saved));
      setSelected(null);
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
    onSaved: () => toast.success(t`Started`),
    failed: t`Could not start the routine`,
  });
  const sampleId = useId();
  const [sample, setSample] = useState("");
  const [testOpen, setTestOpen] = useState(false);
  const test = useSave({
    save: async (_input, rpc) => {
      if (unsaved) await rpc.routines.saveDraft({ routineId: routine.id, steps });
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
      setSelected(null);
      setShownRunId(run.id);
    },
    failed: t`Could not start the test`,
  });

  const shownRun = useQuery({
    ...queries.routines.chainRun.queryOptions({ input: { chainRunId: shownRunId ?? "" } }),
    enabled: shownRunId !== null,
  }).data;
  const runs = useQuery(
    queries.routines.chainRuns.queryOptions({ input: { routineId: routine.id } }),
  ).data?.runs;

  const hasDraft = hasUnpublishedDraft(routine) || unsaved;
  const firstIssue = [...issues.keys()][0];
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
  const shownSteps = shownRun?.steps ?? steps;
  const selectedStep =
    selected && selected !== START ? findRoutineStep(shownSteps, selected) : undefined;
  const readOnly = !editable || shownRun !== undefined;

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
        {editable ? (
          <>
            <Popover open={testOpen} onOpenChange={setTestOpen}>
              <PopoverTrigger
                render={
                  <Button variant="secondary">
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
                <Button
                  disabled={test.pending}
                  onClick={() => {
                    if (firstIssue) {
                      setSelected(firstIssue);
                      setTestOpen(false);
                      toast.error(issues.get(firstIssue));
                      return;
                    }
                    test.run();
                  }}
                >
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
              disabled={publish.pending || (routine.live && !hasDraft)}
              onClick={() => {
                if (firstIssue) {
                  setSelected(firstIssue);
                  setShownRunId(null);
                  toast.error(issues.get(firstIssue));
                  return;
                }
                publish.run();
              }}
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
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {shownRun ? (
            <div className="flex items-center gap-3 border-border border-b bg-muted/50 px-4 py-2 text-body-sm">
              <span className="text-muted-foreground">
                {shownRun.test ? <Trans>Test run</Trans> : <Trans>Run</Trans>}{" "}
                {formatRelativeTime(shownRun.createdAt)}
              </span>
              <Button
                variant="secondary"
                size="sm"
                className="ms-auto"
                onClick={() => setShownRunId(null)}
              >
                <Trans>Back to editing</Trans>
              </Button>
            </div>
          ) : null}
          <div className="min-h-0 flex-1 overflow-auto">
            <ChainView
              steps={shownSteps}
              bots={bots}
              startText={startText}
              selected={selected}
              onSelect={(id) => setSelected((now) => (now === id ? null : id))}
              states={shownRun?.state ?? null}
              issues={issues}
              onAdd={readOnly ? null : add}
              armed={armed}
            />
          </div>
          {readOnly ? null : <Tray armed={armed} onArm={setArmed} bots={bots} />}
        </div>
        <aside className="flex max-h-[45vh] shrink-0 flex-col gap-6 overflow-y-auto border-border border-t bg-card p-5 lg:max-h-none lg:w-80 lg:border-s lg:border-t-0">
          {selected === START ? (
            <StartSettings
              routine={routine}
              startText={startText}
              readOnly={readOnly}
              onCrons={(crons) => update.run({ crons })}
            />
          ) : selectedStep ? (
            <StepSettings
              key={selectedStep.id}
              step={selectedStep}
              bots={bots}
              startsFromEmail={routine.emailSenders != null}
              issue={issues.get(selectedStep.id)}
              readOnly={readOnly}
              state={shownRun?.state[selectedStep.id]}
              onChange={(next) => edit(updateStep(steps, next.id, () => next))}
              onRemove={() => {
                edit(removeStep(steps, selectedStep.id));
                setSelected(null);
              }}
            />
          ) : (
            <Overview
              runs={runs}
              shownRunId={shownRunId}
              onShow={(id) => {
                setSelected(null);
                setShownRunId(id);
              }}
            />
          )}
        </aside>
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

/** The pieces a routine is made of. One pressed marks the places it can go. */
function Tray({
  armed,
  onArm,
  bots,
}: {
  armed: StepKind | null;
  onArm: (kind: StepKind | null) => void;
  bots: readonly SpaceBot[];
}) {
  const { t } = useLingui();
  const pieces: [StepKind, string][] = [
    ["bot", t`Bot step`],
    ["tool", t`Tool`],
    ["condition", t`Condition`],
    ["ask", t`Ask me`],
    ["send", t`Send`],
  ];
  return (
    <div
      role="toolbar"
      aria-label={t`Steps to add`}
      className="flex shrink-0 items-center justify-center gap-1 border-border border-t bg-card p-2"
    >
      {pieces.map(([kind, label]) => (
        <button
          key={kind}
          type="button"
          aria-pressed={armed === kind}
          onClick={() => onArm(armed === kind ? null : kind)}
          className={cn(
            "flex w-20 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-body-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
            armed === kind
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <StepMark
            step={{ kind, botId: bots[0]?.id }}
            bot={bots[0]}
            size={28}
            inverted={armed === kind}
          />
          {label}
        </button>
      ))}
    </div>
  );
}

function Overview({
  runs,
  shownRunId,
  onShow,
}: {
  runs: RoutineChainRun[] | undefined;
  shownRunId: string | null;
  onShow: (id: string) => void;
}) {
  const { t } = useLingui();
  const waiting = runs?.find((run) => run.status === "waiting" && run.waiting);
  const label = (run: RoutineChainRun) =>
    ({
      running: t`Running`,
      waiting: t`Waiting for you`,
      completed: t`Done`,
      failed: t`Failed`,
      stopped: t`Stopped`,
      declined: t`You said no`,
      skipped: t`Skipped`,
    })[run.status];
  return (
    <>
      {waiting?.waiting ? <AskSlip run={{ ...waiting, waiting: waiting.waiting }} /> : null}
      <section className="flex flex-col gap-2">
        <SectionHeading as="h2">
          <Trans>Runs</Trans>
        </SectionHeading>
        {runs === undefined ? (
          <Spinner />
        ) : runs.length === 0 ? (
          <p className="text-body text-muted-foreground">
            <Trans>No runs yet. Test it to see what each step does.</Trans>
          </p>
        ) : (
          <ul className="-mx-2 flex flex-col">
            {runs.map((run) => (
              <li key={run.id}>
                <button
                  type="button"
                  aria-pressed={shownRunId === run.id}
                  onClick={() => onShow(run.id)}
                  className={cn(
                    "flex w-full flex-col rounded-lg px-2 py-1.5 text-start outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                    shownRunId === run.id && "bg-muted",
                  )}
                >
                  <span className="text-body">{label(run)}</span>
                  <span className="text-body-sm text-muted-foreground">
                    {run.test
                      ? t`Test, ${formatRelativeTime(run.createdAt)}`
                      : formatRelativeTime(run.createdAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
