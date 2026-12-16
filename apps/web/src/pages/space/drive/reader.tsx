import { Trans, useLingui } from "@lingui/react/macro";
import type { Bot, ListedArtifact } from "@rakazo/contracts";
import { artifactPreviewKind } from "@rakazo/contracts";
import { formatFileSize, inferAttachmentMimeType } from "@rakazo/core";
import {
  Button,
  buttonVariants,
  CopyTextFallback,
  cn,
  OptionSelect,
  SectionHeading,
  Spinner,
} from "@rakazo/ui-web";
import { skipToken, useQuery } from "@tanstack/react-query";
import { Check, Copy, Download, Maximize2, Minimize2, Trash2, X } from "lucide-react";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { IconTooltip } from "../../../components/IconTooltip";
import { Notice } from "../../../components/Notice";
import { useCopyText } from "../../../lib/copy-text";
import { formatRelativeTime } from "../../../lib/locale/relative-time";
import { decodeArtifactBase64, downloadArtifactBytes } from "../../../lib/pages/artifact-open";
import { selectFilePreviewContents } from "../../../lib/pages/file-preview-selection";
import { useSave, useSpaceQueries } from "../../../lib/query/query";
import { errorText } from "../../../lib/query/user-error";
import { Holder } from "./bot-face";
import { mimeTypeOf, useComputerFile, useComputerFiles } from "./computer-files";
import { fileKind, fileKindLabel } from "./file-kind";
import type { PreviewFile } from "./file-preview";
import { FilePreview, NoPreview } from "./file-preview";
import { nameOf, parentPath } from "./folders";

/** Walking a list with the arrow keys opens every file, so bigger ones wait for a press. */
const READ_AT_ONCE_BYTES = 20 * 1024 * 1024;
/** A file of no known type may be text, which only its contents tell. */
const READ_UNKNOWN_BYTES = 1024 * 1024;

type ReaderFile = { name: string; mimeType: string | null; size: number | null };

/** Whether opening a file reads it: at once, after a press, or only to download it. */
function readPlan({ mimeType, size }: ReaderFile): "read" | "ask" | "none" {
  if (mimeType && artifactPreviewKind(mimeType) === "none") return "none";
  if (size === null) return "read";
  if (!mimeType) return size <= READ_UNKNOWN_BYTES ? "read" : "none";
  return size <= READ_AT_ONCE_BYTES ? "read" : "ask";
}

/** What an open file needs from the page around it. */
type ReaderFrame = {
  bot: Bot | undefined;
  asleep: boolean;
  closeTo: string;
  maximized: boolean;
  onToggleMaximize: () => void;
  onEscape: () => void;
};

