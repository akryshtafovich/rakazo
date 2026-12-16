import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ListedArtifact } from "@rakazo/contracts";
import type { ArtifactDateFilter } from "@rakazo/core";
import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  Empty,
  EmptyTitle,
  Input,
  OptionSelect,
  SectionHeading,
  Spinner,
} from "@rakazo/ui-web";
import { ListFilter } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { IconTooltip } from "../../../components/IconTooltip";
import { Notice } from "../../../components/Notice";
import { errorText } from "../../../lib/query/user-error";
import type { ComputerFile } from "./computer-files";
import { useComputerFiles } from "./computer-files";
import type { FileFilters, SentFiles } from "./drive-data";
import { FILE_KINDS, fileKindLabel } from "./file-kind";
import type { ComputerSort } from "./file-rows";
import { ComputerRow, SentRow, sortComputerFiles } from "./file-rows";
import { drivePath, nameOf, SENT } from "./folders";

/** A short list needs no filter over it. */
const FILTER_FROM = 12;
const NEWEST_SHOWN = 4;
const MIN_WIDTH = 220;
const MAX_WIDTH = 520;

/** One column of the browser, as wide as its edge was dragged. */
function Column({
  title,
  face,
  count,
  tools,
  children,
  last,
}: {
  title: string;
  face?: ReactNode;
  count?: number;
  tools?: ReactNode;
  children: ReactNode;
  last: boolean;
}) {
  const [width, setWidth] = useState<number | null>(null);
  return (
    <section
      aria-label={title}
      data-drive-column=""
      className="drive-column"
      style={width === null ? undefined : { width }}
    >
      <header className="drive-column-head">
        {face}
        <div className="min-w-0">
          {last ? <h1>{title}</h1> : <SectionHeading as="h2">{title}</SectionHeading>}
          {count === undefined ? null : (
            <p className="text-body-sm text-muted-foreground">
              <Plural value={count} one="# file" other="# files" />
            </p>
          )}
        </div>
      </header>
      {tools}
      <div className="drive-rows">{children}</div>
      <div
        aria-hidden="true"
        className="drive-grip"
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={(event) => {
          const column = event.currentTarget.parentElement;
          if (!column || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const { left, right } = column.getBoundingClientRect();
          const wanted =
            getComputedStyle(column).direction === "rtl"
              ? right - event.clientX
              : event.clientX - left;
          setWidth(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, wanted)));
        }}
        onDoubleClick={() => setWidth(null)}
      />
    </section>
  );
}

function NameFilter({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const { t } = useLingui();
  return (
    <Input
      data-drive-filter=""
      aria-label={label}
      placeholder={t`Filter`}
      autoComplete="off"
      className="flex-1 bg-card"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !value || event.nativeEvent.isComposing) return;
        event.preventDefault();
        onChange("");
      }}
    />
  );
}

function SortSelect({
  value,
  onChange,
}: {
  value: ComputerSort;
  onChange: (value: ComputerSort) => void;
}) {
  const { t } = useLingui();
  return (
    <OptionSelect
      aria-label={t`Sort computer files`}
      className="w-26 bg-card"
      value={value}
      onValueChange={onChange}
      options={[
        { value: "name", label: t`A to Z` },
        { value: "desc", label: t`Z to A` },
        { value: "size", label: t`Largest` },
        { value: "kind", label: t`By type` },
      ]}
    />
  );
}

