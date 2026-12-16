import { Trans, useLingui } from "@lingui/react/macro";
import type { ListedArtifact } from "@rakazo/contracts";
import { formatFileSize, matchesArtifactQuery } from "@rakazo/core";
import { Button, clayVars, cn, Spinner } from "@rakazo/ui-web";
import { Search } from "lucide-react";
import type { ReactNode } from "react";
import { useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Notice } from "../../../components/Notice";
import { hasOpenDialog } from "../../../lib/platform/has-open-dialog";
import { errorText } from "../../../lib/query/user-error";
import { useEventListener } from "../../../lib/use-event-listener";
import {
  chordKeys,
  chordLabel,
  isApplePlatform,
  isEditableTarget,
} from "../../shell/shell-shortcuts";
import { formatRosterTime } from "../../shell/sidebar/sidebar-roster";
import { DriveAvatar } from "./bot-face";
import type { ComputerFile } from "./computer-files";
import { useKnownComputerFiles } from "./computer-files";
import { useSentFiles } from "./drive-data";
import { fileKind } from "./file-kind";
import type { DriveFolder } from "./folders";
import { computerPath, drivePath, folderParam, parentPath } from "./folders";
import { FileGlyph, FolderGlyph } from "./glyphs";

const MAX_HITS = 40;
const LATEST = 7;

type Hit =
  | { type: "folder"; key: string; to: string; name: string; folder: DriveFolder }
  | { type: "sent"; key: string; to: string; name: string; file: ListedArtifact }
  | {
      type: "computer";
      key: string;
      to: string;
      name: string;
      file: ComputerFile & { botId: string };
    };

/** Finds a bot, a sent file, or a file in any computer folder opened so far. */
export function DriveSearch({
  folders,
  nameOfFolder,
  today,
  asleep,
}: {
  folders: readonly DriveFolder[];
  nameOfFolder: (folder: DriveFolder) => string;
  today: Date;
  asleep: ReadonlySet<string>;
}) {
  const { t, i18n } = useLingui();
  const navigate = useNavigate();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const sent = useSentFiles({
    folder: null,
    filters: { query, date: "all", maker: "all", kind: "all" },
    today,
    locale: i18n.locale,
    enabled: open,
  });
  const knownFiles = useKnownComputerFiles();
  const searching = query.trim().length > 0;
  const named = (name: string) => matchesArtifactQuery({ name, description: null }, query);
  const folderByKey = new Map(folders.map((folder) => [folderParam(folder), folder]));
  const hits: Hit[] = !open
    ? []
    : [
        ...(searching ? folders : [])
          .filter((folder) => named(nameOfFolder(folder)))
          .map((folder): Hit => {
            const key = folderParam(folder);
            return { type: "folder", key, to: drivePath(key), name: nameOfFolder(folder), folder };
          }),
        ...(sent.files ?? []).slice(0, searching ? MAX_HITS : LATEST).map(
          (file): Hit => ({
            type: "sent",
            key: file.id,
            to: drivePath(folderParam(file), file.id),
            name: file.name,
            file,
          }),
        ),
        ...(searching ? knownFiles() : [])
          .filter((file) => named(file.name))
          .map(
            (file): Hit => ({
              type: "computer",
              key: `${file.botId}/${file.path}`,
              to: computerPath(`bot-${file.botId}`, file.kind, file.path),
              name: file.name,
              file,
            }),
          ),
      ].slice(0, MAX_HITS);
  const picked = Math.min(at, Math.max(0, hits.length - 1));

  function close() {
    setOpen(false);
    setQuery("");
    setAt(0);
    input.current?.blur();
  }
  function go(hit: Hit | undefined) {
    if (!hit) return;
    close();
    navigate(hit.to);
  }

  useEventListener(document, "keydown", (event) => {
    if (event.defaultPrevented || event.altKey || hasOpenDialog(document, true)) return;
    const chord = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
    const slash =
      event.key === "/" && !event.metaKey && !event.ctrlKey && !isEditableTarget(event.target);
    if (!chord && !slash) return;
    event.preventDefault();
    input.current?.focus();
  });

  return (
    <search
      className="drive-search app-no-drag"
      data-open={open || undefined}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <div className="drive-search-field">
        <Search aria-hidden="true" className="size-4.5 shrink-0 text-faint-foreground" />
        <input
          ref={input}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={hits[picked] ? `${listId}-${picked}` : undefined}
          aria-label={t`Find a file or bot`}
          placeholder={t`Find a file or bot`}
          autoComplete="off"
          spellCheck={false}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setAt(0);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : -1;
              if (hits.length) setAt((picked + step + hits.length) % hits.length);
            } else if (event.key === "Enter") {
              event.preventDefault();
              go(hits[picked]);
            } else if (event.key === "Escape") {
              event.preventDefault();
              close();
            }
          }}
        />
        <kbd>
          {chordLabel({ apple: isApplePlatform() }, chordKeys({ apple: isApplePlatform() }, "K"))}
        </kbd>
        <Button variant="ghost" size="sm" className="drive-search-cancel" onClick={close}>
          <Trans>Cancel</Trans>
        </Button>
      </div>
      {open ? (
        // Focusable, so a press on it does not count as leaving the search.
        <div tabIndex={-1} className="drive-hits">
          {!searching && hits.length ? (
            <p className="drive-group">
              <Trans>Latest</Trans>
            </p>
          ) : null}
          <div id={listId} role="listbox" aria-label={t`Search results`}>
            {hits.map((hit, index) => (
              <div
                key={`${hit.type}:${hit.key}`}
                id={`${listId}-${index}`}
                ref={index === picked ? (row) => row?.scrollIntoView?.({ block: "nearest" }) : null}
                role="option"
                tabIndex={-1}
                aria-selected={index === picked}
                className="drive-hit"
                onClick={() => go(hit)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") go(hit);
                }}
              >
                <HitBody
                  hit={hit}
                  query={query.trim()}
                  folderByKey={folderByKey}
                  nameOfFolder={nameOfFolder}
                  asleep={asleep}
                />
              </div>
            ))}
          </div>
          {sent.error ? (
            <Notice tone="error">{errorText(sent.error, t`Could not load files.`)}</Notice>
          ) : sent.files === null || (searching && sent.loadingMore) ? (
            <div className="grid place-items-center p-4">
              <Spinner aria-label={t`Loading…`} />
            </div>
          ) : searching && hits.length === 0 && !sent.hasMore ? (
            <p className="px-3 py-5 text-body-lg">
              <Trans>Nothing called "{query.trim()}".</Trans>
            </p>
          ) : null}
          {searching && sent.hasMore && !sent.loadingMore ? (
            <Button
              variant="outline"
              size="sm"
              className="m-2"
              aria-label={t`Load more`}
              onClick={sent.loadMore}
            >
              <Trans>Load more</Trans>
            </Button>
          ) : null}
          {searching ? (
            <p className="mt-1.5 border-t border-border px-2.5 py-2.5 text-label text-muted-foreground">
              <Trans>Computer folders you have not opened yet are not searched.</Trans>
            </p>
          ) : null}
        </div>
      ) : null}
    </search>
  );
}

