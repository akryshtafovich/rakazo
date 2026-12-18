import { Trans, useLingui } from "@lingui/react/macro";
import type { RoutineStep, RoutineStepState } from "@rakazo/contracts";
import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@rakazo/ui-web";
import { Clock, Plus } from "lucide-react";
import type { ReactNode } from "react";
import type { Slot, StepKind } from "./chain-edit";
import type { SpaceBot } from "./step-look";
import { StepMark, useStepWords } from "./step-look";

export const START = "start";

type ChainProps = {
  steps: readonly RoutineStep[];
  bots: readonly SpaceBot[];
  startText: string;
  selected: string | null;
  onSelect: (id: string) => void;
  /** Each step's state in the run on screen, if one is. */
  states: Record<string, RoutineStepState> | null;
  issues: ReadonlyMap<string, string>;
  /** Null when the chain is read only. */
  onAdd: ((slot: Slot, kind: StepKind) => void) | null;
  armed: StepKind | null;
};

/** The chain top to bottom: where it starts, each step, and a condition's two branches side by side. */
export function ChainView(props: ChainProps) {
  const { t } = useLingui();
  return (
    <div className="flex min-w-fit flex-col items-center px-6 pt-6 pb-16">
      <Node
        id={START}
        selected={props.selected === START}
        onSelect={props.onSelect}
        mark={
          <span
            aria-hidden="true"
            className="flex size-7 items-center justify-center rounded-[9px] bg-muted"
          >
            <Clock className="size-4" strokeWidth={1.75} />
          </span>
        }
        title={t`Starts`}
        text={props.startText}
      />
      <List {...props} list={props.steps} conditionId={null} branch={null} />
    </div>
  );
}

function List({
  list,
  conditionId,
  branch,
  ...props
}: ChainProps & {
  list: readonly RoutineStep[];
  conditionId: string | null;
  branch: "yes" | "no" | null;
}) {
  return (
    <>
      <AddSlot {...props} slot={{ conditionId, branch, index: 0 }} />
      {list.map((step, index) => (
        <div key={step.id} className="flex flex-col items-center">
          <StepNode {...props} step={step} />
          {step.kind === "condition" ? <Branches {...props} step={step} /> : null}
          <AddSlot {...props} slot={{ conditionId, branch, index: index + 1 }} />
        </div>
      ))}
    </>
  );
}

function Branches({
  step,
  ...props
}: ChainProps & { step: Extract<RoutineStep, { kind: "condition" }> }) {
  const branch = (which: "yes" | "no") => (
    <div className="flex min-w-72 flex-col items-center border-border border-t-2 pt-3">
      <span className="text-body-sm font-medium text-muted-foreground">
        {which === "yes" ? <Trans>Yes</Trans> : <Trans>No</Trans>}
      </span>
      <List {...props} list={step[which]} conditionId={step.id} branch={which} />
      {(which === "yes" ? step.yesEnds : step.noEnds) ? (
        <span className="text-body-sm text-muted-foreground">
          <Trans>Ends here</Trans>
        </span>
      ) : null}
    </div>
  );
  return (
    <div className="flex items-start gap-6 pt-3">
      {branch("yes")}
      {branch("no")}
    </div>
  );
}

function StepNode({ step, ...props }: ChainProps & { step: RoutineStep }) {
  const words = useStepWords();
  const bot =
    step.kind === "bot" || step.kind === "tool"
      ? props.bots.find(({ id }) => id === step.botId)
      : undefined;
  const { text, empty } = words.text(step);
  const state = props.states?.[step.id];
  return (
    <Node
      id={step.id}
      selected={props.selected === step.id}
      onSelect={props.onSelect}
      mark={<StepMark step={step} bot={bot} />}
      title={words.kindName(step, bot)}
      text={text}
      empty={empty}
      issue={props.states ? undefined : props.issues.get(step.id)}
      state={state}
    />
  );
}

function Node({
  id,
  selected,
  onSelect,
  mark,
  title,
  text,
  empty = false,
  issue,
  state,
}: {
  id: string;
  selected: boolean;
  onSelect: (id: string) => void;
  mark: ReactNode;
  title: string;
  text: string;
  empty?: boolean;
  issue?: string;
  state?: RoutineStepState;
}) {
  const words = useStepWords();
  const shown = words.state(state);
  const waiting = state?.status === "waiting";
  return (
    <button
      type="button"
      data-step={id}
      aria-pressed={selected}
      onClick={() => onSelect(id)}
      className={cn(
        "flex w-80 flex-col gap-1.5 rounded-2xl border-[1.5px] bg-card px-3.5 py-3 text-start outline-none transition-colors hover:border-foreground/40 focus-visible:ring-2 focus-visible:ring-ring",
        selected ? "border-foreground" : "border-border",
        waiting && "border-foreground bg-foreground text-background hover:border-foreground",
        state?.status === "failed" && "border-destructive",
        state?.status === "skipped" && "opacity-55",
      )}
    >
      <span className="flex items-center gap-2">
        {mark}
        <span
          className={cn(
            "truncate text-body-sm",
            waiting ? "text-background/75" : "text-muted-foreground",
          )}
        >
          {title}
        </span>
      </span>
      <span className={cn("line-clamp-2 text-body", empty && "text-muted-foreground")}>{text}</span>
      {shown ? (
        <span
          className={cn(
            "truncate text-body-sm",
            waiting ? "text-background/75" : "text-muted-foreground",
          )}
        >
          {shown.tone === "ok" ? "✓ " : ""}
          {shown.text}
        </span>
      ) : issue && !empty ? (
        <span className="text-body-sm text-muted-foreground">{issue}</span>
      ) : null}
    </button>
  );
}

function AddSlot({ slot, onAdd, armed }: Pick<ChainProps, "onAdd" | "armed"> & { slot: Slot }) {
  const { t } = useLingui();
  const line = <span aria-hidden="true" className="h-3 w-0.5 bg-border" />;
  if (!onAdd)
    return (
      <span aria-hidden="true" className="flex h-8 flex-col items-center">
        <span className="h-full w-0.5 bg-border" />
      </span>
    );
  if (armed)
    return (
      <span className="flex flex-col items-center">
        {line}
        <Button size="xs" onClick={() => onAdd(slot, armed)}>
          <Plus />
          <Trans>Put here</Trans>
        </Button>
        {line}
      </span>
    );
  const kinds: [StepKind, string][] = [
    ["bot", t`Bot step`],
    ["tool", t`Tool`],
    ["condition", t`Condition`],
    ["ask", t`Ask me`],
    ["send", t`Send`],
  ];
  return (
    <span className="flex flex-col items-center">
      {line}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="secondary"
              size="icon-xs"
              className="rounded-full"
              aria-label={t`Add a step here`}
            >
              <Plus />
            </Button>
          }
        />
        <DropdownMenuContent align="center" className="w-44">
          {kinds.map(([kind, label]) => (
            <DropdownMenuItem key={kind} onClick={() => onAdd(slot, kind)}>
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {line}
    </span>
  );
}