export function SentReader({
  artifactId,
  listed,
  onRequestDelete,
  ...frame
}: ReaderFrame & {
  artifactId: string;
  /** The file as the open list shows it; a link can open one the list has not reached. */
  listed: ListedArtifact | undefined;
  onRequestDelete: (file: ListedArtifact) => void;
}) {
  const { t, i18n } = useLingui();
  const queries = useSpaceQueries();
  const versionsQuery = useQuery(
    queries.artifacts.listVersions.queryOptions({ input: { familyId: artifactId } }),
  );
  const versions = versionsQuery.data;
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const versionId =
    pickedId ?? versions?.[0]?.id ?? (versions || versionsQuery.isError ? artifactId : null);
  const version = versions?.find((entry) => entry.id === versionId);
  const newest = versions?.[0];
  const file =
    listed ?? (newest && { ...newest, id: artifactId, versionCount: versions?.length ?? 1 });
  const shown = version ?? file;
  const plan = shown ? readPlan(shown) : "read";
  const content = useQuery(
    queries.artifacts.getById.queryOptions({
      input:
        versionId && (plan === "read" || (plan === "ask" && asked))
          ? { artifactId: versionId }
          : skipToken,
    }),
  );
  const bytes = useMemo(
    () => (content.data ? decodeArtifactBase64(content.data.contentBase64) : null),
    [content.data],
  );
  const download = useSave({
    save: (id: string, rpc) => rpc.artifacts.getById({ artifactId: id }),
    failed: t`Could not download this file.`,
    onSaved: (saved) =>
      downloadArtifactBytes(saved.name, saved.mimeType, decodeArtifactBase64(saved.contentBase64)),
  });
  // An upload is kept in the bot's folder too, but the bot did not make it.
  const maker = file?.runId ? frame.bot : undefined;
  return (
    <Reader
      {...frame}
      file={shown ?? content.data ?? null}
      bytes={bytes}
      failure={content.error ? errorText(content.error, t`Could not load this artifact.`) : null}
      onRead={plan === "ask" && !asked ? () => setAsked(true) : null}
      downloading={download.pending}
      onDownload={() => versionId && download.run(versionId)}
      note={file?.description ?? null}
      saidByBot={maker !== undefined}
      facts={[
        maker ? t`From ${maker.name}` : null,
        shown
          ? i18n.date(new Date(shown.createdAt), { dateStyle: "medium", timeStyle: "short" })
          : null,
      ]}
      actions={
        <>
          {versions && versions.length > 1 && versionId ? (
            <OptionSelect
              aria-label={t`Version`}
              className="w-auto shrink-0 text-body-sm"
              value={versionId}
              options={versions.map((entry) => ({
                value: entry.id,
                label: `v${entry.version} (${formatRelativeTime(entry.createdAt)})`,
              }))}
              onValueChange={setPickedId}
            />
          ) : null}
          {file ? (
            <IconTooltip label={t`Delete`}>
              <Button
                variant="destructive-ghost"
                size="icon-lg"
                aria-label={t`Delete ${file.name}`}
                onClick={() => onRequestDelete(file)}
              >
                <Trash2 />
              </Button>
            </IconTooltip>
          ) : null}
        </>
      }
    />
  );
}

export function ComputerReader({
  botId,
  path,
  ...frame
}: ReaderFrame & { botId: string; path: string }) {
  const { t } = useLingui();
  const name = nameOf(path);
  const folder = useComputerFiles(botId, parentPath(path));
  const size = folder.files.find((entry) => entry.path === path)?.size ?? null;
  const [asked, setAsked] = useState(false);
  const file: ReaderFile = { name, mimeType: inferAttachmentMimeType(name), size };
  const plan = readPlan(file);
  const reads = !folder.loading && (plan === "read" || (plan === "ask" && asked));
  const { bytes, error } = useComputerFile(botId, reads ? path : null);
  const download = useSave({
    save: (_input: undefined, rpc) => rpc.computer.downloadFile({ botId, path }),
    failed: t`Could not download this file.`,
    onSaved: (saved) => {
      const content = decodeArtifactBase64(saved.contentBase64);
      downloadArtifactBytes(name, mimeTypeOf(name, content), content);
    },
  });
  const botName = frame.bot?.name;
  return (
    <Reader
      {...frame}
      file={bytes ? { ...file, mimeType: mimeTypeOf(name, bytes) } : file}
      bytes={bytes}
      failure={error ? errorText(error, t`Could not open this file.`) : null}
      onRead={plan === "ask" && !asked ? () => setAsked(true) : null}
      downloading={download.pending}
      onDownload={() => download.run(undefined)}
      note={null}
      saidByBot={false}
      facts={[botName ? t`On ${botName}'s computer` : null]}
    />
  );
}