/** When a file was sent and who made it: the narrowing a list needs now and then. */
function SentFilterMenu({
  filters,
  onChange,
  active,
}: {
  filters: FileFilters;
  onChange: (next: Partial<FileFilters>) => void;
  active: boolean;
}) {
  const { t } = useLingui();
  const dates: [ArtifactDateFilter, string][] = [
    ["all", t`All time`],
    ["today", t`Today`],
    ["week", t`This week`],
    ["month", t`This month`],
  ];
  const makers: [FileFilters["maker"], string][] = [
    ["all", t`All files`],
    ["bots", t`Made by bots`],
  ];
  return (
    <DropdownMenu>
      <IconTooltip label={t`Filter sent files`}>
        <DropdownMenuTrigger
          render={
            <Button
              variant={active ? "secondary" : "ghost"}
              size="icon"
              aria-label={t`Filter sent files`}
              aria-pressed={active}
            >
              <ListFilter />
            </Button>
          }
        />
      </IconTooltip>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <Trans>Sent</Trans>
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={filters.date}
            onValueChange={(date: ArtifactDateFilter) => onChange({ date })}
          >
            {dates.map(([value, label]) => (
              <DropdownMenuRadioItem key={value} value={value}>
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <Trans>Made by</Trans>
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={filters.maker}
            onValueChange={(maker: FileFilters["maker"]) => onChange({ maker })}
          >
            {makers.map(([value, label]) => (
              <DropdownMenuRadioItem key={value} value={value}>
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Marks where a list moves on to an older day, week or month. */
function dayGroups(
  files: readonly ListedArtifact[],
  today: Date,
  label: { today: string; yesterday: string; week: string; month: (at: Date) => string },
): { name: string; files: ListedArtifact[] }[] {
  const start = new Date(today);
  start.setHours(0, 0, 0, 0);
  const daysAgo = (days: number) => new Date(start).setDate(start.getDate() - days);
  const groups: { name: string; files: ListedArtifact[] }[] = [];
  for (const file of files) {
    const at = new Date(file.createdAt);
    const name =
      at.getTime() >= start.getTime()
        ? label.today
        : at.getTime() >= daysAgo(1)
          ? label.yesterday
          : at.getTime() >= daysAgo(6)
            ? label.week
            : label.month(at);
    const group = groups.at(-1);
    if (group?.name === name) group.files.push(file);
    else groups.push({ name, files: [file] });
  }
  return groups;
}

/** The first column: what was sent in chat, then what a bot keeps on its computer. */
export function FolderColumn({
  folder,
  title,
  face,
  fileCount,
  sent,
  filters,
  onFilters,
  onClearFilters,
  filtered,
  botId,
  asleep,
  today,
  nameOfBot,
  openArtifact,
  openFile,
  shownPath,
  last,
}: {
  folder: string;
  title: string;
  face?: ReactNode;
  /** How many files the folder holds, when its list is one of them. */
  fileCount: number;
  sent: SentFiles;
  filters: FileFilters;
  onFilters: (next: Partial<FileFilters>) => void;
  onClearFilters: () => void;
  filtered: boolean;
  /** Set when a bot's computer belongs to this folder. */
  botId: string | null;
  asleep: boolean;
  today: Date;
  nameOfBot: (botId: string | null) => string | undefined;
  openArtifact: string | null;
  openFile: string | null;
  shownPath: string;
  last: boolean;
}) {
  const { t, i18n } = useLingui();
  const everyone = folder === SENT;
  const computer = useComputerFiles(botId, "");
  const [sort, setSort] = useState<ComputerSort>("name");
  const [showAll, setShowAll] = useState(false);
  const query = filters.query.trim().toLowerCase();
  // Files on a computer carry no date, maker or type to narrow by.
  const computerFiles =
    filters.date === "all"
      ? sortComputerFiles(
          computer.files.filter((file) => file.name.toLowerCase().includes(query)),
          sort,
        )
      : [];
  const files = sent.files ?? [];
  const folded = botId !== null && !showAll && !filtered && fileCount > NEWEST_SHOWN + 1;
  const shown = folded
    ? files.filter((file, index) => index < NEWEST_SHOWN || file.id === openArtifact)
    : files;
  const loading = sent.files === null && !sent.error;
  const empty =
    !loading &&
    !computer.loading &&
    !sent.error &&
    !computer.error &&
    !sent.hasMore &&
    files.length === 0 &&
    computerFiles.length === 0;
  const groups = everyone
    ? dayGroups(shown, today, {
        today: t`Today`,
        yesterday: t`Yesterday`,
        week: t`Earlier this week`,
        month: (at) => i18n.date(at, { month: "long", year: "numeric" }),
      })
    : shown.length
      ? [{ name: t`Sent in chat`, files: shown }]
      : [];
  const hasTools = everyone || filtered || fileCount + computer.files.length > FILTER_FROM;
  return (
    <Column
      title={title}
      face={face}
      count={everyone && !filtered ? fileCount : undefined}
      last={last}
      tools={
        hasTools ? (
          <div className="drive-tools">
            <NameFilter
              label={t`Filter files`}
              value={filters.query}
              onChange={(value) => onFilters({ query: value })}
            />
            {everyone ? (
              <OptionSelect
                aria-label={t`File type`}
                className="w-26 bg-card"
                value={filters.kind}
                onValueChange={(kind) => onFilters({ kind })}
                options={[
                  { value: "all", label: t`All types` },
                  ...FILE_KINDS.map((kind) => ({ value: kind, label: fileKindLabel(kind) })),
                ]}
              />
            ) : computer.files.length ? (
              <SortSelect value={sort} onChange={setSort} />
            ) : null}
            <SentFilterMenu
              filters={filters}
              onChange={onFilters}
              active={filters.date !== "all" || filters.maker !== (everyone ? "bots" : "all")}
            />
          </div>
        ) : null
      }
    >
      {sent.error ? (
        <Notice tone="error" className="m-2">
          {errorText(sent.error, t`Could not load files.`)}
        </Notice>
      ) : null}
      {groups.map((group) => (
        <section key={group.name} aria-label={group.name}>
          <p className="drive-group">{group.name}</p>
          {group.files.map((file) => (
            <SentRow
              key={file.id}
              file={file}
              to={drivePath(folder, file.id)}
              open={file.id === openArtifact}
              replace={openArtifact !== null || openFile !== null}
              from={botId === null ? nameOfBot(file.botId) : undefined}
            />
          ))}
        </section>
      ))}
      {folded ? (
        <Button variant="text" className="mx-2.5" onClick={() => setShowAll(true)}>
          <Trans>Show all {fileCount}</Trans>
        </Button>
      ) : sent.hasMore ? (
        <div className="flex flex-col items-center gap-1 p-2 text-body-sm text-muted-foreground">
          {files.length === 0 && !sent.loadingMore ? (
            <Trans>No matching files on this page.</Trans>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            disabled={sent.loadingMore}
            onClick={sent.loadMore}
            aria-label={t`Load more`}
          >
            {sent.loadingMore ? <Spinner aria-label={t`Loading…`} /> : null}
            <Trans>Load more</Trans>
          </Button>
        </div>
      ) : null}
      {computer.error ? (
        <Notice tone="error" className="m-2">
          {errorText(computer.error, t`Could not load the files on this bot's computer.`)}
        </Notice>
      ) : null}
      {computerFiles.length ? (
        <section aria-label={t`On its computer`}>
          <p className="drive-group">
            <Trans>On its computer</Trans>
            {asleep ? (
              <span>
                <Trans>Asleep</Trans>
              </span>
            ) : null}
          </p>
          {computerFiles.map((file) => (
            <ComputerRow
              key={file.path}
              file={file}
              folder={folder}
              shownPath={shownPath}
              openFile={openFile}
            />
          ))}
        </section>
      ) : null}
      {loading || computer.loading ? (
        <div className="grid place-items-center p-6">
          <Spinner aria-label={t`Loading…`} />
        </div>
      ) : null}
      {empty ? (
        <Empty className="flex-none">
          <EmptyTitle>
            {filtered ? <Trans>No matching files</Trans> : <Trans>No files yet</Trans>}
          </EmptyTitle>
          {filtered ? (
            <Button variant="outline" size="sm" onClick={onClearFilters}>
              <Trans>Clear filters</Trans>
            </Button>
          ) : null}
        </Empty>
      ) : null}
    </Column>
  );
}

/** A folder on a bot's computer. */
export function ComputerColumn({
  botId,
  folder,
  path,
  openFile,
  shownPath,
  last,
  onShown,
}: {
  botId: string;
  folder: string;
  path: string;
  openFile: string | null;
  shownPath: string;
  last: boolean;
  /** Called with the column once its files are on screen. */
  onShown: (column: HTMLElement) => void;
}) {
  const { t } = useLingui();
  const { files, loading, error } = useComputerFiles(botId, path);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ComputerSort>("name");
  const needle = query.trim().toLowerCase();
  const shown: readonly ComputerFile[] = sortComputerFiles(
    files.filter((file) => file.name.toLowerCase().includes(needle)),
    sort,
  );
  const body = useRef<HTMLDivElement>(null);
  const ready = last && !loading;
  useEffect(() => {
    const column = body.current?.closest<HTMLElement>("[data-drive-column]");
    if (ready && column) onShown(column);
  }, [ready]);
  return (
    <Column
      title={nameOf(path)}
      last={last}
      tools={
        files.length > FILTER_FROM ? (
          <div className="drive-tools">
            <NameFilter label={t`Filter files`} value={query} onChange={setQuery} />
            <SortSelect value={sort} onChange={setSort} />
          </div>
        ) : null
      }
    >
      <div ref={body} className={cn("flex flex-col gap-px", !loading && "pt-1")}>
        {error ? (
          <Notice tone="error" className="m-2">
            {errorText(error, t`Could not load the files on this bot's computer.`)}
          </Notice>
        ) : null}
        {shown.map((file) => (
          <ComputerRow
            key={file.path}
            file={file}
            folder={folder}
            shownPath={shownPath}
            openFile={openFile}
          />
        ))}
        {loading ? (
          <div className="grid place-items-center p-6">
            <Spinner aria-label={t`Loading…`} />
          </div>
        ) : !error && shown.length === 0 ? (
          <p className="px-2.5 py-3 text-body text-muted-foreground">
            {files.length ? <Trans>No matching files</Trans> : <Trans>This folder is empty.</Trans>}
          </p>
        ) : null}
      </div>
    </Column>
  );
}
