import { Trans, useLingui } from "@lingui/react/macro";
import { artifactPreviewKind } from "@rakazo/contracts";
import { formatFileSize, inferAttachmentMimeType } from "@rakazo/core";
import { Button, buttonVariants } from "@rakazo/ui-web";
import { skipToken, useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { IconTooltip } from "../../../components/IconTooltip";
import { decodeArtifactBase64, downloadArtifactBytes } from "../../../lib/pages/artifact-open";
import { useSave, useSpaceQueries } from "../../../lib/query/query";
import { errorText } from "../../../lib/query/user-error";
import { DetailsHeading, FileIcon, FileSheet } from "./details";
import type { DriveItem } from "./drive-items";
import type { FilePreviewState } from "./file-preview";
import { FilePreviewPane, FileThumbnail, hasThumbnail } from "./file-preview";
import { FolderIcon } from "./folder-icon";
import { computerPath } from "./folders";

export type ComputerFile = { path: string; name: string; kind: "file" | "dir"; size: number };

const PLAIN_TEXT = "text/plain";
const UNKNOWN_TYPE = "application/octet-stream";

function nameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** Scripts and configs have no listed type; anything that reads as text is shown as text. */
function mimeTypeOf(name: string, bytes: Uint8Array): string {
  const known = inferAttachmentMimeType(name);
  if (known) return known;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return text.includes("\0") ? UNKNOWN_TYPE : PLAIN_TEXT;
  } catch {
    return UNKNOWN_TYPE;
  }
}

function typeLabel(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1, dot + 6).toUpperCase() : "";
}

/** What a bot keeps in one folder of its computer, folders first; hidden entries stay hidden. */
export function useComputerFiles(botId: string | null, path: string) {
  const queries = useSpaceQueries();
  const query = useQuery(
    queries.computer.files.queryOptions({
      // An empty path is the bot's own folder; "/" is the whole computer, which bots may share.
      input: botId ? { botId, path } : skipToken,
    }),
  );
  const files = useMemo(
    () =>
      query.data
        ?.map((entry): ComputerFile => ({ ...entry, name: nameOf(entry.path) }))
        .filter((entry) => !entry.name.startsWith("."))
        .sort((a, b) =>
          a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "dir" ? -1 : 1,
        ) ?? [],
    [query.data],
  );
  return { files, loading: query.isLoading, error: query.error };
}

export function computerItem(
  file: ComputerFile,
  folder: string,
  color: string | null,
  locale: string,
): DriveItem {
  return {
    id: `computer:${file.path}`,
    name: file.name,
    detail: file.kind === "dir" ? "" : formatFileSize(file.size, locale),
    to: computerPath(folder, file.kind, file.path),
    icon: (view) =>
      file.kind === "dir" ? (
        <FolderIcon color={color} plain className={view === "grid" ? "w-23" : "w-7.5"} />
      ) : view === "grid" ? (
        <FileSheet label={typeLabel(file.name)} />
      ) : (
        <FileIcon mimeType={inferAttachmentMimeType(file.name) ?? PLAIN_TEXT} />
      ),
  };
}

function useComputerFile(botId: string, path: string | null) {
  const queries = useSpaceQueries();
  const query = useQuery(
    queries.computer.downloadFile.queryOptions({ input: path ? { botId, path } : skipToken }),
  );
  const bytes = useMemo(
    () => (query.data ? decodeArtifactBase64(query.data.contentBase64) : null),
    [query.data],
  );
  return { bytes, error: query.error };
}

export function ComputerFileDetails({
  botId,
  file,
  to,
}: {
  botId: string;
  file: ComputerFile;
  to: string;
}) {
  const { t, i18n } = useLingui();
  const previews = hasThumbnail({
    size: file.size,
    mimeType: inferAttachmentMimeType(file.name) ?? PLAIN_TEXT,
  });
  const { bytes } = useComputerFile(botId, previews ? file.path : null);
  const mimeType = bytes ? mimeTypeOf(file.name, bytes) : UNKNOWN_TYPE;
  const download = useSave({
    save: ({ path }: ComputerFile, rpc) => rpc.computer.downloadFile({ botId, path }),
    failed: t`Could not download this file.`,
    onSaved: (saved) => {
      const content = decodeArtifactBase64(saved.contentBase64);
      downloadArtifactBytes(nameOf(saved.path), mimeTypeOf(saved.path, content), content);
    },
  });
  return (
    <>
      <DetailsHeading
        icon={
          bytes && artifactPreviewKind(mimeType) !== "none" ? (
            <FileThumbnail file={{ name: file.name, mimeType }} bytes={bytes} />
          ) : (
            <FileSheet label={typeLabel(file.name)} large />
          )
        }
        name={file.name}
        detail={formatFileSize(file.size, i18n.locale)}
      />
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
      </div>
    </>
  );
}

export function ComputerFilePane({
  botId,
  path,
  onEscape,
}: {
  botId: string;
  path: string;
  onEscape: () => void;
}) {
  const { t } = useLingui();
  const { bytes, error } = useComputerFile(botId, path);
  const name = nameOf(path);
  const state: FilePreviewState = bytes
    ? { status: "ready", file: { name, mimeType: mimeTypeOf(name, bytes) }, bytes }
    : error
      ? { status: "error", message: errorText(error, t`Could not open this file.`) }
      : { status: "loading" };
  return <FilePreviewPane state={state} onEscape={onEscape} />;
}
