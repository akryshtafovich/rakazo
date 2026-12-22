import { plural } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ConversationMode } from "@rakazo/contracts";
import { ThingRow } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Suspense } from "react";
import { Link } from "react-router-dom";
import { ErrorBoundary, SectionLoadFailed } from "../../../../components/ErrorBoundary";
import { PagesList } from "../../../../components/pages/PagesList";
import { lazyComponent } from "../../../../lib/platform/preload-recovery";
import { useSpaceQueries } from "../../../../lib/query/query";
import { BotFiles } from "../bot-files";
import { SwitchRow } from "../bot-settings-sections";
import type { ThingState } from "./bot-things";
import { factLine } from "./facts";
import { WorkPicture } from "./thing-pictures";

const ScratchpadSection = lazyComponent(() =>
  import("../../../space/ScratchpadSection").then((module) => module.ScratchpadSection),
);

/** What the bot has to do and what it has made: open work, routines, check-ins, files and pages. */
export function WorkThing({
  id,
  row,
  botId,
  conversationMode,
  routineCount,
  dailyCheckIns,
  onDailyCheckInsChange,
  canEdit,
  onOpenFiles,
  onOpenPages,
}: {
  id: string;
  row: ThingState;
  botId: string;
  conversationMode: ConversationMode;
  /** Undefined where routines cannot be reached. */
  routineCount: number | undefined;
  dailyCheckIns: boolean;
  onDailyCheckInsChange: (on: boolean) => void;
  canEdit: boolean;
  onOpenFiles?: (path: string) => void;
  onOpenPages: () => void;
}) {
  const { t } = useLingui();
  const queries = useSpaceQueries();
  // The bot edits its open work as it runs, so every open refreshes behind the cached list.
  const items = useQuery({
    ...queries.scratchpad.list.queryOptions({ input: { botId } }),
    refetchOnMount: "always",
  }).data;
  const open = (items ?? []).filter((item) => item.status !== "parked").length;
  const routines = routineCount ?? 0;
  return (
    <ThingRow
      {...row}
      picture={<WorkPicture count={open + routines} />}
      name={t`Work`}
      summary={
        factLine([
          open > 0 && t`${plural(open, { one: "# open item", other: "# open items" })}`,
          routines > 0 && t`${plural(routines, { one: "# routine", other: "# routines" })}`,
          dailyCheckIns && t`checks in daily`,
        ]) || t`Nothing yet`
      }
    >
      <div className="space-y-4">
        <ErrorBoundary fallback={<SectionLoadFailed />}>
          <Suspense fallback={null}>
            <ScratchpadSection botId={botId} conversationMode={conversationMode} />
          </Suspense>
        </ErrorBoundary>
        <div>
          {routineCount === undefined ? null : (
            <Link
              to={`/app/routines?bot=${botId}`}
              data-testid="bot-routines-link"
              className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-1 text-body outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {routines > 0 ? (
                <Plural value={routines} one="# routine" other="# routines" />
              ) : (
                <Trans>Make a routine</Trans>
              )}
              <ChevronRight
                aria-hidden="true"
                className="size-4 text-muted-foreground rtl:rotate-180"
              />
            </Link>
          )}
          <SwitchRow
            id={`${id}-daily-check-ins`}
            label={<Trans>Daily check-in</Trans>}
            checked={dailyCheckIns}
            disabled={!canEdit}
            onChange={onDailyCheckInsChange}
          />
        </div>
        {onOpenFiles ? <BotFiles botId={botId} onOpen={onOpenFiles} /> : null}
        <PagesList botId={botId} preview={{ onOpenAll: onOpenPages }} />
      </div>
    </ThingRow>
  );
}
