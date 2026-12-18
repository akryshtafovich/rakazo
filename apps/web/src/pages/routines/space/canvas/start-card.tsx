import { Trans, useLingui } from "@lingui/react/macro";
import { cronFromPreset, defaultCronPreset, presetFromCron } from "@rakazo/core";
import { Button } from "@rakazo/ui-web";
import { Popover, PopoverContent, PopoverTrigger } from "@rakazo/ui-web/components/ui/popover";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { RoutineSchedule } from "../../RoutineSchedule";
import { useCanvas } from "./canvas-context";

/** Start's card: how the routine starts. Schedules change here, other starts in the bot's chat. */
export function StartContent() {
  const { t } = useLingui();
  const { routine, startText, readOnly, onCrons, run } = useCanvas();
  const summary = (
    <span className="line-clamp-3 text-start text-body">{startText || t`By hand`}</span>
  );
  if (readOnly || run) return <div className="rounded-xl bg-muted px-3 py-2">{summary}</div>;
  const otherStarts =
    routine.webhookEnabled ||
    routine.githubEnabled ||
    Boolean(routine.messageProvider) ||
    Boolean(routine.emailSenders) ||
    Boolean(routine.watch);
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={t`How it starts`}
            className="nodrag flex w-full rounded-xl bg-muted px-3 py-2 text-start outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {summary}
          </button>
        }
      />
      <PopoverContent align="start" className="w-[26rem] gap-3 p-3">
        <span className="text-body-sm text-muted-foreground">
          <Trans>Runs by hand, and on these schedules</Trans>
        </span>
        {routine.watch ? null : (
          <div className="flex flex-col gap-2">
            {routine.crons.map((cron, index) => (
              <RoutineSchedule
                key={`${index}:${cron}`}
                value={presetFromCron(cron)}
                onChange={(next) =>
                  onCrons(
                    routine.crons.map((old, at) => (at === index ? cronFromPreset(next) : old)),
                  )
                }
                onRemove={() =>
                  routine.crons.length === 1 && !otherStarts
                    ? undefined
                    : onCrons(routine.crons.filter((_, at) => at !== index))
                }
              />
            ))}
            <Button
              variant="secondary"
              size="sm"
              className="self-start"
              onClick={() => onCrons([...routine.crons, cronFromPreset(defaultCronPreset())])}
            >
              <Plus />
              <Trans>Add a schedule</Trans>
            </Button>
          </div>
        )}
        <Link
          to={`/app/${routine.botId}?routine=${routine.id}`}
          className="text-body-sm text-foreground underline underline-offset-4"
        >
          <Trans>Start from email, a webhook or a change</Trans>
        </Link>
      </PopoverContent>
    </Popover>
  );
}
