import { Trans, useLingui } from "@lingui/react/macro";
import type { RoutineChainRun } from "@rakazo/contracts";
import { Button, cn, SectionHeading, Spinner } from "@rakazo/ui-web";
import { X } from "lucide-react";
import { formatRelativeTime } from "../../../../lib/locale/relative-time";

/** Past runs, newest first; one opens on the canvas on its own graph. */
export function RunsPanel({
  runs,
  shownRunId,
  onShow,
  onClose,
}: {
  runs: readonly RoutineChainRun[] | undefined;
  shownRunId: string | null;
  onShow: (id: string) => void;
  onClose: () => void;
}) {
  const { t } = useLingui();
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
    <aside
      aria-label={t`Runs`}
      className="flex w-72 shrink-0 flex-col gap-2 overflow-y-auto border-border border-s bg-card p-3"
    >
      <div className="flex items-center justify-between ps-2">
        <SectionHeading as="h2">
          <Trans>Runs</Trans>
        </SectionHeading>
        <Button variant="ghost" size="icon" aria-label={t`Close runs`} onClick={onClose}>
          <X />
        </Button>
      </div>
      {runs === undefined ? (
        <Spinner className="m-2" />
      ) : runs.length === 0 ? (
        <p className="px-2 text-body text-muted-foreground">
          <Trans>No runs yet. Test it to see what each step does.</Trans>
        </p>
      ) : (
        <ul className="flex flex-col">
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
    </aside>
  );
}
