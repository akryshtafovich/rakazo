import { Trans, useLingui } from "@lingui/react/macro";
import type { ListedArtifact } from "@rakazo/contracts";
import { writeSaved } from "@rakazo/core/query";
import { buttonVariants, clayVars, Spinner } from "@rakazo/ui-web";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { IconTooltip } from "../../../components/IconTooltip";
import { Notice } from "../../../components/Notice";
import { WindowChrome } from "../../../components/WindowChrome";
import { desktopBridge } from "../../../lib/platform/desktop";
import { useSave, useSpaceQueries } from "../../../lib/query/query";
import { errorText } from "../../../lib/query/user-error";
import { useAppRail } from "../../shell/app-rail";
import { useRedrawAtMidnight } from "../../shell/chat/use-redraw-at-midnight";
import { DriveAvatar } from "./bot-face";
import { ComputerColumn, FolderColumn } from "./columns";
import { BotCover, FileFan } from "./cover";
import "./drive.css";
import "./drive-narrow.css";
import type { FileFilters } from "./drive-data";
import { useAsleepBots, useDriveFolders, useSentFiles } from "./drive-data";
import type { DriveFolder } from "./folders";
import {
  computerPath,
  drivePath,
  folderParam,
  nameOf,
  parentPath,
  parseFolderParam,
  pathSteps,
  SENT,
} from "./folders";
import { DriveHome } from "./home";
import { ComputerReader, SentReader } from "./reader";
import { DriveSearch } from "./search";
import { Shelf } from "./shelf";
import { useDriveKeys } from "./use-drive-keys";

type Place = {
  /** The list on screen: a bot, a group, or everything sent. Null on the first screen. */
  folder: string | null;
  artifactId: string | null;
  /** A file on the computer of the bot that `folder` names. */
  openFile: string | null;
  /** The deepest open folder on that computer; empty at its top. */
  path: string;
};

function usePlace(): Place {
  const { artifactId } = useParams<{ artifactId?: string }>();
  const [params] = useSearchParams();
  // A link to a file alone opens it over everything sent.
  const folder = params.get("folder") ?? (artifactId ? SENT : null);
  const onComputer = !artifactId && !!parseFolderParam(folder)?.botId;
  const openFile = onComputer ? params.get("file") : null;
  return {
    folder,
    artifactId: artifactId ?? null,
    openFile,
    path: openFile ? parentPath(openFile) : (onComputer && params.get("path")) || "",
  };
}

