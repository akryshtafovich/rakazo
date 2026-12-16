import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, FileText } from "lucide-react";
import { useSpaceQueries } from "../../../lib/query/query";
import { drivePath, folderParam } from "../../space/drive/folders";
import { PanelSection } from "./bot-settings-sections";

const ROW =
  "flex min-h-12 w-full items-center gap-3 px-4 py-2 text-start text-body hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

/** The newest file the bot made, and the way to the rest; nothing until it has made one. */
export function BotFiles({ botId, onOpen }: { botId: string; onOpen: (path: string) => void }) {
  const { i18n } = useLingui();
  const queries = useSpaceQueries();
  const newest = useQuery({
    ...queries.artifacts.listSpace.queryOptions({ input: { botId, madeByBots: true, limit: 1 } }),
    refetchOnMount: "always",
  }).data?.items[0];
  if (!newest) return null;
  const madeAt = new Date(newest.createdAt);
  const today = madeAt.toDateString() === new Date().toDateString();
  const folder = folderParam({ botId, groupId: null });
  return (
    <PanelSection label={<Trans>Files</Trans>}>
      <div className="divide-y divide-border overflow-hidden rounded-xl bg-muted/50">
        <button
          type="button"
          data-testid="bot-newest-file"
          className={ROW}
          onClick={() => onOpen(drivePath(folder, newest.id))}
        >
          <FileText aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1">
            <span className="block truncate">{newest.name}</span>
            <span className="block text-label text-muted-foreground">
              {i18n.date(madeAt, today ? { timeStyle: "short" } : { dateStyle: "medium" })}
            </span>
          </span>
        </button>
        <button type="button" className={ROW} onClick={() => onOpen(drivePath(folder))}>
          <span className="flex-1">
            <Trans>All files</Trans>
          </span>
          <ChevronRight aria-hidden className="size-4 text-muted-foreground rtl:rotate-180" />
        </button>
      </div>
    </PanelSection>
  );
}
