import { t } from "@lingui/core/macro";
import { artifactPreviewKind } from "@rakazo/contracts";
import { inferAttachmentMimeType } from "@rakazo/core";

/** What a file is to the person: it picks the glyph, the word and how a sheet previews it. */
export const FILE_KINDS = [
  "document",
  "table",
  "image",
  "code",
  "pdf",
  "page",
  "video",
  "other",
] as const;
export type FileKind = (typeof FILE_KINDS)[number];

const PROSE = /\.(txt|log|text)$/i;
const CODE =
  /\.(py|[cm]?[jt]sx?|json|sh|bash|zsh|rb|go|rs|c|h|cc|cpp|java|kt|swift|php|sql|css|scss|xml|ya?ml|toml|ini|conf|ipynb|lua|r|ps1|bat)$/i;
const VIDEO = /\.(mp4|m4v|mov|webm|mkv|avi)$/i;
const SPREADSHEET = /\.(csv|tsv|xlsx?|numbers|ods)$/i;

export function fileKind(
  name: string,
  mimeType: string | null = inferAttachmentMimeType(name),
): FileKind {
  if (SPREADSHEET.test(name) || mimeType?.startsWith("text/csv")) return "table";
  // A script or a config on a computer has no listed type.
  if (CODE.test(name)) return "code";
  if (PROSE.test(name)) return "document";
  if (VIDEO.test(name)) return "video";
  if (mimeType === null) return "other";
  const preview = artifactPreviewKind(mimeType);
  switch (preview) {
    case "markdown":
    case "text":
      return "document";
    case "html":
      return "page";
    case "image":
    case "pdf":
    case "video":
      return preview;
    default:
      return "other";
  }
}

export function fileKindLabel(kind: FileKind): string {
  switch (kind) {
    case "document":
      return t`Document`;
    case "table":
      return t`Table`;
    case "image":
      return t`Image`;
    case "code":
      return t`Code`;
    case "pdf":
      return t`PDF`;
    case "page":
      return t`Web page`;
    case "video":
      return t`Video`;
    case "other":
      return t`File`;
  }
}