function HitBody({
  hit,
  query,
  folderByKey,
  nameOfFolder,
  asleep,
}: {
  hit: Hit;
  query: string;
  folderByKey: ReadonlyMap<string, DriveFolder>;
  nameOfFolder: (folder: DriveFolder) => string;
  asleep: ReadonlySet<string>;
}) {
  const { t, i18n } = useLingui();
  let icon: ReactNode;
  let place: string | null = null;
  let end: string | null = null;
  if (hit.type === "folder") {
    const { bot } = hit.folder;
    icon = bot ? <DriveAvatar bot={bot} asleep={asleep.has(bot.id)} size={31} /> : <FolderGlyph />;
  } else if (hit.type === "sent") {
    const folder = folderByKey.get(folderParam(hit.file));
    icon = <FileGlyph kind={fileKind(hit.file.name, hit.file.mimeType)} />;
    place = folder ? t`${nameOfFolder(folder)}, in chat` : null;
    end = formatRosterTime(hit.file.createdAt);
  } else {
    const folder = folderByKey.get(`bot-${hit.file.botId}`);
    const name = folder ? nameOfFolder(folder) : "";
    const inside = parentPath(hit.file.path);
    icon = hit.file.kind === "dir" ? <FolderGlyph /> : <FileGlyph kind={fileKind(hit.name)} />;
    place = inside ? `${name} / ${inside.replaceAll("/", " / ")}` : t`${name}, on its computer`;
    end = hit.file.kind === "dir" ? null : formatFileSize(hit.file.size, i18n.locale);
  }
  const color =
    hit.type === "folder"
      ? null
      : folderByKey.get(hit.type === "sent" ? folderParam(hit.file) : `bot-${hit.file.botId}`)
          ?.color;
  return (
    <>
      <span
        className={cn("grid shrink-0 place-items-center", hit.type === "folder" && "size-8")}
        style={color ? clayVars(color, hit.key) : undefined}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium wrap-anywhere">
          <Marked text={hit.name} query={query} />
        </span>
        {place ? (
          <span className="block truncate text-label text-muted-foreground">{place}</span>
        ) : null}
      </span>
      {end ? <span className="shrink-0 text-label text-muted-foreground">{end}</span> : null}
    </>
  );
}

function Marked({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  );
}
