import type { ArtifactFolder, Bot } from "@rakazo/contracts";
import type { ArtifactDateFilter } from "@rakazo/core";
import {
  firstDayOfWeek,
  localCalendarDay,
  matchesArtifactDateFilter,
  matchesArtifactQuery,
} from "@rakazo/core";
import { useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { takeInitialBootstrap } from "../../../lib/bootstrap";
import { useSpaceQueries } from "../../../lib/query/query";
import type { FileKind } from "./file-kind";
import { fileKind } from "./file-kind";
import { withBotFolders } from "./folders";

const LIST_PAGE_SIZE = 60;
const NO_BOTS: Bot[] = [];

/** Every folder, with what bots made in it since the person's own midnight. */
export function useDriveFolders(today: Date) {
  const queries = useSpaceQueries();
  // The space's bootstrap is where the shell keeps what it last loaded, bots included.
  const bots =
    useQuery({
      queryKey: queries.bootstrap.queryKey({ input: {} }),
      queryFn: () => takeInitialBootstrap(),
      select: (bootstrap) => bootstrap.bots,
    }).data ?? NO_BOTS;
  const since = useMemo(() => {
    const midnight = new Date(today);
    midnight.setHours(0, 0, 0, 0);
    return midnight.toISOString();
  }, [today]);
  const query = useQuery(queries.artifacts.folders.queryOptions({ input: { since } }));
  // Every bot has a folder: what it keeps on its computer shows there before it sends anything.
  const folders = useMemo(
    () => (query.data ? withBotFolders(query.data, bots) : null),
    [query.data, bots],
  );
  return { bots, folders, query };
}

/** The bots whose computer is known to sleep. A stopped or unread one is not called asleep. */
export function useAsleepBots(bots: readonly Bot[]): ReadonlySet<string> {
  const queries = useSpaceQueries();
  const asleep = useQueries({
    queries: bots.map((bot) =>
      queries.computer.status.queryOptions({
        input: { botId: bot.id },
        // Every face on the screen reads this, so a recent answer is enough.
        refetchOnMount: true,
      }),
    ),
    combine: (results) =>
      results.flatMap(({ data }) => (data?.state === "suspended" ? [data.botId] : [])).join(" "),
  });
  return useMemo(() => new Set(asleep.split(" ")), [asleep]);
}

export type FileFilters = {
  query: string;
  date: ArtifactDateFilter;
  maker: "all" | "bots";
  kind: FileKind | "all";
};

/** One list of sent files, read page by page and narrowed on this device. */
export function useSentFiles({
  folder,
  filters,
  today,
  locale,
  enabled = true,
}: {
  /** Null reads every folder. */
  folder: ArtifactFolder | null;
  filters: FileFilters;
  today: Date;
  locale: string;
  enabled?: boolean;
}) {
  const queries = useSpaceQueries();
  const options = queries.artifacts.listSpace.infiniteOptions({
    input: (cursor: string | undefined) => ({
      folder: folder ?? undefined,
      madeByBots: filters.maker === "bots",
      ...(cursor ? { cursor } : {}),
      limit: LIST_PAGE_SIZE,
    }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const listing = useInfiniteQuery({ ...options, enabled });
  const loaded = useMemo(
    () => listing.data?.pages.flatMap((page) => page.items) ?? null,
    [listing.data],
  );
  const { query, date, kind } = filters;
  const files = useMemo(() => {
    if (!loaded) return null;
    const current = localCalendarDay(today);
    const weekStartsOn = date === "week" ? firstDayOfWeek(locale) : 0;
    return loaded.filter(
      (file) =>
        (kind === "all" || fileKind(file.name, file.mimeType) === kind) &&
        matchesArtifactDateFilter(
          localCalendarDay(new Date(file.createdAt)),
          current,
          date,
          weekStartsOn,
        ) &&
        matchesArtifactQuery(file, query),
    );
  }, [loaded, today, date, locale, kind, query]);
  const nextCursor = listing.data?.pages.at(-1)?.nextCursor ?? null;
  const loadingMore = listing.isFetchingNextPage;
  const narrowed = query.trim().length > 0 || date !== "all" || kind !== "all";

  function loadMore() {
    // A failed page keeps what is shown so Load more can be retried.
    if (nextCursor && !listing.isFetchingNextPage) void listing.fetchNextPage();
  }

  const fetchedCursor = useRef<string | null>(null);
  useEffect(() => {
    fetchedCursor.current = null;
  }, [query, date, kind, filters.maker]);
  // Filters only see loaded pages, so keep paging until something matches.
  useEffect(() => {
    if (!enabled || !narrowed || !nextCursor || loadingMore || !files || files.length > 0) return;
    if (fetchedCursor.current === nextCursor) return;
    fetchedCursor.current = nextCursor;
    loadMore();
  }, [enabled, narrowed, nextCursor, loadingMore, files]);

  return {
    files,
    narrowed,
    error: listing.error,
    hasMore: nextCursor !== null,
    loadingMore,
    loadMore,
    queryKey: options.queryKey,
  };
}

export type SentFiles = ReturnType<typeof useSentFiles>;