/** Everything bots made: who made what today, then each bot's files in columns. */
export function DrivePage() {
  const { t } = useLingui();
  const today = useRedrawAtMidnight();
  const place = usePlace();
  const { bots, folders, query } = useDriveFolders(today);
  const asleep = useAsleepBots(bots);
  // From md up the rail holds the window controls and the way back to chats.
  const rail = useAppRail();
  // Where Forward returns to after Back left a folder.
  const [leftFolder, setLeftFolder] = useState<string | null>(null);
  const nameOfFolder = (folder: DriveFolder) => folder.name ?? t`Other files`;

  const { folder, artifactId, openFile, path } = place;
  const current = folders?.find((entry) => folderParam(entry) === folder);
  const currentName =
    folder === SENT ? t`Sent to you` : current ? nameOfFolder(current) : t`Other files`;
  const sentCount = folders?.reduce((sum, entry) => sum + entry.made.count, 0) ?? 0;
  // One level up: from an open file to its folder, from a folder to the one holding it.
  const parent = !folder
    ? "/app"
    : artifactId
      ? drivePath(folder)
      : openFile
        ? computerPath(folder, "dir", path)
        : path
          ? computerPath(folder, "dir", parentPath(path))
          : drivePath(null);
  const crumbs = folder
    ? [
        { name: t`Drive`, to: drivePath(null) },
        { name: currentName, to: drivePath(folder) },
        ...pathSteps(path).map((step) => ({
          name: nameOf(step),
          to: computerPath(folder, "dir", step),
        })),
      ]
    : [{ name: t`Drive`, to: drivePath(null) }];
  const iconLink = buttonVariants({
    variant: "ghost",
    size: "icon-lg",
    className: "app-no-drag text-muted-foreground",
  });
  // A failed refresh over the cached folders is still said.
  const loadError = query.error ? errorText(query.error, t`Could not load files.`) : null;

  return (
    <div
      className="drive"
      data-home={!folder || undefined}
      data-reading={!!(artifactId || openFile) || undefined}
    >
      <header className="drive-top app-drag">
        {desktopBridge() ? <WindowChrome besideRail={rail} /> : null}
        {folder || !rail ? (
          <BackLink
            to={parent}
            className={iconLink}
            onLeave={() => folder && parent === drivePath(null) && setLeftFolder(folder)}
          />
        ) : (
          // Phones have no rail, so the first screen leads back to chats.
          <BackLink to={parent} className={`${iconLink} md:hidden`} />
        )}
        {leftFolder && !folder ? (
          <IconTooltip label={t`Forward`}>
            <Link
              to={drivePath(leftFolder)}
              aria-label={t`Forward`}
              onClick={() => setLeftFolder(null)}
              className={iconLink}
            >
              <ChevronRight className="rtl:rotate-180" />
            </Link>
          </IconTooltip>
        ) : null}
        <nav aria-label={t`Path`} className="drive-crumbs">
          {crumbs.map((crumb, index) => (
            <span key={crumb.to} className="drive-crumb">
              <Link
                to={crumb.to}
                title={crumb.name}
                aria-current={index === crumbs.length - 1 ? "page" : undefined}
                className="app-no-drag"
              >
                {crumb.name}
              </Link>
            </span>
          ))}
        </nav>
        {folders?.length ? (
          <DriveSearch
            folders={folders}
            nameOfFolder={nameOfFolder}
            today={today}
            asleep={asleep}
          />
        ) : null}
      </header>
      {loadError ? (
        <Notice tone="error" className="mx-5 mb-3">
          {loadError}
        </Notice>
      ) : null}
      {!folders ? (
        loadError ? null : (
          <div className="grid flex-1 place-items-center">
            <Spinner aria-label={t`Loading…`} />
          </div>
        )
      ) : folder ? (
        <DriveWork
          // Another list starts with its own filters and scroll.
          key={folder}
          place={{ ...place, folder }}
          parent={parent}
          folders={folders}
          current={current}
          currentName={currentName}
          nameOfFolder={nameOfFolder}
          sentCount={sentCount}
          asleep={asleep}
          today={today}
        />
      ) : (
        <DriveHome
          folders={folders}
          nameOfFolder={nameOfFolder}
          sentCount={sentCount}
          asleep={asleep}
        />
      )}
    </div>
  );
}

function BackLink({
  to,
  className,
  onLeave,
}: {
  to: string;
  className: string;
  onLeave?: () => void;
}) {
  const { t } = useLingui();
  return (
    <IconTooltip label={t`Back`}>
      <Link to={to} aria-label={t`Back`} onClick={onLeave} className={className}>
        <ChevronLeft className="rtl:rotate-180" />
      </Link>
    </IconTooltip>
  );
}

const NO_FILTERS: FileFilters = { query: "", date: "all", maker: "all", kind: "all" };

