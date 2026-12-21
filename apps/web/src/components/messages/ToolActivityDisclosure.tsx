import { Plural, Trans } from "@lingui/react/macro";
import { useNow } from "@rakazo/chat-ui/hooks";
import { ChatMarkdown } from "@rakazo/chat-ui/web";
import type { ThreadMessage } from "@rakazo/contracts";
import { formatCompactDuration, toolStepWords, toolWorkDoing, toolWorkSummary } from "@rakazo/core";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@rakazo/ui-web/components/ui/collapsible";
import { ChevronRight } from "lucide-react";
import { Fragment } from "react";
import { toolStepCount } from "../../lib/chat/tool-activity-view";
import { CodeModeDetails } from "./CodeModeActivity";

type StepsBlock = Extract<ThreadMessage["blocks"][number], { kind: "steps" }>;
type ToolStep = StepsBlock["steps"][number];

/** While a run is live, only the most recent steps are listed so a long run does not push the chat down. */
export const LIVE_TOOL_STEP_WINDOW = 6;

/** A live timer in whole seconds, "0:42" or "12:05". */
function elapsedClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

const failedStep = (step: ToolStep) => Boolean(step.outcomes?.failed);

export function ToolSteps({
  steps,
  currentIndex,
  limit,
  message,
}: {
  message?: Pick<ThreadMessage, "id" | "threadId">;
  steps: readonly ToolStep[];
  currentIndex?: number;
  /** Show only the last `limit` steps, with a count of the earlier ones above them. */
  limit?: number;
}) {
  const hidden = limit !== undefined && steps.length > limit ? steps.length - limit : 0;
  const shown = hidden > 0 ? steps.slice(hidden) : steps;
  return (
    <div className="space-y-0.5" data-testid="tool-rows">
      {hidden > 0 ? (
        <div className="text-label leading-5 text-muted-foreground" data-testid="tool-rows-hidden">
          <Plural value={hidden} one="+# earlier step" other="+# earlier steps" />
        </div>
      ) : null}
      {message && steps.some((step) => step.viaCodeMode) ? (
        <CodeModeDetails key={message.id} message={message} />
      ) : null}
      {shown.map((step, offset) => {
        const index = hidden + offset;
        const isCurrent = index === currentIndex;
        const failed = failedStep(step);
        return (
          <Fragment key={index}>
            {step.note ? (
              <div className="py-1 text-body-sm text-foreground/75" data-testid="tool-step-note">
                <ChatMarkdown>{step.note}</ChatMarkdown>
              </div>
            ) : null}
            <div
              className={`min-w-0 truncate text-body-sm leading-5 ${
                failed || isCurrent ? "text-foreground" : "text-muted-foreground"
              }`}
              title={step.label}
              data-failed={failed || undefined}
            >
              {toolStepWords(step)}
              {failed ? (
                <span className="ms-1 text-muted-foreground">
                  {" "}
                  <Trans>failed</Trans>
                </span>
              ) : null}
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

/**
 * A run's work as one quiet line. While it runs it says what the bot is doing now and for how
 * long; once done it says what it did, with counts. The steps fold under it and open on click,
 * and a run with a failed step opens itself.
 */
export function ToolActivityDisclosure({
  live,
  block,
  startedAt,
  message,
}: {
  message?: Pick<ThreadMessage, "id" | "threadId">;
  live: boolean;
  block: Pick<StepsBlock, "steps" | "durationMs" | "summary">;
  /** When the live run started, for its timer. */
  startedAt?: string;
}) {
  const { steps } = block;
  const failed = steps.some(failedStep);
  const now = useNow(live ? 1000 : null);
  const startedMs = startedAt ? Date.parse(startedAt) : Number.NaN;
  const elapsedMs = Number.isFinite(startedMs) ? Math.max(0, now - startedMs) : 0;
  const duration = formatCompactDuration(block.durationMs);
  const stepCount = toolStepCount(steps);
  const doneLine = block.summary ?? toolWorkSummary(steps);
  return (
    <Collapsible
      key={live ? "working" : "done"}
      defaultOpen={!live && failed}
      data-testid="tool-activity"
      data-live={live || undefined}
      className="group"
    >
      <CollapsibleTrigger
        className={`flex min-h-6 w-fit cursor-pointer list-none items-center gap-1 rounded-md py-0.5 pe-1.5 text-body-sm outline-none hover:text-foreground/75 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
          live ? "text-foreground/75" : "text-muted-foreground"
        }`}
      >
        <ChevronRight
          aria-hidden
          size={14}
          strokeWidth={1.8}
          className="transition-transform duration-150 group-data-panel-open:rotate-90 motion-reduce:transition-none rtl:rotate-180"
        />
        {live ? (
          <span data-testid="tool-activity-line-text">
            {toolWorkDoing(steps)}
            <span className="ms-2 tabular-nums">{elapsedClock(elapsedMs)}</span>
          </span>
        ) : (
          <span data-testid="tool-activity-line-text">
            {doneLine ?? <Plural value={stepCount} one="Did # step" other="Did # steps" />}
          </span>
        )}
      </CollapsibleTrigger>
      <CollapsibleContent hiddenUntilFound>
        <div className="ms-[7px] mt-0.5 border-s border-border ps-3">
          <ToolSteps
            message={live ? undefined : message}
            steps={steps}
            currentIndex={live ? steps.length - 1 : undefined}
            limit={live ? LIVE_TOOL_STEP_WINDOW : undefined}
          />
          {!live && duration ? (
            <div className="text-label leading-5 text-muted-foreground" data-testid="tool-duration">
              <Trans>Took {duration}</Trans>
            </div>
          ) : null}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** A tools-only message: a plain muted line between messages, not a chat bubble. */
export function StandaloneToolActivity({
  live,
  block,
  startedAt,
  message,
}: {
  live: boolean;
  block: StepsBlock;
  startedAt?: string;
  message?: Pick<ThreadMessage, "id" | "threadId">;
}) {
  return (
    <div className="flex justify-start" data-testid="tool-activity-line">
      <div className="max-w-full min-w-0 ps-1">
        <ToolActivityDisclosure live={live} block={block} startedAt={startedAt} message={message} />
      </div>
    </div>
  );
}

/** A bot message whose only visible blocks are work lines: slim lines, no bubble. */
export function ToolOnlyNarration({
  blocks,
  live,
  startedAt,
  message,
}: {
  message?: Pick<ThreadMessage, "id" | "threadId">;
  blocks: readonly ThreadMessage["blocks"][number][];
  live: boolean;
  startedAt?: string;
}) {
  return (
    <div className="space-y-1">
      {blocks.map((block, i) =>
        block.kind === "steps" ? (
          <StandaloneToolActivity
            key={i}
            live={live}
            block={block}
            startedAt={startedAt}
            message={message}
          />
        ) : null,
      )}
    </div>
  );
}