/** An open file: its name and actions, the bot that holds it, and the file on a sheet. */
function Reader({
  file,
  bytes,
  failure,
  onRead,
  downloading,
  onDownload,
  note,
  saidByBot,
  facts,
  actions,
  bot,
  asleep,
  closeTo,
  maximized,
  onToggleMaximize,
  onEscape,
}: ReaderFrame & {
  file: ReaderFile | null;
  bytes: Uint8Array | null;
  failure: string | null;
  /** Set while the file waits for a press before it is read. */
  onRead: (() => void) | null;
  downloading: boolean;
  onDownload: () => void;
  note: string | null;
  saidByBot: boolean;
  facts: (string | null)[];
  actions?: ReactNode;
}) {
  const { t, i18n } = useLingui();
  const [copied, copy, copyFailed, resetCopy, copyFailedText] = useCopyText();
  const ready: PreviewFile | null =
    file?.mimeType && bytes ? { name: file.name, mimeType: file.mimeType } : null;
  const name = file?.name ?? "";
  const copies =
    ready && bytes && ["markdown", "text"].includes(artifactPreviewKind(ready.mimeType));
  const details = file
    ? [
        fileKindLabel(fileKind(file.name, file.mimeType)),
        file.size === null ? null : formatFileSize(file.size, i18n.locale),
        ...facts,
      ].filter((fact) => fact !== null)
    : [];
  return (
    <section
      aria-label={name || t`Preview`}
      onKeyDown={(event) =>
        selectFilePreviewContents(
          event,
          event.currentTarget.querySelector("[data-file-preview-body]"),
        )
      }
      className="drive-reader"
    >
      <header className="drive-reader-head">
        <div className="min-w-0 flex-1 basis-60">
          <SectionHeading as="h2" className="drive-reader-name">
            {name}
          </SectionHeading>
          <p className="flex flex-wrap gap-x-3 text-body-sm text-muted-foreground">
            {details.map((fact) => (
              <span key={fact}>{fact}</span>
            ))}
          </p>
        </div>
        <div className="ms-auto flex items-center gap-1">
          {actions}
          {copies ? (
            <IconTooltip label={copied ? t`Copied` : t`Copy text`}>
              <Button
                variant="ghost"
                size="icon-lg"
                className="text-muted-foreground"
                aria-label={copied ? t`Copied` : t`Copy ${name}`}
                onClick={() => void copy(new TextDecoder("utf-8").decode(bytes))}
              >
                {copied ? <Check /> : <Copy />}
              </Button>
            </IconTooltip>
          ) : null}
          <CopyTextFallback
            open={copyFailed}
            onOpenChange={resetCopy}
            text={copyFailedText}
            label={t`Copy ${name}`}
          />
          <IconTooltip label={maximized ? t`Show list` : t`Maximize`}>
            <Button
              variant="ghost"
              size="icon-lg"
              className="text-muted-foreground max-md:hidden"
              aria-label={maximized ? t`Show list` : t`Maximize`}
              onClick={onToggleMaximize}
            >
              {maximized ? <Minimize2 /> : <Maximize2 />}
            </Button>
          </IconTooltip>
          <Button
            size="lg"
            className="mx-1 md:px-4"
            aria-label={t`Download ${name}`}
            disabled={downloading || !file}
            onClick={() =>
              ready && bytes
                ? downloadArtifactBytes(ready.name, ready.mimeType, bytes)
                : onDownload()
            }
          >
            <Download />
            <span className="max-md:hidden">
              <Trans>Download</Trans>
            </span>
          </Button>
          <IconTooltip label={t`Close file`}>
            <Link
              to={closeTo}
              aria-label={t`Close file`}
              className={buttonVariants({
                variant: "ghost",
                size: "icon-lg",
                className: "text-muted-foreground max-md:hidden",
              })}
            >
              <X />
            </Link>
          </IconTooltip>
        </div>
      </header>
      <Holder bot={bot} asleep={asleep} note={note} saidByBot={saidByBot} />
      <div className={cn("drive-paper", !bot && "mt-4")}>
        {failure ? (
          <Notice tone="error" className="m-5">
            {failure}
          </Notice>
        ) : ready && bytes ? (
          <FilePreview file={ready} bytes={bytes} onEscape={onEscape} />
        ) : onRead ? (
          <div className="grid h-full place-content-center justify-items-center gap-4 p-8 text-center text-body-lg">
            <p>
              <Trans>This is a large file.</Trans>
            </p>
            <Button variant="outline" onClick={onRead}>
              <Trans>Show preview</Trans>
            </Button>
          </div>
        ) : file && readPlan(file) === "none" ? (
          <NoPreview file={{ name: file.name, mimeType: file.mimeType ?? "" }} />
        ) : (
          <div className="grid h-full place-items-center">
            <Spinner aria-label={t`Loading…`} />
          </div>
        )}
      </div>
    </section>
  );
}
