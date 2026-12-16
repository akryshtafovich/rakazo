import { useLingui } from "@lingui/react/macro";
import type { ListedArtifact } from "@rakazo/contracts";
import { artifactPreviewKind } from "@rakazo/contracts";
import { formatFileSize } from "@rakazo/core";
import { cn } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useRef } from "react";
import { Link } from "react-router-dom";
import { decodeArtifactBase64 } from "../../../lib/pages/artifact-open";
import { useSpaceQueries } from "../../../lib/query/query";
import { useNearViewport } from "../../../lib/use-near-viewport";
import { formatRosterTime } from "../../shell/sidebar/sidebar-roster";
import type { ComputerFile } from "./computer-files";
import { parseCsv } from "./csv";
import type { FileKind } from "./file-kind";
import { fileKind } from "./file-kind";
import { FileGlyph } from "./glyphs";

/** Larger files show their type instead, so a wall of sheets never downloads them. */
const MAX_TEXT_BYTES = 256 * 1024;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
/** Enough text to fill the tallest sheet. */
const EXCERPT_BASE64 = 3200;
const THUMBNAIL_WIDTH = 480;

type SheetPreview = { text: string } | { image: string } | null;

function canPreview(file: ListedArtifact): boolean {
  const kind = artifactPreviewKind(file.mimeType);
  if (kind === "image") return file.size <= MAX_IMAGE_BYTES;
  return (kind === "markdown" || kind === "text") && file.size <= MAX_TEXT_BYTES;
}

/** A small copy, so keeping a wall of pictures does not keep their full files. */
async function thumbnail(bytes: Uint8Array, mimeType: string): Promise<string> {
  const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, THUMBNAIL_WIDTH / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.82);
}

/** The top of a sent file, read once it nears the screen and kept for that version. */
function useSheetPreview(file: ListedArtifact, near: boolean): SheetPreview {
  const queries = useSpaceQueries();
  const { artifacts } = queries;
  return (
    useQuery({
      queryKey: [...artifacts.getById.key(), "sheet", file.id, file.version],
      enabled: near && canPreview(file),
      staleTime: Number.POSITIVE_INFINITY,
      refetchOnMount: false,
      queryFn: async ({ signal }): Promise<SheetPreview> => {
        // A listed id names the file's first version.
        const newest =
          file.versionCount > 1
            ? (await artifacts.listVersions.call({ familyId: file.id }, { signal }))[0]
            : undefined;
        const { contentBase64, mimeType } = await artifacts.getById.call(
          { artifactId: newest?.id ?? file.id },
          { signal },
        );
        // A drawing scales by itself, and browsers do not make a bitmap of one.
        if (mimeType.startsWith("image/svg"))
          return { image: `data:image/svg+xml;base64,${contentBase64}` };
        if (artifactPreviewKind(mimeType) === "image")
          return { image: await thumbnail(decodeArtifactBase64(contentBase64), mimeType) };
        const start = decodeArtifactBase64(contentBase64.slice(0, EXCERPT_BASE64));
        // The cut can fall inside a character.
        return { text: new TextDecoder().decode(start).replace(/�+$/, "") };
      },
    }).data ?? null
  );
}

/** One file as a sheet of paper: its name, when it came or its size, and the top of it. */
export function FileSheet({
  file,
  to,
  className,
  children,
}: {
  file: ListedArtifact | ComputerFile;
  to: string;
  className?: string;
  children?: ReactNode;
}) {
  const { i18n } = useLingui();
  const sent = "createdAt" in file;
  return (
    <Link to={to} title={file.name} className={cn("clay-sheet drive-sheet", className)}>
      <span className="drive-sheet-name">{file.name}</span>
      <span className="drive-sheet-when">
        {sent ? formatRosterTime(file.createdAt) : formatFileSize(file.size, i18n.locale)}
      </span>
      {sent ? <SentPreview file={file} /> : <SheetGlyph kind={fileKind(file.name)} />}
      {children}
    </Link>
  );
}

function SheetGlyph({ kind }: { kind: FileKind }) {
  return (
    <span className="drive-sheet-glyph">
      <FileGlyph kind={kind} />
    </span>
  );
}

function SentPreview({ file }: { file: ListedArtifact }) {
  const ref = useRef<HTMLSpanElement>(null);
  const preview = useSheetPreview(file, useNearViewport(ref));
  const kind = fileKind(file.name, file.mimeType);
  return (
    <span ref={ref} aria-hidden="true" className="drive-sheet-body">
      {preview === null ? (
        <SheetGlyph kind={kind} />
      ) : "image" in preview ? (
        <img src={preview.image} alt="" />
      ) : kind === "table" ? (
        <TableExcerpt text={preview.text} />
      ) : kind === "code" ? (
        <span className="drive-sheet-code">{preview.text}</span>
      ) : (
        <ProseExcerpt text={preview.text} />
      )}
    </span>
  );
}

const EXCERPT_LINES = 24;

/** Markdown with its marks taken off; a heading stays bold. */
function ProseExcerpt({ text }: { text: string }) {
  const lines = text
    .split("\n")
    .filter((line) => line.trim() && !/^\|[-|: ]+$/.test(line) && !/^(-{3,}|```)/.test(line))
    .slice(0, EXCERPT_LINES);
  return lines.map((line, index) => {
    const heading = /^#{1,6} /.test(line);
    const plain = line
      .replace(/^#{1,6} |^> /, "")
      .replace(/\*\*|__|`/g, "")
      .replace(/^\|\s*|\s*\|$/g, "")
      .replace(/\s*\|\s*/g, "  ");
    return (
      <span key={index} data-heading={heading || undefined} className="drive-sheet-line">
        {plain}
      </span>
    );
  });
}

/** The first two columns and the last, which is what fits. */
function TableExcerpt({ text }: { text: string }) {
  const rows = parseCsv(text).slice(0, EXCERPT_LINES);
  const last = (rows[0]?.length ?? 1) - 1;
  const columns = last > 2 ? [0, 1, last] : Array.from({ length: last + 1 }, (_, at) => at);
  return rows.map((row, index) => (
    <span key={index} data-heading={index === 0 || undefined} className="drive-sheet-row">
      {columns.map((column) => (
        <span key={column}>{row[column]}</span>
      ))}
    </span>
  ));
}
