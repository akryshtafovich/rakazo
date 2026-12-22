import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { isEmptyBotMemory } from "@rakazo/contracts/bot-memory";
import { ThingRow } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { Suspense } from "react";
import { ErrorBoundary, SectionLoadFailed } from "../../../../components/ErrorBoundary";
import { lazyComponent } from "../../../../lib/platform/preload-recovery";
import { useSpaceQueries } from "../../../../lib/query/query";
import { MemorySuggestionsSection } from "../memory-suggestions-section";
import type { ThingState } from "./bot-things";
import { factLine } from "./facts";
import { MemoryPicture } from "./thing-pictures";

const KnowledgeSection = lazyComponent(() =>
  import("../../../space/KnowledgeSection").then((module) => module.KnowledgeSection),
);

/** What the bot remembers, and what it suggests to remember. */
export function MemoryThing({
  row,
  botId,
  privateChats,
  canEdit,
}: {
  row: ThingState;
  botId: string;
  privateChats: boolean;
  canEdit: boolean;
}) {
  const { t } = useLingui();
  const { memory } = useSpaceQueries();
  const docs = useQuery({
    ...memory.list.queryOptions({ input: { botId, scope: "bot" } }),
    refetchOnMount: "always",
  }).data;
  const suggested =
    useQuery({
      ...memory.suggestions.queryOptions({ input: { botId } }),
      refetchOnMount: "always",
    }).data?.suggestions.length ?? 0;
  const notes = docs?.filter((doc) => !isEmptyBotMemory(doc)).length ?? 0;
  return (
    <ThingRow
      {...row}
      picture={<MemoryPicture notes={notes} />}
      name={t`Memory`}
      summary={
        docs
          ? factLine([
              notes ? t`${plural(notes, { one: "# note", other: "# notes" })}` : t`Empty`,
              suggested > 0 &&
                t`${plural(suggested, { one: "# suggestion", other: "# suggestions" })} to review`,
            ])
          : null
      }
    >
      <div className="space-y-4">
        <MemorySuggestionsSection botId={botId} />
        <ErrorBoundary fallback={<SectionLoadFailed />}>
          <Suspense fallback={null}>
            <KnowledgeSection
              botId={botId}
              privateChats={privateChats}
              canEditBotMemory={canEdit}
              titled
            />
          </Suspense>
        </ErrorBoundary>
      </div>
    </ThingRow>
  );
}
