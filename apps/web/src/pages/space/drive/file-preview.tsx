import { Trans, useLingui } from "@lingui/react/macro";
import { ChatMarkdown } from "@rakazo/chat-ui/web";
import { artifactPreviewKind } from "@rakazo/contracts";
import { Button, CopyTextFallback, SectionHeading, Spinner } from "@rakazo/ui-web";
import { Check, Copy, Download, Lock, Maximize2, Minimize2 } from "lucide-react";
import type { ReactNode } from "react";
import { IconTooltip } from "../../../components/IconTooltip";
import { VideoPreview } from "../../../components/messages/ArtifactFileCard";
import { PdfViewer } from "../../../components/messages/PdfViewer";
import { SandboxedHtmlViewer } from "../../../components/messages/SandboxedHtmlViewer";
import { TextArtifactPreview } from "../../../components/messages/TextArtifactPreview";
import { Notice } from "../../../components/Notice";
import { useCopyText } from "../../../lib/copy-text";
import { downloadArtifactBytes } from "../../../lib/pages/artifact-open";
import { selectFilePreviewContents } from "../../../lib/pages/file-preview-selection";
import { useObjectUrl } from "../../../lib/pages/use-object-url";

type PreviewFile = { name: string; mimeType: string; description?: string | null };

export type FilePreviewState =
  | { status: "loading" }
  | { status: "ready"; file: PreviewFile; bytes: Uint8Array }
  | { status: "error"; message: string };

/** Larger files show their type instead, so selecting one never downloads it. */
const INLINE_PREVIEW_MAX_BYTES = 1024 * 1024;

export function hasThumbnail(file: { mimeType: string; size: number }): boolean {
  return (
    file.size <= INLINE_PREVIEW_MAX_BYTES &&
    ["image", "markdown", "text"].includes(artifactPreviewKind(file.mimeType))
  );
}

export function FileThumbnail({ file, bytes }: { file: PreviewFile; bytes: Uint8Array }) {
  return (
    <div
      inert
      className="h-44 w-full overflow-hidden rounded-lg border border-border text-start [zoom:0.6]"
    >
      <FilePreview file={file} bytes={bytes} />
    </div>
  );
}

