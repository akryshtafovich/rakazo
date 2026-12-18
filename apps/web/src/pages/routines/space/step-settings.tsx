import { Trans, useLingui } from "@lingui/react/macro";
import type { Routine, RoutineStep, RoutineStepState } from "@rakazo/contracts";
import { cronFromPreset, defaultCronPreset, presetFromCron } from "@rakazo/core";
import { Button, Label, OptionSelect, SectionHeading, Switch, Textarea } from "@rakazo/ui-web";
import { Plus, Trash2 } from "lucide-react";
import { useId } from "react";
import { Link } from "react-router-dom";
import { RoutineSchedule } from "../RoutineSchedule";
import type { SpaceBot } from "./step-look";
import { useStepWords } from "./step-look";
import { ToolSettings } from "./tool-settings";

function Field({ label, children }: { label: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-body-sm text-muted-foreground">
        {label}
      </Label>
      {children(id)}
    </div>
  );
}

/** One step's settings, beside the chain. */
export function StepSettings({
  step,
  bots,
  startsFromEmail,
  issue,
  readOnly,
  state,
  onChange,
  onRemove,
}: {
  step: RoutineStep;
  /** The step's state in the run on screen. */
  state: RoutineStepState | undefined;
  bots: readonly SpaceBot[];
  startsFromEmail: boolean;
  issue: string | undefined;
  readOnly: boolean;
  onChange: (next: RoutineStep) => void;
  onRemove: () => void;
}) {
  const { t } = useLingui();
  const words = useStepWords();
  return (
    <div className="flex flex-col gap-4">
      <SectionHeading as="h2">
        {words.kindName(
          step,
          step.kind === "bot" ? bots.find(({ id }) => id === step.botId) : undefined,
        )}
      </SectionHeading>
      {step.kind === "bot" ? (
        <>
          <Field label={t`Bot`}>
            {(id) => (
              <OptionSelect
                id={id}
                value={step.botId}
                disabled={readOnly}
                options={bots.map((bot) => ({ value: bot.id, label: bot.name }))}
                onValueChange={(botId) => onChange({ ...step, botId })}
              />
            )}
          </Field>
          <Field label={t`What it does`}>
            {(id) => (
              <Textarea
                id={id}
                rows={6}
                value={step.instruction}
                readOnly={readOnly}
                placeholder={t`Read the email and write a short reply`}
                onChange={(event) => onChange({ ...step, instruction: event.target.value })}
              />
            )}
          </Field>
        </>
      ) : step.kind === "tool" ? (
        <ToolSettings step={step} bots={bots} readOnly={readOnly} onChange={onChange} />
      ) : step.kind === "send" ? (
        <Field label={t`Where the result goes`}>
          {(id) => (
            <OptionSelect<typeof step.to>
              id={id}
              value={step.to}
              disabled={readOnly}
              options={(["chat", "notify", "email_owner", "email_sender"] as const)
                .filter((to) => to !== "email_sender" || startsFromEmail || step.to === to)
                .map((to) => ({ value: to, label: words.sendTarget(to) }))}
              onValueChange={(to) => onChange({ ...step, to })}
            />
          )}
        </Field>
      ) : (
        <Field label={step.kind === "ask" ? t`What to ask you` : t`What it checks`}>
          {(id) => (
            <Textarea
              id={id}
              rows={3}
              value={step.question}
              readOnly={readOnly}
              placeholder={
                step.kind === "ask" ? t`Does this look right?` : t`Is the email about an order?`
              }
              onChange={(event) => onChange({ ...step, question: event.target.value })}
            />
          )}
        </Field>
      )}
      {step.kind === "condition" ? (
        <div className="flex flex-col gap-3">
          {(["yesEnds", "noEnds"] as const).map((key) => (
            <EndSwitch
              key={key}
              label={key === "yesEnds" ? t`Stop after Yes` : t`Stop after No`}
              checked={step[key]}
              disabled={readOnly}
              onChange={(checked) => onChange({ ...step, [key]: checked })}
            />
          ))}
        </div>
      ) : null}
      {state?.result || state?.reason ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-body-sm text-muted-foreground">
            {state.status === "failed" ? <Trans>Why it failed</Trans> : <Trans>Result</Trans>}
          </span>
          <p className="whitespace-pre-wrap rounded-xl bg-muted px-3 py-2.5 text-body">
            {[state.result, state.reason].filter(Boolean).join("\n\n")}
          </p>
        </div>
      ) : null}
      {issue && !state ? <p className="text-body-sm text-muted-foreground">{issue}</p> : null}
      {readOnly ? null : (
        <div>
          <Button variant="destructive-secondary" size="sm" onClick={onRemove}>
            <Trash2 />
            <Trans>Remove step</Trans>
          </Button>
        </div>
      )}
    </div>
  );
}

/** How the routine starts: its schedules here, the other starts in its bot's chat. */
export function StartSettings({
  routine,
  startText,
  readOnly,
  onCrons,
}: {
  routine: Routine;
  startText: string;
  readOnly: boolean;
  onCrons: (crons: string[]) => void;
}) {
  const { t } = useLingui();
  const otherStarts =
    routine.webhookEnabled ||
    routine.githubEnabled ||
    Boolean(routine.messageProvider) ||
    Boolean(routine.emailSenders) ||
    Boolean(routine.watch);
  // A routine always keeps one way to start.
  const lastStart = routine.crons.length === 1 && !otherStarts;
  return (
    <div className="flex flex-col gap-4">
      <SectionHeading as="h2">
        <Trans>Starts</Trans>
      </SectionHeading>
      <p className="text-body text-muted-foreground">{startText}</p>
      {readOnly || routine.watch ? null : (
        <div className="flex flex-col gap-3">
          {routine.crons.map((cron, index) => (
            <RoutineSchedule
              key={index}
              value={presetFromCron(cron)}
              onChange={(next) =>
                onCrons(routine.crons.map((old, at) => (at === index ? cronFromPreset(next) : old)))
              }
              onRemove={() =>
                lastStart ? undefined : onCrons(routine.crons.filter((_, at) => at !== index))
              }
            />
          ))}
          <div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onCrons([...routine.crons, cronFromPreset(defaultCronPreset())])}
            >
              <Plus />
              <Trans>Add a schedule</Trans>
            </Button>
          </div>
        </div>
      )}
      {readOnly ? null : (
        <Link
          to={`/app/${routine.botId}?routine=${routine.id}`}
          className="text-body text-foreground underline underline-offset-4"
        >
          {t`Start from email, a webhook or a change`}
        </Link>
      )}
    </div>
  );
}

function EndSwitch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id} className="text-body">
        {label}
      </Label>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}
