import { Trans, useLingui } from "@lingui/react/macro";
import type { BotChange } from "@rakazo/contracts";
import { formatTimeSeparator } from "@rakazo/core";
import { Button } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useSpaceQueries } from "../../../lib/query/query";

const SNIPPET = 60;

function snippet(text: string): string {
  const line = text.trim().replace(/\s+/g, " ");
  return line.length > SNIPPET ? `${line.slice(0, SNIPPET - 1)}…` : line;
}

/** One instructions change in a few words: what was added or removed, or that it was edited. */
export function instructionChangeKind(
  before: string,
  after: string,
): { kind: "added" | "removed"; text: string } | { kind: "edited" } {
  if (after.startsWith(before) && after.length > before.length)
    return { kind: "added", text: snippet(after.slice(before.length)) };
  if (before.startsWith(after) && before.length > after.length)
    return { kind: "removed", text: snippet(before.slice(after.length)) };
  return { kind: "edited" };
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** The instructions' changes, newest first, each with where it came from and a way back. */
export function InstructionChanges({
  botId,
  canRestore,
  onRestore,
}: {
  botId: string;
  canRestore: boolean;
  onRestore: (versionId: string) => void;
}) {
  const { t, i18n } = useLingui();
  const queries = useSpaceQueries();
  const changes = useQuery(queries.bots.changes.queryOptions({ input: { botId, limit: 20 } })).data;
  const entries = (changes ?? []).flatMap((entry: BotChange) => {
    const field = entry.changes.find((change) => change.field === "instructions");
    return field
      ? [{ entry, what: instructionChangeKind(text(field.before), text(field.after)) }]
      : [];
  });
  if (!entries.length) return null;
  return (
    <section aria-labelledby={`changes-${botId}`} className="pt-4">
      <h3 id={`changes-${botId}`} className="px-1 pb-1 text-body-sm text-muted-foreground">
        <Trans>Changes</Trans>
      </h3>
      <ul className="divide-y divide-border" data-testid="instruction-changes">
        {entries.map(({ entry, what }) => {
          const when = formatTimeSeparator(entry.createdAt, i18n.locale || "en", {
            today: t`today`,
            yesterday: t`yesterday`,
          });
          const fromChat = entry.source === "chat";
          return (
            <li key={entry.id} className="flex min-h-12 items-center gap-3 px-1 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-body">
                  {what.kind === "added"
                    ? t`Added “${what.text}”`
                    : what.kind === "removed"
                      ? t`Removed “${what.text}”`
                      : t`Edited the instructions`}
                </p>
                <p className="truncate text-label text-muted-foreground">
                  {fromChat ? t`In chat, ${when}` : t`In settings, ${when}`}
                  {fromChat && entry.messageId ? (
                    <>
                      {" · "}
                      <Link
                        to={`/app/${botId}?m=${entry.messageId}`}
                        className="rounded-sm text-foreground underline-offset-3 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <Trans>See message</Trans>
                      </Link>
                    </>
                  ) : null}
                </p>
              </div>
              {entry.versionId ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0"
                  disabled={!canRestore}
                  onClick={() => onRestore(entry.versionId!)}
                >
                  <Trans>Restore</Trans>
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