/** An open file: its name and actions over its contents. */
export function FilePreviewPane({
  state,
  maximized = false,
  onToggleMaximize,
  onEscape,
  children,
}: {
  state: FilePreviewState;
  maximized?: boolean;
  onToggleMaximize?: () => void;
  onEscape: () => void;
  children?: ReactNode;
}) {
  const { t } = useLingui();
  const [copied, copy, copyFailed, resetCopy, copyFailedText] = useCopyText();
  return (
    <section
      aria-label={state.status === "ready" ? state.file.name : t`Preview`}
      onKeyDown={(event) =>
        selectFilePreviewContents(
          event,
          event.currentTarget.querySelector("[data-file-preview-body]"),
        )
      }
      className="flex min-w-0 flex-1 flex-col"
    >
      <header className="flex items-center gap-3 border-b border-border px-6 py-3">
        <div className="min-w-0 flex-1">
          <SectionHeading as="h2" variant="title" className="truncate">
            {state.status === "ready" ? state.file.name : null}
          </SectionHeading>
          {state.status === "ready" && state.file.description ? (
            <p className="truncate text-body-sm text-muted-foreground">{state.file.description}</p>
          ) : null}
        </div>
        {children}
        {state.status === "ready" ? (
          <>
            {["markdown", "text"].includes(artifactPreviewKind(state.file.mimeType)) ? (
              <IconTooltip label={copied ? t`Copied` : t`Copy ${state.file.name}`}>
                <Button
                  variant="outline"
                  size="icon"
                  className="text-muted-foreground"
                  aria-label={copied ? t`Copied` : t`Copy ${state.file.name}`}
                  onClick={() => void copy(new TextDecoder("utf-8").decode(state.bytes))}
                >
                  {copied ? (
                    <Check size={15} strokeWidth={1.9} />
                  ) : (
                    <Copy size={15} strokeWidth={1.9} />
                  )}
                </Button>
              </IconTooltip>
            ) : null}
            <CopyTextFallback
              open={copyFailed}
              onOpenChange={resetCopy}
              text={copyFailedText}
              label={t`Copy ${state.file.name}`}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadArtifactBytes(state.file.name, state.file.mimeType, state.bytes)
              }
            >
              <Download className="me-1.5" size={15} strokeWidth={1.9} />
              <Trans>Download</Trans>
            </Button>
            {onToggleMaximize ? (
              <IconTooltip label={maximized ? t`Show list` : t`Maximize`}>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={maximized ? t`Show list` : t`Maximize`}
                  onClick={onToggleMaximize}
                  className="text-muted-foreground"
                >
                  {maximized ? (
                    <Minimize2 size={15} strokeWidth={1.9} />
                  ) : (
                    <Maximize2 size={15} strokeWidth={1.9} />
                  )}
                </Button>
              </IconTooltip>
            ) : null}
          </>
        ) : null}
      </header>

      <div className="min-h-0 flex-1 p-5">
        {state.status === "loading" ? (
          <div className="grid h-full place-items-center text-body text-muted-foreground/80">
            <Spinner aria-label={t`Loading…`} />
          </div>
        ) : state.status === "error" ? (
          <Notice tone="error">{state.message}</Notice>
        ) : (
          <div className="relative h-full overflow-hidden rounded-2xl border border-border">
            <FilePreview file={state.file} bytes={state.bytes} onEscape={onEscape} />
            {state.file.mimeType === "text/html" ? (
              <div className="absolute bottom-3 end-3 flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1.5 text-caption text-white">
                <Lock size={12} strokeWidth={2} />
                <span>
                  <Trans>Isolated preview: no access to your account</Trans>
                </span>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}

function FilePreview({
  file,
  bytes,
  onEscape,
}: {
  file: PreviewFile;
  bytes: Uint8Array;
  onEscape?: () => void;
}) {
  switch (artifactPreviewKind(file.mimeType)) {
    case "html":
      return (
        <SandboxedHtmlViewer
          html={new TextDecoder("utf-8").decode(bytes)}
          title={file.name}
          onEscape={onEscape}
        />
      );
    case "markdown":
      return (
        <div className="h-full overflow-y-auto bg-background">
          <article
            data-file-preview-body
            // biome-ignore lint/a11y/noNoninteractiveTabindex: Focus the file body for keyboard selection.
            tabIndex={0}
            className="mx-auto w-full max-w-[760px] px-8 py-10 text-body-lg leading-7 text-foreground"
          >
            <ChatMarkdown>{new TextDecoder("utf-8").decode(bytes)}</ChatMarkdown>
          </article>
        </div>
      );
    case "text":
      return (
        <div className="h-full overflow-auto bg-background">
          <TextArtifactPreview text={new TextDecoder("utf-8").decode(bytes)} name={file.name} />
        </div>
      );
    case "pdf":
      return <PdfViewer bytes={bytes} title={file.name} />;
    case "video":
      return <VideoPreview bytes={bytes} name={file.name} />;
    case "image":
      return <ImagePreview bytes={bytes} mimeType={file.mimeType} name={file.name} />;
    case "none":
      return (
        <div className="grid h-full place-items-center px-6 text-center text-body text-muted-foreground/80">
          <Trans>Preview isn't available for this file type. Download it to view it.</Trans>
        </div>
      );
  }
}

function ImagePreview({
  bytes,
  mimeType,
  name,
}: {
  bytes: Uint8Array;
  mimeType: string;
  name: string;
}) {
  const url = useObjectUrl(bytes, mimeType);
  if (!url) return null;
  return (
    <div className="grid h-full place-items-center overflow-auto bg-muted/40 p-4">
      <img src={url} alt={name} className="max-h-full max-w-full rounded-lg shadow-sm" />
    </div>
  );
}