/** The bots, one or more columns of files, and the open file or the bot's cover. */
function DriveWork({
  place: { folder, artifactId, openFile, path },
  parent,
  folders,
  current,
  currentName,
  nameOfFolder,
  sentCount,
  asleep,
  today,
}: {
  place: Place & { folder: string };
  parent: string;
  folders: readonly DriveFolder[];
  current: DriveFolder | undefined;
  currentName: string;
  nameOfFolder: (folder: DriveFolder) => string;
  sentCount: number;
  asleep: ReadonlySet<string>;
  today: Date;
}) {
  const { t, i18n } = useLingui();
  const navigate = useNavigate();
  const queries = useSpaceQueries();
  const queryClient = useQueryClient();
  // The list of everything sent leaves uploads out until they are asked for.
  const unfiltered: FileFilters = { ...NO_FILTERS, maker: folder === SENT ? "bots" : "all" };
  const [filters, setFilters] = useState(unfiltered);
  const [maximized, setMaximized] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ListedArtifact | null>(null);
  const root = useRef<HTMLElement>(null);
  const target = useMemo(() => parseFolderParam(folder), [folder]);
  const botId = target?.botId ?? null;
  const sent = useSentFiles({ folder: target, filters, today, locale: i18n.locale });
  const botsById = useMemo(
    () => new Map(folders.flatMap(({ bot }) => (bot ? [[bot.id, bot] as const] : []))),
    [folders],
  );
  const reading = artifactId ?? openFile;
  const listed = sent.files?.find((file) => file.id === artifactId);
  const holder = botsById.get((listed?.botId ?? botId) || "");

  useEffect(() => setMaximized(false), [reading === null]);

  const { columnShown } = useDriveKeys({
    root,
    reading: reading !== null,
    blocked: pendingDelete !== null,
    onToggleMaximize: () => setMaximized((value) => !value),
    onUp: path ? () => navigate(computerPath(folder, "dir", parentPath(path))) : null,
    onEscape: dismiss,
  });

  function dismiss() {
    if (reading === null) navigate(drivePath(null));
    else if (maximized) setMaximized(false);
    else {
      root.current?.querySelector<HTMLElement>('[data-drive-row][aria-current="true"]')?.focus();
      navigate(parent);
    }
  }

  // An open file a link or the arrow keys reached stays in view in its list.
  useEffect(() => {
    root.current
      ?.querySelector('[data-drive-row][aria-current="true"]')
      ?.scrollIntoView?.({ block: "nearest" });
  }, [reading, sent.files === null]);

  const remove = useSave({
    save: async (file: ListedArtifact, rpc) => {
      await rpc.artifacts.remove({ artifactId: file.id });
      // Gone from this list at once, even when reading it again fails.
      await writeSaved(queryClient, sent.queryKey, (now) => ({
        pages: (now?.pages ?? []).map((page) => ({
          ...page,
          items: page.items.filter((item) => item.id !== file.id),
        })),
        pageParams: now?.pageParams ?? [],
      }));
    },
    // Other lists and the first screen may hold it too.
    stale: [queries.artifacts.folders.key(), queries.artifacts.listSpace.key()],
    onSaved: () => {
      setPendingDelete(null);
      navigate(drivePath(folder));
    },
  });

  const frame = {
    asleep: asleep.has(holder?.id ?? ""),
    bot: holder,
    closeTo: parent,
    maximized,
    onToggleMaximize: () => setMaximized((value) => !value),
    onEscape: dismiss,
  };
  const steps = pathSteps(path);
  const filtered = sent.narrowed || filters.maker !== unfiltered.maker;

  return (
    <main
      ref={root}
      className="drive-work"
      data-maximized={(maximized && reading !== null) || undefined}
      style={
        holder
          ? clayVars(holder.color, holder.id)
          : current?.color
            ? clayVars(current.color, folder)
            : undefined
      }
    >
      <div className="drive-browser">
        <Shelf
          folders={folders}
          nameOfFolder={nameOfFolder}
          current={folder}
          sentCount={sentCount}
          asleep={asleep}
        />
        <div className="drive-columns">
          <FolderColumn
            folder={folder}
            title={currentName}
            face={
              current?.bot ? (
                <span className="md:hidden">
                  <DriveAvatar bot={current.bot} asleep={asleep.has(current.bot.id)} size={64} />
                </span>
              ) : null
            }
            fileCount={folder === SENT ? sentCount : (current?.fileCount ?? 0)}
            sent={sent}
            filters={filters}
            onFilters={(next) => setFilters((now) => ({ ...now, ...next }))}
            onClearFilters={() => setFilters(unfiltered)}
            filtered={filtered}
            botId={botId}
            asleep={asleep.has(botId ?? "")}
            today={today}
            nameOfBot={(id) => (id ? botsById.get(id)?.name : undefined)}
            openArtifact={artifactId}
            openFile={openFile}
            shownPath={path}
            last={steps.length === 0}
          />
          {botId
            ? steps.map((step, index) => (
                <ComputerColumn
                  key={step}
                  botId={botId}
                  folder={folder}
                  path={step}
                  openFile={openFile}
                  shownPath={path}
                  last={index === steps.length - 1}
                  onShown={columnShown}
                />
              ))
            : null}
        </div>
      </div>
      <div className="drive-pane">
        {artifactId ? (
          <SentReader
            key={artifactId}
            {...frame}
            artifactId={artifactId}
            listed={listed}
            onRequestDelete={setPendingDelete}
          />
        ) : openFile && botId ? (
          <ComputerReader key={openFile} {...frame} botId={botId} path={openFile} />
        ) : current?.botId ? (
          <BotCover
            folder={{ ...current, botId: current.botId }}
            name={currentName}
            path={path}
            asleep={asleep.has(current.botId)}
          />
        ) : (
          <FileFan sent={sent} folder={folder} botsById={botsById} asleep={asleep} />
        )}
      </div>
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
    </main>
  );
}
