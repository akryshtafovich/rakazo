import { plural, t } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { ChatMarkdown } from "@rakazo/chat-ui/web";
import type { Artifact, ArtifactFolderSummary, Bot } from "@rakazo/contracts";
import { artifactPreviewKind } from "@rakazo/contracts";
import type { ArtifactDateFilter } from "@rakazo/core";
import {
  artifactTypeLabel,
  firstDayOfWeek,
  formatFileSize,
  localCalendarDay,
  matchesArtifactDateFilter,
  matchesArtifactQuery,
} from "@rakazo/core";
import { writeSaved } from "@rakazo/core/query";
import {
  BotAvatar,
  Button,
  buttonVariants,
  CopyTextFallback,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  ListSearchInput,
  OptionSelect,
  SectionHeading,
  Spinner,
  ToggleGroup,
  ToggleGroupItem,
} from "@rakazo/ui-web";
import { skipToken, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  FileText,
  ImageIcon,
  LayoutGrid,
  List,
  Lock,
  Maximize2,
  Minimize2,
  SearchX,
  Trash2,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { IconTooltip } from "../../components/IconTooltip";
import { VideoPreview } from "../../components/messages/ArtifactFileCard";
import { PdfViewer } from "../../components/messages/PdfViewer";
import { SandboxedHtmlViewer } from "../../components/messages/SandboxedHtmlViewer";
import { TextArtifactPreview } from "../../components/messages/TextArtifactPreview";
import { Notice } from "../../components/Notice";
import { WindowChrome } from "../../components/WindowChrome";
import { takeInitialBootstrap } from "../../lib/bootstrap";
import { useCopyText } from "../../lib/copy-text";
import { formatRelativeTime } from "../../lib/locale/relative-time";
import { decodeArtifactBase64, downloadArtifactBytes } from "../../lib/pages/artifact-open";
import { selectFilePreviewContents } from "../../lib/pages/file-preview-selection";
import { useMedia } from "../../lib/pages/pages";
import { useObjectUrl } from "../../lib/pages/use-object-url";
import { desktopBridge } from "../../lib/platform/desktop";
import { createStoredPreference } from "../../lib/preferences/stored-preference";
import { useSave, useSpaceQueries } from "../../lib/query/query";
import { errorText } from "../../lib/query/user-error";
import { useEventListener } from "../../lib/use-event-listener";
import { useAppRail } from "../shell/app-rail";
import { useRedrawAtMidnight } from "../shell/chat/use-redraw-at-midnight";
import {
  hasOpenDismissOverlay,
  isComposingKey,
  shouldIgnoreDismissEscape,
} from "../shell/shell-shortcuts";
import type { DriveItem, DriveView } from "./drive/drive-items";
import { DriveItems } from "./drive/drive-items";
import { FolderIcon } from "./drive/folder-icon";
import { drivePath, folderParam, parseFolderParam } from "./drive/folders";

const viewModePreference = createStoredPreference<DriveView>({
  key: "rakazo:artifacts-view-mode",
  parse: (raw) => (raw === "list" ? "list" : "grid"),
  serialize: (mode) => mode,
});
const LIST_PAGE_SIZE = 60;

type ArtifactSummary = Artifact & { versionCount: number };

const NO_BOTS: Bot[] = [];

export function ArtifactsPage() {
  const { artifactId } = useParams<{ artifactId?: string }>();
  const navigate = useNavigate();
  const today = useRedrawAtMidnight();
  const { t } = useLingui();
  const [params] = useSearchParams();
  const folderKey = params.get("folder");
  const folder = useMemo(() => parseFolderParam(folderKey), [folderKey]);
  // From md up the rail holds the window controls and the way back to chats.
  const rail = useAppRail();
  const showsDetails = useMedia("(min-width: 64rem)");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Where Forward returns to after Back left a folder.
  const [leftFolder, setLeftFolder] = useState<string | null>(null);
  const viewMode = viewModePreference.use();
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState<ArtifactDateFilter>("all");
  const [madeByBots, setMadeByBots] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ArtifactSummary | null>(null);

  const queries = useSpaceQueries();
  const queryClient = useQueryClient();
  // The space's bootstrap is where the shell keeps what it last loaded, bots included.
  const bots =
    useQuery({
      queryKey: queries.bootstrap.queryKey({ input: {} }),
      queryFn: () => takeInitialBootstrap(),
      select: (bootstrap) => bootstrap.bots,
    }).data ?? NO_BOTS;
  const foldersQuery = useQuery(queries.artifacts.folders.queryOptions());
  const folders = foldersQuery.data ?? null;
  const currentFolder = folders?.find((entry) => folderParam(entry) === folderKey);
  const searching = searchQuery.trim().length > 0;
  const atRoot = !folder && !searching && !artifactId;
  const listingOptions = queries.artifacts.listSpace.infiniteOptions({
    input: (cursor: string | undefined) => ({
      // A search looks in every folder.
      folder: searching ? undefined : (folder ?? undefined),
      madeByBots,
      ...(cursor ? { cursor } : {}),
      limit: LIST_PAGE_SIZE,
    }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const listing = useInfiniteQuery({ ...listingOptions, enabled: !atRoot });
  const items = useMemo(
    () => listing.data?.pages.flatMap((page) => page.items) ?? null,
    [listing.data],
  );
  const nextCursor = listing.data?.pages.at(-1)?.nextCursor ?? null;
  const loadingMore = listing.isFetchingNextPage;
  const shownQuery = atRoot ? foldersQuery : listing;
  const loadError =
    shownQuery.error && !shownQuery.data
      ? errorText(shownQuery.error, t`Could not load files.`)
      : null;
  // A failed refresh over the cached list is still said; a failed next page keeps Load more.
  const refreshError =
    shownQuery.data && shownQuery.isRefetchError
      ? errorText(shownQuery.error, t`Could not load files.`)
      : null;

  function loadMore() {
    // A failed page keeps what is shown so Load more can be retried.
    if (nextCursor && !listing.isFetchingNextPage) void listing.fetchNextPage();
  }

  useEffect(() => {
    setMaximized(false);
  }, [artifactId]);

  useEffect(() => {
    setSelectedId(null);
  }, [folderKey, searching]);

  function dismissOpenArtifact() {
    if (!artifactId || pendingDelete || hasOpenDismissOverlay(document)) return;
    if (maximized) {
      setMaximized(false);
      return;
    }
    navigate(drivePath(folderKey));
  }

  useEventListener(artifactId ? document : null, "keydown", (event) => {
    if (pendingDelete || shouldIgnoreDismissEscape(event)) return;
    event.preventDefault();
    dismissOpenArtifact();
  });

  const botsById = useMemo(() => new Map(bots.map((bot) => [bot.id, bot])), [bots]);

  const { i18n } = useLingui();
  const locale = i18n.locale;
  const filteredItems = useMemo(() => {
    if (!items) return null;
    const current = localCalendarDay(new Date());
    const weekStartsOn = dateFilter === "week" ? firstDayOfWeek(locale) : 0;
    return items.filter(
      (item) =>
        matchesArtifactDateFilter(
          localCalendarDay(new Date(item.createdAt)),
          current,
          dateFilter,
          weekStartsOn,
        ) && matchesArtifactQuery(item, searchQuery),
    );
    // `today` is listed so the midnight tick invalidates cached date filters.
  }, [items, searchQuery, dateFilter, today, locale]);

  const clientFilterActive = searching || dateFilter !== "all";
  const autoFetchedCursorRef = useRef<string | null>(null);

  useEffect(() => {
    autoFetchedCursorRef.current = null;
  }, [searchQuery, dateFilter, folderKey, madeByBots]);

  // Search and date filters only see loaded pages, so keep paging until something matches.
  useEffect(() => {
    if (atRoot || !clientFilterActive || !nextCursor || loadingMore || items === null) return;
    if (filteredItems && filteredItems.length > 0) return;
    if (autoFetchedCursorRef.current === nextCursor) return;
    autoFetchedCursorRef.current = nextCursor;
    void loadMore();
  }, [atRoot, clientFilterActive, nextCursor, loadingMore, items, filteredItems]);

  const remove = useSave({
    save: async (artifact: ArtifactSummary, rpc) => {
      await rpc.artifacts.remove({ artifactId: artifact.id });
      // Gone from this list at once, even when reading it again fails.
      await writeSaved(queryClient, listingOptions.queryKey, (current) => ({
        pages: (current?.pages ?? []).map((page) => ({
          ...page,
          items: page.items.filter((item) => item.id !== artifact.id),
        })),
        pageParams: current?.pageParams ?? [],
      }));
    },
    // Listings for a search may hold it too.
    stale: [queries.artifacts.folders.key(), queries.artifacts.listSpace.key()],
    onSaved: (_removed, artifact) => {
      if (artifactId === artifact.id) navigate(drivePath(folderKey));
      setSelectedId(null);
      setPendingDelete(null);
    },
  });

  const filtersActive = madeByBots || clientFilterActive;

  function clearFilters() {
    setSearchQuery("");
    setDateFilter("all");
    setMadeByBots(false);
  }

  const emptyState = (
    <EmptyArtifacts
      filtered={!atRoot && filtersActive}
      onClearFilters={clearFilters}
      nextCursor={atRoot ? null : nextCursor}
      loadingMore={loadingMore}
      onLoadMore={loadMore}
    />
  );

  const folderName = (entry: ArtifactFolderSummary) => entry.name ?? t`Other files`;
  const fileCount = (count: number) => plural(count, { one: "# file", other: "# files" });
  const title = searching
    ? t`Search results`
    : currentFolder
      ? folderName(currentFolder)
      : t`Drive`;
  const driveItems: DriveItem[] | null = atRoot
    ? (folders?.map((entry) => ({
        id: folderParam(entry),
        name: folderName(entry),
        detail: fileCount(entry.fileCount),
        to: drivePath(folderParam(entry)),
        icon: (view) => (
          <FolderIcon color={entry.color} className={view === "grid" ? "w-23" : "w-7.5"} />
        ),
      })) ?? null)
    : (filteredItems?.map((item) => ({
        id: item.id,
        name: item.name,
        detail: formatFileSize(item.size, locale),
        to: drivePath(folderKey, item.id),
        icon: (view) =>
          view === "grid" ? (
            <FileSheet mimeType={item.mimeType} />
          ) : (
            <ArtifactMimeIcon mimeType={item.mimeType} />
          ),
      })) ?? null);
  const selectedFile = atRoot ? undefined : filteredItems?.find((item) => item.id === selectedId);
  const detailsFolder = atRoot
    ? folders?.find((entry) => folderParam(entry) === selectedId)
    : searching
      ? undefined
      : currentFolder;
  const backButton = buttonVariants({
    variant: "ghost",
    size: "icon",
    className: "app-no-drag text-muted-foreground",
  });

  return (
    <div className="flex h-full min-w-0 flex-col bg-background text-foreground/90">
      <header className="app-drag flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-3">
        {desktopBridge() ? <WindowChrome besideRail={rail} /> : null}
        <div className="flex min-w-fit flex-1 items-center gap-1">
          <IconTooltip label={t`Back`}>
            <Link
              to={artifactId ? drivePath(folderKey) : folder ? drivePath(null) : "/app"}
              aria-label={t`Back`}
              onClick={() => {
                if (artifactId || !folder) return;
                setLeftFolder(folderKey);
                setSearchQuery("");
              }}
              className={`${backButton} ${rail && !artifactId && !folder ? "md:hidden" : ""}`}
            >
              <ChevronLeft className="rtl:rotate-180" />
            </Link>
          </IconTooltip>
          {leftFolder && !folder && !artifactId ? (
            <IconTooltip label={t`Forward`}>
              <Link
                to={drivePath(leftFolder)}
                aria-label={t`Forward`}
                onClick={() => setLeftFolder(null)}
                className={backButton}
              >
                <ChevronRight className="rtl:rotate-180" />
              </Link>
            </IconTooltip>
          ) : null}
          <h1 className="max-w-60 truncate font-medium text-foreground">{title}</h1>
        </div>
        {folders?.length ? (
          <div className="app-no-drag flex flex-wrap items-center gap-2">
            {atRoot ? null : (
              <>
                <OptionSelect
                  aria-label={t`Filter by date`}
                  className="w-fit"
                  value={dateFilter}
                  onValueChange={setDateFilter}
                  options={[
                    { value: "all", label: t`All time` },
                    { value: "today", label: t`Today` },
                    { value: "week", label: t`This week` },
                    { value: "month", label: t`This month` },
                  ]}
                />
                <OptionSelect
                  aria-label={t`Filter by who made it`}
                  className="w-fit"
                  value={madeByBots ? "bots" : "all"}
                  onValueChange={(value) => setMadeByBots(value === "bots")}
                  options={[
                    { value: "all", label: t`All files` },
                    { value: "bots", label: t`Made by bots` },
                  ]}
                />
              </>
            )}
            {!artifactId ? (
              <ToggleGroup
                value={[viewMode]}
                onValueChange={([next]) => {
                  if (next) viewModePreference.set(next as DriveView);
                }}
                spacing={1}
                className="h-8 rounded-lg border border-input p-0.5"
              >
                <IconTooltip label={t`Icon view`}>
                  <ToggleGroupItem
                    value="grid"
                    aria-label={t`Icon view`}
                    className="aspect-square h-full w-auto min-w-0 rounded-md px-0 text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                  >
                    <LayoutGrid className="size-3.5" />
                  </ToggleGroupItem>
                </IconTooltip>
                <IconTooltip label={t`List view`}>
                  <ToggleGroupItem
                    value="list"
                    aria-label={t`List view`}
                    className="aspect-square h-full w-auto min-w-0 rounded-md px-0 text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                  >
                    <List className="size-3.5" />
                  </ToggleGroupItem>
                </IconTooltip>
              </ToggleGroup>
            ) : null}
            <search
              className="w-full sm:w-56"
              onKeyDown={(event) => {
                if (event.key !== "Escape" || isComposingKey(event.nativeEvent)) return;
                event.preventDefault();
                setSearchQuery("");
              }}
            >
              <ListSearchInput
                query={searchQuery}
                setQuery={setSearchQuery}
                label={t`Search files`}
                placeholder={t`Search files…`}
              />
            </search>
          </div>
        ) : null}
      </header>

      {refreshError ? (
        <p role="alert" className="px-6 py-2 text-body text-destructive">
          {refreshError}
        </p>
      ) : null}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {artifactId ? (
          <>
            {!maximized ? (
              <IndexPane
                items={filteredItems}
                loadError={loadError}
                botsById={botsById}
                folder={folderKey}
                selectedId={artifactId}
                onRequestDelete={setPendingDelete}
                nextCursor={nextCursor}
                loadingMore={loadingMore}
                onLoadMore={loadMore}
                empty={emptyState}
              />
            ) : null}
            <PreviewPane
              key={artifactId}
              artifactId={artifactId}
              maximized={maximized}
              onToggleMaximize={() => setMaximized((value) => !value)}
              onEscape={dismissOpenArtifact}
            />
          </>
        ) : (
          <>
            <main className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
              {driveItems === null ? (
                <div className="grid h-full place-items-center text-body text-muted-foreground/80">
                  {loadError ?? <Spinner aria-label={t`Loading…`} />}
                </div>
              ) : driveItems.length === 0 ? (
                emptyState
              ) : (
                <>
                  <DriveItems
                    items={driveItems}
                    view={viewMode}
                    selectedId={selectedId}
                    onSelect={showsDetails ? setSelectedId : null}
                  />
                  {!atRoot && nextCursor ? (
                    <LoadMoreButton loading={loadingMore} onClick={loadMore} />
                  ) : null}
                </>
              )}
            </main>
            {showsDetails && folders?.length ? (
              <aside
                aria-label={t`Details`}
                className="flex w-72 shrink-0 flex-col gap-5 overflow-y-auto border-s border-border px-6 py-7"
              >
                {selectedFile ? (
                  <FileDetails
                    key={selectedFile.id}
                    file={selectedFile}
                    bot={selectedFile.botId ? botsById.get(selectedFile.botId) : undefined}
                    to={drivePath(folderKey, selectedFile.id)}
                    onRequestDelete={setPendingDelete}
                  />
                ) : detailsFolder ? (
                  <>
                    <DetailsHeading
                      icon={<FolderIcon color={detailsFolder.color} className="w-33" />}
                      name={folderName(detailsFolder)}
                      detail={fileCount(detailsFolder.fileCount)}
                    />
                    <Facts
                      facts={[
                        [t`Latest`, detailsFolder.latestName],
                        [t`Updated`, formatRelativeTime(detailsFolder.latestAt)],
                      ]}
                    />
                    {atRoot ? (
                      <Link
                        to={drivePath(folderParam(detailsFolder))}
                        className={buttonVariants({})}
                      >
                        <Trans>Open</Trans>
                      </Link>
                    ) : null}
                  </>
                ) : atRoot ? (
                  <DetailsHeading
                    icon={<FolderIcon color={null} className="w-33" />}
                    name={t`Drive`}
                    detail={fileCount(folders.reduce((sum, entry) => sum + entry.fileCount, 0))}
                  />
                ) : null}
              </aside>
            ) : null}
          </>
        )}
      </div>
      {!artifactId && !searching && folders?.length ? (
        <footer className="hidden justify-between gap-3 border-t border-border px-4 py-2 text-label text-muted-foreground md:flex">
          <span className="truncate">
            {currentFolder ? `${t`Drive`} / ${folderName(currentFolder)}` : t`Drive`}
          </span>
          <span className="shrink-0">
            {atRoot ? (
              <Plural value={folders.length} one="# folder" other="# folders" />
            ) : currentFolder ? (
              fileCount(currentFolder.fileCount)
            ) : null}
          </span>
        </footer>
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          onCancel={() => {
            setPendingDelete(null);
            remove.reset();
          }}
          title={<Trans>Delete "{pendingDelete.name}"?</Trans>}
          description={
            pendingDelete.versionCount > 1 ? (
              <Trans>
                This deletes all {pendingDelete.versionCount} versions of this artifact. This can't
                be undone.
              </Trans>
            ) : (
              <Trans>This can't be undone.</Trans>
            )
          }
          error={remove.error ? errorText(remove.error, t`Could not delete this artifact.`) : null}
          busy={remove.pending}
          onConfirm={() => remove.run(pendingDelete)}
          confirmLabel={remove.pending ? <Trans>Deleting…</Trans> : <Trans>Delete</Trans>}
        />
      ) : null}
    </div>
  );
}

function LoadMoreButton({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  return (
    <div className="mt-4 flex justify-center">
      <Button
        variant="outline"
        size="sm"
        disabled={loading}
        onClick={onClick}
        aria-label={t`Load more`}
      >
        {loading ? <Spinner aria-label={t`Loading…`} /> : null}
        <Trans>Load more</Trans>
      </Button>
    </div>
  );
}

function EmptyArtifacts({
  filtered,
  onClearFilters,
  nextCursor,
  loadingMore,
  onLoadMore,
}: {
  filtered: boolean;
  onClearFilters: () => void;
  nextCursor: string | null;
  loadingMore: boolean;
  onLoadMore: () => void;
}) {
  if (nextCursor) {
    return (
      <Empty>
        {loadingMore ? (
          <Spinner aria-label={t`Loading…`} />
        ) : (
          <EmptyDescription>
            <Trans>No matching files on this page.</Trans>
          </EmptyDescription>
        )}
        <LoadMoreButton loading={loadingMore} onClick={onLoadMore} />
      </Empty>
    );
  }
  if (filtered) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchX />
          </EmptyMedia>
          <EmptyTitle>
            <Trans>No matching files</Trans>
          </EmptyTitle>
        </EmptyHeader>
        <Button variant="outline" onClick={onClearFilters}>
          <Trans>Clear filters</Trans>
        </Button>
      </Empty>
    );
  }
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <ArtifactStackArt />
        </EmptyMedia>
        <EmptyTitle>
          <Trans>No files yet</Trans>
        </EmptyTitle>
        <EmptyDescription>
          <Trans>Files your bots create, like reports, docs and images, collect here.</Trans>
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function ArtifactStackArt() {
  const sheet =
    "absolute bottom-0 flex h-20 w-16 flex-col rounded-xl border border-border bg-card shadow-sm";
  return (
    <div aria-hidden="true" className="relative h-24 w-44">
      <div
        className={`${sheet} start-3 origin-bottom -rotate-10 items-start justify-center ps-3 text-muted-foreground`}
      >
        <ImageIcon className="size-5" strokeWidth={1.6} />
      </div>
      <div
        className={`${sheet} end-3 origin-bottom rotate-10 items-end justify-center pe-3 text-muted-foreground`}
      >
        <FileCode2 className="size-5" strokeWidth={1.6} />
      </div>
      <div className={`${sheet} inset-x-0 mx-auto h-22 w-17 gap-1.5 p-2.5 shadow-md`}>
        <FileText className="mb-1 size-4 text-foreground/80" strokeWidth={1.8} />
        <span className="h-1 w-full rounded-full bg-muted-foreground/25" />
        <span className="h-1 w-4/5 rounded-full bg-muted-foreground/25" />
        <span className="h-1 w-full rounded-full bg-muted-foreground/25" />
        <span className="h-1 w-3/5 rounded-full bg-muted-foreground/25" />
      </div>
    </div>
  );
}

function IndexPane({
  items,
  loadError,
  botsById,
  folder,
  selectedId,
  onRequestDelete,
  nextCursor,
  loadingMore,
  onLoadMore,
  empty,
}: {
  items: ArtifactSummary[] | null;
  loadError: string | null;
  botsById: Map<string, Bot>;
  folder: string | null;
  selectedId: string;
  onRequestDelete: (artifact: ArtifactSummary) => void;
  nextCursor: string | null;
  loadingMore: boolean;
  onLoadMore: () => void;
  empty: ReactNode;
}) {
  return (
    <aside className="flex w-[320px] shrink-0 flex-col overflow-y-auto border-e border-border">
      {items === null ? (
        <div className="grid flex-1 place-items-center p-6 text-center text-body text-muted-foreground/80">
          {loadError ?? <Spinner aria-label={t`Loading…`} />}
        </div>
      ) : items.length === 0 ? (
        empty
      ) : (
        <div className="flex flex-col divide-y divide-border">
          {items.map((item) => (
            <ArtifactRow
              key={item.id}
              artifact={item}
              bot={item.botId ? botsById.get(item.botId) : undefined}
              to={drivePath(folder, item.id)}
              active={item.id === selectedId}
              onRequestDelete={onRequestDelete}
            />
          ))}
          {nextCursor ? (
            <div className="p-3">
              <LoadMoreButton loading={loadingMore} onClick={onLoadMore} />
            </div>
          ) : null}
        </div>
      )}
    </aside>
  );
}

function FileSheet({ mimeType, large }: { mimeType: string; large?: boolean }) {
  return (
    <span
      className={`grid place-items-end justify-center rounded-md border border-(--page-icon-edge) bg-(--page-icon-sheet) pb-2 text-caption font-semibold text-muted-foreground ${large ? "h-28 w-21" : "h-19 w-14.5"}`}
    >
      {artifactTypeLabel(mimeType)}
    </span>
  );
}

function DetailsHeading({ icon, name, detail }: { icon: ReactNode; name: string; detail: string }) {
  return (
    <div className="flex flex-col items-center text-center">
      {icon}
      <SectionHeading as="h2" variant="heading" className="mt-5 max-w-full wrap-anywhere">
        {name}
      </SectionHeading>
      <p className="text-body-sm text-muted-foreground">{detail}</p>
    </div>
  );
}

function Facts({ facts }: { facts: [label: string, value: string][] }) {
  return (
    <dl className="divide-y divide-border border-y border-border text-body-sm">
      {facts.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-2">
          <dt className="shrink-0 text-muted-foreground">{label}</dt>
          <dd className="min-w-0 truncate text-foreground" title={value}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Larger files show their type instead, so selecting one never downloads it. */
const INLINE_PREVIEW_MAX_BYTES = 1024 * 1024;

function FileDetails({
  file,
  bot,
  to,
  onRequestDelete,
}: {
  file: ArtifactSummary;
  bot: Bot | undefined;
  to: string;
  onRequestDelete: (artifact: ArtifactSummary) => void;
}) {
  const { t, i18n } = useLingui();
  const queries = useSpaceQueries();
  const previews =
    file.size <= INLINE_PREVIEW_MAX_BYTES &&
    ["image", "markdown", "text"].includes(artifactPreviewKind(file.mimeType));
  // A listed id names the file's first version, so the newest one is looked up before it is read.
  const latestId = useQuery({
    ...queries.artifacts.listVersions.queryOptions({ input: { familyId: file.id } }),
    enabled: previews,
  }).data?.[0]?.id;
  const content = useQuery(
    queries.artifacts.getById.queryOptions({
      input: previews && latestId ? { artifactId: latestId } : skipToken,
    }),
  ).data;
  const bytes = useMemo(
    () => (content ? decodeArtifactBase64(content.contentBase64) : null),
    [content],
  );
  const download = useSave({
    save: async ({ id }: ArtifactSummary, rpc) => {
      const [latest] = await rpc.artifacts.listVersions({ familyId: id });
      return rpc.artifacts.getById({ artifactId: latest?.id ?? id });
    },
    failed: t`Could not download this file.`,
    onSaved: (saved) =>
      downloadArtifactBytes(saved.name, saved.mimeType, decodeArtifactBase64(saved.contentBase64)),
  });
  const facts: [string, string][] = [
    [t`Created`, i18n.date(new Date(file.createdAt), { dateStyle: "medium", timeStyle: "short" })],
    [t`Versions`, i18n.number(file.versionCount)],
  ];
  // An upload is kept in the bot's folder too, but the bot did not make it.
  if (file.runId && bot) facts.unshift([t`Made by`, bot.name]);
  return (
    <>
      <DetailsHeading
        icon={
          content && bytes ? (
            <div
              inert
              className="h-44 w-full overflow-hidden rounded-lg border border-border text-start [zoom:0.6]"
            >
              <ArtifactPreview artifact={content} bytes={bytes} />
            </div>
          ) : (
            <FileSheet mimeType={file.mimeType} large />
          )
        }
        name={file.name}
        detail={formatFileSize(file.size, i18n.locale)}
      />
      <Facts facts={facts} />
      <div className="flex gap-2">
        <Link to={to} className={buttonVariants({ className: "flex-1" })}>
          <Trans>Open</Trans>
        </Link>
        <IconTooltip label={t`Download`}>
          <Button
            variant="outline"
            size="icon"
            aria-label={t`Download ${file.name}`}
            disabled={download.pending}
            onClick={() => download.run(file)}
          >
            <Download />
          </Button>
        </IconTooltip>
        <IconTooltip label={t`Delete`}>
          <Button
            variant="outline"
            size="icon"
            aria-label={t`Delete ${file.name}`}
            onClick={() => onRequestDelete(file)}
          >
            <Trash2 />
          </Button>
        </IconTooltip>
      </div>
    </>
  );
}

function ArtifactRow({
  artifact,
  bot,
  to,
  active,
  onRequestDelete,
}: {
  artifact: ArtifactSummary;
  to: string;
  bot: Bot | undefined;
  active?: boolean;
  onRequestDelete: (artifact: ArtifactSummary) => void;
}) {
  const { t } = useLingui();
  return (
    <div className={`group relative ${active ? "bg-accent/60" : "hover:bg-accent/40"}`}>
      <Link to={to} className="flex flex-col gap-1 px-4 py-3 pe-10">
        <div className="flex items-center gap-2">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-[7px] bg-accent text-accent-foreground">
            <ArtifactMimeIcon mimeType={artifact.mimeType} small />
          </span>
          <span className="min-w-0 flex-1 truncate text-body font-medium">{artifact.name}</span>
          {artifact.versionCount > 1 ? (
            <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-caption font-semibold text-muted-foreground">
              {`v${artifact.version}`}
            </span>
          ) : null}
        </div>
        {artifact.description ? (
          <div className="ps-8 text-body-sm leading-snug text-muted-foreground">
            {artifact.description}
          </div>
        ) : null}
        <div className="flex items-center gap-1.5 ps-8 text-label text-muted-foreground">
          {bot ? (
            <>
              <BotAvatar
                avatarSet={bot.avatarSet}
                color={bot.color}
                identity={bot.id}
                size={14}
                status={bot.status}
              />
              <span className="me-1 max-w-[140px] truncate">{bot.name}</span>
            </>
          ) : null}
          <span>{formatRelativeTime(artifact.createdAt)}</span>
        </div>
      </Link>
      <IconTooltip label={t`Delete ${artifact.name}`}>
        <Button
          variant="destructive-ghost"
          size="icon-sm"
          aria-label={t`Delete ${artifact.name}`}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onRequestDelete(artifact);
          }}
          className="absolute inset-y-0 end-2 my-auto opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
        >
          <Trash2 strokeWidth={1.9} />
        </Button>
      </IconTooltip>
    </div>
  );
}

function ArtifactMimeIcon({ mimeType, small }: { mimeType: string; small?: boolean }) {
  const size = small ? 12 : 16;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {mimeType === "text/html" ? (
        <>
          <polyline points="8 6 2 12 8 18" />
          <polyline points="16 6 22 12 16 18" />
        </>
      ) : (
        <>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </>
      )}
    </svg>
  );
}

function PreviewPane({
  artifactId,
  maximized,
  onToggleMaximize,
  onEscape,
}: {
  artifactId: string;
  maximized: boolean;
  onToggleMaximize: () => void;
  onEscape: () => void;
}) {
  const { t } = useLingui();
  const [copied, copy, copyFailed, resetCopy, copyFailedText] = useCopyText();
  const queries = useSpaceQueries();
  const versionsQuery = useQuery(
    queries.artifacts.listVersions.queryOptions({
      input: { familyId: artifactId },
    }),
  );
  const versions = versionsQuery.data ?? null;
  const [pickedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const selectedVersionId =
    pickedVersionId ??
    (versions ? (versions[0]?.id ?? artifactId) : versionsQuery.isError ? artifactId : null);
  const artifactQuery = useQuery(
    queries.artifacts.getById.queryOptions({
      input: selectedVersionId ? { artifactId: selectedVersionId } : skipToken,
    }),
  );
  const bytes = useMemo(
    () => (artifactQuery.data ? decodeArtifactBase64(artifactQuery.data.contentBase64) : null),
    [artifactQuery.data],
  );
  const state:
    | { status: "loading" }
    | { status: "ready"; artifact: Artifact; bytes: Uint8Array }
    | { status: "error"; message: string } =
    artifactQuery.data && bytes
      ? { status: "ready", artifact: artifactQuery.data, bytes }
      : artifactQuery.error
        ? {
            status: "error",
            message: errorText(artifactQuery.error, t`Could not load this artifact.`),
          }
        : { status: "loading" };

  return (
    <section
      aria-label={state.status === "ready" ? state.artifact.name : t`Preview`}
      onKeyDown={(event) =>
        selectFilePreviewContents(
          event,
          event.currentTarget.querySelector("[data-file-preview-body]"),
        )
      }
      className="flex min-w-0 flex-1 flex-col"
    >
      <header className="flex items-center gap-3 border-b border-border px-6 py-3">
        <div className="min-w-0 flex-1">
          <SectionHeading as="h2" variant="title" className="truncate">
            {state.status === "ready" ? state.artifact.name : null}
          </SectionHeading>
          {state.status === "ready" && state.artifact.description ? (
            <p className="truncate text-body-sm text-muted-foreground">
              {state.artifact.description}
            </p>
          ) : null}
        </div>
        {versions && versions.length > 1 && selectedVersionId ? (
          <OptionSelect
            aria-label={t`Version`}
            className="w-auto shrink-0 text-body-sm"
            value={selectedVersionId}
            options={versions.map((entry) => ({
              value: entry.id,
              label: `v${entry.version} (${formatRelativeTime(entry.createdAt)})`,
            }))}
            onValueChange={setSelectedVersionId}
          />
        ) : null}
        {state.status === "ready" ? (
          <>
            {["markdown", "text"].includes(artifactPreviewKind(state.artifact.mimeType)) ? (
              <IconTooltip label={copied ? t`Copied` : t`Copy ${state.artifact.name}`}>
                <Button
                  variant="outline"
                  size="icon"
                  className="text-muted-foreground"
                  aria-label={copied ? t`Copied` : t`Copy ${state.artifact.name}`}
                  onClick={() => void copy(new TextDecoder("utf-8").decode(state.bytes))}
                >
                  {copied ? (
                    <Check size={15} strokeWidth={1.9} />
                  ) : (
                    <Copy size={15} strokeWidth={1.9} />
                  )}
                </Button>
              </IconTooltip>
            ) : null}
            <CopyTextFallback
              open={copyFailed}
              onOpenChange={resetCopy}
              text={copyFailedText}
              label={t`Copy ${state.artifact.name}`}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadArtifactBytes(state.artifact.name, state.artifact.mimeType, state.bytes)
              }
            >
              <Download className="me-1.5" size={15} strokeWidth={1.9} />
              <Trans>Download</Trans>
            </Button>
            <IconTooltip label={maximized ? t`Show list` : t`Maximize`}>
              <Button
                variant="outline"
                size="icon"
                aria-label={maximized ? t`Show list` : t`Maximize`}
                onClick={onToggleMaximize}
                className="text-muted-foreground"
              >
                {maximized ? (
                  <Minimize2 size={15} strokeWidth={1.9} />
                ) : (
                  <Maximize2 size={15} strokeWidth={1.9} />
                )}
              </Button>
            </IconTooltip>
          </>
        ) : null}
      </header>

      <div className="min-h-0 flex-1 p-5">
        {state.status === "loading" ? (
          <div className="grid h-full place-items-center text-body text-muted-foreground/80">
            <Spinner aria-label={t`Loading…`} />
          </div>
        ) : state.status === "error" ? (
          <Notice tone="error">{state.message}</Notice>
        ) : (
          <div className="relative h-full overflow-hidden rounded-2xl border border-border">
            <ArtifactPreview artifact={state.artifact} bytes={state.bytes} onEscape={onEscape} />
            {state.artifact.mimeType === "text/html" ? (
              <div className="absolute bottom-3 end-3 flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1.5 text-caption text-white">
                <Lock size={12} strokeWidth={2} />
                <span>
                  <Trans>Isolated preview: no access to your account</Trans>
                </span>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}

function ArtifactPreview({
  artifact,
  bytes,
  onEscape,
}: {
  artifact: Artifact;
  bytes: Uint8Array;
  onEscape?: () => void;
}) {
  switch (artifactPreviewKind(artifact.mimeType)) {
    case "html":
      return (
        <SandboxedHtmlViewer
          html={new TextDecoder("utf-8").decode(bytes)}
          title={artifact.name}
          onEscape={onEscape}
        />
      );
    case "markdown":
      return (
        <div className="h-full overflow-y-auto bg-background">
          <article
            data-file-preview-body
            // biome-ignore lint/a11y/noNoninteractiveTabindex: Focus the file body for keyboard selection.
            tabIndex={0}
            className="mx-auto w-full max-w-[760px] px-8 py-10 text-body-lg leading-7 text-foreground"
          >
            <ChatMarkdown>{new TextDecoder("utf-8").decode(bytes)}</ChatMarkdown>
          </article>
        </div>
      );
    case "text":
      return (
        <div className="h-full overflow-auto bg-background">
          <TextArtifactPreview text={new TextDecoder("utf-8").decode(bytes)} name={artifact.name} />
        </div>
      );
    case "pdf":
      return <PdfViewer bytes={bytes} title={artifact.name} />;
    case "video":
      return <VideoPreview bytes={bytes} name={artifact.name} />;
    case "image":
      return <ImagePreview bytes={bytes} mimeType={artifact.mimeType} name={artifact.name} />;
    case "none":
      return (
        <div className="grid h-full place-items-center px-6 text-center text-body text-muted-foreground/80">
          <Trans>Preview isn't available for this file type. Download it to view it.</Trans>
        </div>
      );
  }
}

function ImagePreview({
  bytes,
  mimeType,
  name,
}: {
  bytes: Uint8Array;
  mimeType: string;
  name: string;
}) {
  const url = useObjectUrl(bytes, mimeType);
  if (!url) return null;
  return (
    <div className="grid h-full place-items-center overflow-auto bg-muted/40 p-4">
      <img src={url} alt={name} className="max-h-full max-w-full rounded-lg shadow-sm" />
    </div>
  );
}
