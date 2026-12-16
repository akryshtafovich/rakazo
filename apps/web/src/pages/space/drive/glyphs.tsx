import { cn } from "@rakazo/ui-web";
import type { ReactNode } from "react";
import type { FileKind } from "./file-kind";

const MARKS: Record<FileKind, ReactNode> = {
  document: <path d="M6 11h12M6 15h12M6 19h7" />,
  table: <path d="M5.5 11h13v9h-13zM5.5 15.5h13M11 11v9" />,
  image: (
    <>
      <path d="m5 20 5-6 3.5 4 2-2 3 4z" fill="currentColor" />
      <circle cx="15.5" cy="11.5" r="1.6" fill="currentColor" />
    </>
  ),
  code: <path d="m9.5 12-3 3.5 3 3.5M14.5 12l3 3.5-3 3.5" />,
  pdf: (
    <>
      <path d="M6 19.5h12" strokeWidth="3" />
      <path d="M6 11h12M6 14.5h8" />
    </>
  ),
  page: <path d="M5.5 11h13v9h-13zM5.5 14h13M8 17h5" />,
  video: <path d="m9.5 11.5 6.5 4-6.5 4z" fill="currentColor" />,
  other: <path d="M12 10v2M12 14v2M12 18v2" />,
};

/** A small sheet with a mark for what is on it. */
export function FileGlyph({ kind, className }: { kind: FileKind; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 28"
      data-kind={kind}
      className={cn("drive-file-glyph", className)}
    >
      <path
        className="drive-file-sheet"
        d="M2 5a3.5 3.5 0 0 1 3.5-3.5H15L22 8.5V23a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 2 23z"
      />
      <path className="drive-file-fold" d="M15 1.5V6a2.5 2.5 0 0 0 2.5 2.5H22z" />
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {MARKS[kind]}
      </g>
    </svg>
  );
}

/** A folder in the color of the bot around it (`clayVars`), gray where no bot is. */
export function FolderGlyph({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 26 24" className={cn("drive-folder-glyph", className)}>
      <path
        className="drive-folder-back"
        d="M2 5.5A3 3 0 0 1 5 2.5h5l2.5 3H21a3 3 0 0 1 3 3V19H2z"
      />
      <rect className="drive-file-sheet" x="5" y="6" width="16" height="9" rx="1.5" />
      <rect className="drive-folder-front" x="1" y="9" width="24" height="13" rx="3.5" />
    </svg>
  );
}
