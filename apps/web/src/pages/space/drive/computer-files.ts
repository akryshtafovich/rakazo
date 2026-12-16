import { inferAttachmentMimeType } from "@rakazo/core";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { decodeArtifactBase64 } from "../../../lib/pages/artifact-open";
import { useSpaceQueries } from "../../../lib/query/query";
import { nameOf } from "./folders";

type ListedEntry = { path: string; kind: "file" | "dir"; size: number };
export type ComputerFile = ListedEntry & { name: string };

const PLAIN_TEXT = "text/plain";
const UNKNOWN_TYPE = "application/octet-stream";

/** Scripts and configs have no listed type; anything that reads as text is shown as text. */
export function mimeTypeOf(name: string, bytes: Uint8Array): string {
  const known = inferAttachmentMimeType(name);
  if (known) return known;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return text.includes("\0") ? UNKNOWN_TYPE : PLAIN_TEXT;
  } catch {
    return UNKNOWN_TYPE;
  }
}

/** Named entries, folders first; hidden ones stay hidden. */
function shownEntries(entries: readonly ListedEntry[]): ComputerFile[] {
  return entries
    .map((entry) => ({ ...entry, name: nameOf(entry.path) }))
    .filter((entry) => !entry.name.startsWith("."))
    .sort((a, b) =>
      a.kind === b.kind
        ? a.name.localeCompare(b.name, undefined, { numeric: true })
        : a.kind === "dir"
          ? -1
          : 1,
    );
}

/** What a bot keeps in one folder of its computer. A sleeping computer answers from its saved copy. */
export function useComputerFiles(botId: string | null, path: string) {
  const queries = useSpaceQueries();
  const query = useQuery(
    queries.computer.files.queryOptions({
      // An empty path is the bot's own folder; "/" is the whole computer, which bots may share.
      input: botId ? { botId, path } : skipToken,
    }),
  );
  const files = useMemo(() => shownEntries(query.data ?? []), [query.data]);
  return { files, loading: query.isLoading, error: query.error };
}

export function useComputerFile(botId: string, path: string | null) {
  const queries = useSpaceQueries();
  const query = useQuery(
    queries.computer.downloadFile.queryOptions({ input: path ? { botId, path } : skipToken }),
  );
  const bytes = useMemo(
    () => (query.data ? decodeArtifactBase64(query.data.contentBase64) : null),
    [query.data],
  );
  return { bytes, error: query.error };
}

/** The entries of every computer folder opened so far, for a search that wakes nothing. */
export function useKnownComputerFiles() {
  const queries = useSpaceQueries();
  const queryClient = useQueryClient();
  return (): (ComputerFile & { botId: string })[] =>
    queryClient
      .getQueriesData<ListedEntry[]>({ queryKey: queries.computer.files.key() })
      .flatMap(([key, entries]) => {
        const botId = (key.at(-1) as { input?: { botId?: string } } | undefined)?.input?.botId;
        return botId && entries ? shownEntries(entries).map((entry) => ({ ...entry, botId })) : [];
      });
}
