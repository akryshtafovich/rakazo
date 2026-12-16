import { artifactPreviewKind } from "@rakazo/contracts";
import { bestEffort } from "@rakazo/logging/best-effort";
import { cn } from "@rakazo/ui-web";
import { Code2, File, FileText } from "lucide-react";
import type { ComponentProps, ReactNode, Ref } from "react";
import { useEffect, useRef, useState } from "react";
import type { ArtifactTarget } from "../../lib/pages/artifact-open";
import { fetchArtifactBlob } from "../../lib/pages/artifact-open";
import { useNearViewport } from "../../lib/use-near-viewport";
import "./chat-clay.css";

/** A text file this small is read for its sheet; a larger one shows its kind instead. */
const SHEET_TEXT_MAX_BYTES = 64 * 1024;
/** More than a sheet can show. */
const SHEET_TEXT_MAX_LENGTH = 900;

/** The sheet of paper a bot hands over: the file's name over what is in it. */
export function Sheet({
  name,
  detail,
  label,
  picture = false,
  buttonRef,
  onOpen,
  children,
}: {
  name: string;
  detail?: string;
  label?: string;
  picture?: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
  onOpen: () => void;
  children: ReactNode;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      data-message-attachment
      data-testid="file-sheet"
      data-theme="light"
      aria-label={label}
      onClick={onOpen}
      className={cn("chat-sheet clay-sheet", picture && "chat-sheet-picture")}
    >
      <span className="chat-sheet-name" dir="auto">
        {name}
      </span>
      {detail ? <span className="chat-sheet-detail">{detail}</span> : null}
      <span className="chat-sheet-body">{children}</span>
    </button>
  );
}

/** A file's sheet: what is written in a small text file, the mark of its kind for anything else. */
export function FileSheet({
  target,
  artifactId,
  mimeType,
  size,
  ...sheet
}: Omit<ComponentProps<typeof Sheet>, "children" | "picture"> & FileSheetBodyProps) {
  return (
    <Sheet {...sheet}>
      <FileSheetBody target={target} artifactId={artifactId} mimeType={mimeType} size={size} />
    </Sheet>
  );
}

/** A file put down: its name on one line, with its picture where it has one. */
export function FileLine({
  name,
  detail,
  label,
  picture,
  buttonRef,
  onOpen,
  children,
}: {
  name: string;
  detail?: string;
  label?: string;
  picture?: string | null;
  buttonRef?: Ref<HTMLButtonElement>;
  onOpen: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="flex w-fit max-w-full items-center overflow-hidden rounded-[14px] border border-input bg-card text-foreground">
      <button
        ref={buttonRef}
        type="button"
        data-message-attachment
        aria-label={label}
        onClick={onOpen}
        className="flex min-h-11.5 min-w-0 flex-1 items-center gap-2.5 py-2 ps-2.5 pe-3.5 text-start hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        {picture ? (
          <img src={picture} alt="" className="size-8 shrink-0 rounded-md object-cover" />
        ) : (
          <span className="file-mark" aria-hidden="true" />
        )}
        <span className="min-w-0">
          <span className="block truncate text-body font-medium" dir="auto">
            {name}
          </span>
          {detail ? (
            <span className="block text-body-sm text-muted-foreground">{detail}</span>
          ) : null}
        </span>
      </button>
      {children}
    </div>
  );
}

type FileSheetBodyProps = {
  target: ArtifactTarget;
  artifactId: string;
  mimeType: string;
  size: number;
};

function FileSheetBody({ target, artifactId, mimeType, size }: FileSheetBodyProps) {
  const frame = useRef<HTMLSpanElement>(null);
  const near = useNearViewport(frame);
  const [text, setText] = useState<string>();
  const kind = artifactPreviewKind(mimeType);
  const readable = (kind === "markdown" || kind === "text") && size <= SHEET_TEXT_MAX_BYTES;
  const owner = JSON.stringify(target);
  useEffect(() => {
    if (!near || !readable) return;
    let cancelled = false;
    void bestEffort(
      "Read a file for its sheet",
      fetchArtifactBlob(JSON.parse(owner) as ArtifactTarget, artifactId).then(async (blob) => {
        const content = await blob.text();
        if (!cancelled) setText(content.slice(0, SHEET_TEXT_MAX_LENGTH));
      }),
    );
    return () => {
      cancelled = true;
    };
  }, [near, readable, owner, artifactId]);
  const Icon = kind === "html" ? Code2 : kind === "none" ? File : FileText;
  return (
    <span ref={frame} className="chat-sheet-text" dir="auto" aria-hidden="true">
      {text ? (
        kind === "markdown" ? (
          plainLines(text).map((line, index) =>
            line.heading ? <b key={index}>{line.text}</b> : <span key={index}>{line.text}</span>,
          )
        ) : (
          <code>{text}</code>
        )
      ) : (
        <Icon className="chat-sheet-kind" strokeWidth={1.5} />
      )}
    </span>
  );
}

/** Markdown as short lines: a sheet is too small for lists, tables and links of its own. */
function plainLines(markdown: string): { text: string; heading: boolean }[] {
  return markdown
    .split("\n")
    .map((line) => ({
      heading: /^#{1,6}\s/.test(line),
      text: line
        .replace(/^\s*(?:#{1,6}\s+|[-*+]\s+(?:\[[ x]\]\s+)?|>\s?)/i, "")
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/[*_`]{1,3}/g, "")
        .replace(/^\||\|$/g, "")
        .replaceAll("|", "  "),
    }))
    .filter((line) => line.text.trim() && !/^[\s:-]+$/.test(line.text));
}
