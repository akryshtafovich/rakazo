import { useLingui } from "@lingui/react/macro";
import type { ListedArtifact } from "@rakazo/contracts";
import { formatFileSize } from "@rakazo/core";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { formatRosterTime } from "../../shell/sidebar/sidebar-roster";
import type { ComputerFile } from "./computer-files";
import type { FileKind } from "./file-kind";
import { fileKind } from "./file-kind";
import { computerPath } from "./folders";
import { FileGlyph, FolderGlyph } from "./glyphs";

/** A long name loses its middle, so its ending and extension stay readable. */
export function MiddleCut({ name }: { name: string }) {
  if (name.length < 17) return <span className="truncate">{name}</span>;
  const from = name.length - 14;
  const word = name.slice(from, -6).search(/(?<=[-_\s])/);
  const cut = word >= 0 ? from + word : name.length - 10;
  return (
    <span className="flex min-w-0 whitespace-pre">
      <span className="truncate">{name.slice(0, cut)}</span>
      <span className="shrink-0">{name.slice(cut)}</span>
    </span>
  );
}

function Row({
  to,
  name,
  icon,
  open,
  onPath,
  replace,
  below,
  end,
}: {
  to: string;
  name: string;
  icon: ReactNode;
  /** This is the file being read. */
  open?: boolean;
  /** This folder leads to the column beside it. */
  onPath?: boolean;
  replace?: boolean;
  below?: string;
  end?: ReactNode;
}) {
  return (
    <Link
      to={to}
      replace={replace}
      title={name}
      data-drive-row={onPath === undefined ? "file" : "dir"}
      data-on-path={onPath || undefined}
      aria-current={open ? "true" : undefined}
      className={open ? "drive-row clay-fill" : "drive-row"}
    >
      {icon}
      <span className="min-w-0 flex-1">
        <MiddleCut name={name} />
        {below ? (
          <span className="block truncate text-label text-muted-foreground">{below}</span>
        ) : null}
      </span>
      {end}
    </Link>
  );
}

const END = "shrink-0 text-label text-muted-foreground tabular-nums";

export function SentRow({
  file,
  to,
  open,
  replace,
  from,
}: {
  file: ListedArtifact;
  to: string;
  open: boolean;
  replace: boolean;
  /** Who made it, where the list holds files of several bots. */
  from?: string;
}) {
  return (
    <Row
      to={to}
      name={file.name}
      icon={<FileGlyph kind={fileKind(file.name, file.mimeType)} />}
      open={open}
      replace={replace}
      below={from}
      end={
        <>
          {file.version > 1 ? <span className={END}>{`v${file.version}`}</span> : null}
          <span className={END}>{formatRosterTime(file.createdAt)}</span>
        </>
      }
    />
  );
}

export function ComputerRow({
  file,
  folder,
  shownPath,
  openFile,
}: {
  file: ComputerFile;
  folder: string;
  /** The deepest folder on screen. */
  shownPath: string;
  openFile: string | null;
}) {
  const { i18n } = useLingui();
  const to = computerPath(folder, file.kind, file.path);
  if (file.kind === "dir")
    return (
      <Row
        to={to}
        name={file.name}
        icon={<FolderGlyph />}
        onPath={shownPath === file.path || shownPath.startsWith(`${file.path}/`)}
        end={<ChevronRight aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />}
      />
    );
  return (
    <Row
      to={to}
      name={file.name}
      icon={<FileGlyph kind={fileKind(file.name)} />}
      open={openFile === file.path}
      replace={openFile !== null}
      end={<span className={END}>{formatFileSize(file.size, i18n.locale)}</span>}
    />
  );
}

export type ComputerSort = "name" | "desc" | "size" | "kind";

/** Folders stay above files in every order. */
export function sortComputerFiles(
  files: readonly ComputerFile[],
  sort: ComputerSort,
): readonly ComputerFile[] {
  if (sort === "name") return files;
  const kindOrder = (file: ComputerFile): FileKind => fileKind(file.name);
  return files.toSorted((a, b) => {
    if (a.kind !== b.kind) return a.kind === "dir" ? -1 : 1;
    if (sort === "desc") return b.name.localeCompare(a.name, undefined, { numeric: true });
    if (sort === "size") return b.size - a.size;
    return kindOrder(a).localeCompare(kindOrder(b));
  });
}
