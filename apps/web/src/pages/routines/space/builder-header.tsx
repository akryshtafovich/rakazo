import { Trans, useLingui } from "@lingui/react/macro";
import type { Routine, RoutineGraph, RoutineNode } from "@rakazo/contracts";
import {
  BotAvatar,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  Label,
  SectionHeading,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from "@rakazo/ui-web";
import { Popover, PopoverContent, PopoverTrigger } from "@rakazo/ui-web/components/ui/popover";
import { Ellipsis } from "lucide-react";
import type { ReactNode } from "react";
import { useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { useSave, useSpaceQueries } from "../../../lib/query/query";
import { KIND_ICON } from "./canvas/canvas-words";
import type { StepTool } from "./canvas/step-tools";
import { testPlan } from "./canvas/test-plan";
import { PageBar } from "./page-bar";
import { useRoutineTime } from "./routine-time";
import { useSpaceBots } from "./routines-data";

type BuilderHeaderProps = {
  routine: Routine;
  graph: RoutineGraph;
  tools: readonly StepTool[] | undefined;
  tab: "steps" | "runs";
  onTab: (tab: "steps" | "runs") => void;
  /** The draft differs from what is live. */
  hasDraft: boolean;
  /** Issues that stop the draft from going live or being tested. */
  issueCount: number;
  onFix: () => void;
  /** Saves edits still waiting, before publishing or testing. */
  saveFirst: (rpc: Parameters<Parameters<typeof useSave>[0]["save"]>[1]) => Promise<void>;
  onSaved: () => void;
  onDiscarded: () => void;
  onRename: (name: string) => void;
  test: { pending: boolean; run: (sample: string) => void };
  onRunStarted: (chainRunId: string) => void;
};

/**
 * The routine's bar: its name, whether it runs and when next, Steps and Runs, and what to do
 * with edits that are not live yet.
 */
export function BuilderHeader(props: BuilderHeaderProps) {
  const { routine, hasDraft, issueCount, tab } = props;
  const { t } = useLingui();
  const navigate = useNavigate();
  const queries = useSpaceQueries();
  const time = useRoutineTime();
  const stale = [queries.routines.key()];
  const graphKey = queries.routines.graph.key({ input: { routineId: routine.id } });
  const editable = routine.editable !== false;
  const blocked = issueCount > 0;
  const [confirmDelete, setConfirmDelete] = useState(false);

  const publish = useSave({
    save: async (turnOn: boolean, rpc) => {
      await props.saveFirst(rpc);
      return rpc.routines.publish({ routineId: routine.id, turnOn });
    },
    stale: [graphKey, ...stale],
    onSaved: (_, turnOn) => {
      props.onSaved();
      toast.success(turnOn ? t`Turned on` : t`Published`);
    },
    failed: t`Could not publish the routine`,
  });
  const toggle = useSave({
    save: (active: boolean, rpc) => rpc.routines.update({ routineId: routine.id, active }),
    stale,
    failed: t`Could not change the routine`,
  });
  const discard = useSave({
    save: (_input, rpc) => rpc.routines.discardDraft({ routineId: routine.id }),
    stale: [graphKey, ...stale],
    onSaved: () => props.onDiscarded(),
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
      if (started.chainRunId) props.onRunStarted(started.chainRunId);
    },
    failed: t`Could not start the routine`,
  });

  const on = routine.live && routine.active;
  const edited = routine.live && hasDraft;
  return (
    <div className="relative">
      <PageBar
        back={{ to: "/app/routines", label: t`All routines` }}
        title={
          <>
            <NameField name={routine.name} disabled={!editable} onSave={props.onRename} />
            <Switch
              aria-label={t`Routine on`}
              checked={on}
              disabled={toggle.pending || publish.pending || (!routine.live && blocked)}
              onCheckedChange={(next) =>
                routine.live ? toggle.run(next) : next ? publish.run(true) : undefined
              }
            />
            <span
              className={`hidden truncate text-body-sm md:block ${on ? "text-muted-foreground" : ""}`}
            >
              {on
                ? routine.nextRunAt
                  ? t`On, next run ${time.next(routine.nextRunAt)}`
                  : t`On`
                : t`Off`}
            </span>
          </>
        }
      >
        {editable && blocked && tab === "steps" ? (
          <Button variant="ghost" className="text-warning hover:text-warning" onClick={props.onFix}>
            {t`${issueCount} to fix`}
          </Button>
        ) : null}
        {edited ? (
          <span className="hidden text-body-sm text-faint-foreground lg:block">
            <Trans>Edited, not published</Trans>
          </span>
        ) : null}
        {editable && tab === "steps" ? (
          <TestPopover
            graph={props.graph}
            tools={props.tools}
            disabled={blocked}
            pending={props.test.pending}
            onStart={props.test.run}
          />
        ) : null}
        {editable && edited ? (
          <Button disabled={publish.pending || blocked} onClick={() => publish.run(false)}>
            <Trans>Publish</Trans>
          </Button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon" aria-label={t`More`}>
                <Ellipsis />
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-48">
            {editable && edited ? (
              <DropdownMenuItem disabled={discard.pending} onClick={() => discard.run()}>
                <Trans>Discard changes</Trans>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem disabled={!routine.live} onClick={() => runNow.run()}>
              <Trans>Run now</Trans>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setConfirmDelete(true)}>
              <Trans>Delete</Trans>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </PageBar>
      <Tabs
        value={tab}
        onValueChange={(next) => props.onTab(next as "steps" | "runs")}
        className="absolute top-3 left-1/2 -translate-x-1/2"
      >
        <TabsList>
          <TabsTrigger value="steps" className="px-3.5">
            <Trans>Steps</Trans>
          </TabsTrigger>
          <TabsTrigger value="runs" className="px-3.5">
            <Trans>Runs</Trans>
          </TabsTrigger>
        </TabsList>
      </Tabs>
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

/** What a test of the draft will do with each step, and the button that starts it. */
function TestPopover({
  graph,
  tools,
  disabled,
  pending,
  onStart,
}: {
  graph: RoutineGraph;
  tools: readonly StepTool[] | undefined;
  disabled: boolean;
  pending: boolean;
  onStart: (sample: string) => void;
}) {
  const { t } = useLingui();
  const sampleId = useId();
  const [open, setOpen] = useState(false);
  const [sample, setSample] = useState("");
  const plan = testPlan(graph, (node) => tools?.find((tool) => tool.name === node.tool)?.effect);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button variant="secondary" disabled={disabled}>
            <Trans>Test</Trans>
          </Button>
        }
      />
      <PopoverContent align="end" className="flex w-80 flex-col gap-4 p-4">
        <PlanGroup label={t`Runs for real`} nodes={plan.real} />
        <PlanGroup label={t`Waits for your answer`} nodes={plan.waits} />
        <PlanGroup label={t`Shown to you, not sent`} nodes={plan.preview} />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={sampleId} className="font-normal text-body-sm text-muted-foreground">
            <Trans>What starts it (optional)</Trans>
          </Label>
          <Textarea
            id={sampleId}
            rows={2}
            value={sample}
            placeholder={t`An email asking where an order is`}
            onChange={(event) => setSample(event.target.value)}
          />
        </div>
        <Button
          className="self-end"
          disabled={pending || disabled}
          onClick={() => {
            onStart(sample);
            setOpen(false);
          }}
        >
          <Trans>Start test</Trans>
        </Button>
      </PopoverContent>
    </Popover>
  );
}

function PlanGroup({ label, nodes }: { label: string; nodes: readonly RoutineNode[] }) {
  if (!nodes.length) return null;
  return (
    <section className="flex flex-col gap-1">
      <SectionHeading variant="label">{label}</SectionHeading>
      <ul className="flex flex-col">
        {nodes.map((node) => (
          <li key={node.id} className="flex h-8 items-center gap-2.5 text-body">
            <PlanMark node={node} />
            <span className="truncate">{node.name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PlanMark({ node }: { node: RoutineNode }): ReactNode {
  const { bots } = useSpaceBots();
  const bot =
    node.kind === "bot" || node.kind === "action"
      ? bots.find((item) => item.id === node.botId)
      : undefined;
  if (bot)
    return <BotAvatar color={bot.color} avatarSet={bot.avatarSet} identity={bot.id} size={18} />;
  const Icon = KIND_ICON[node.kind];
  return <Icon aria-hidden className="size-4 text-muted-foreground" strokeWidth={1.75} />;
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
      style={{ width: `${Math.max(value.length, 4) + 2}ch` }}
      className="max-w-64 border-transparent bg-transparent px-2 font-medium text-body-lg shadow-none hover:border-border dark:bg-transparent"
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
