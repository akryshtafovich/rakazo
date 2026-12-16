import { Trans, useLingui } from "@lingui/react/macro";
import { ChatMarkdown } from "@rakazo/chat-ui/web";
import { artifactPreviewKind } from "@rakazo/contracts";
import { CodeBlockContent, cn } from "@rakazo/ui-web";
import { Lock } from "lucide-react";
import { useMemo, useState } from "react";
import { VideoPreview } from "../../../components/messages/ArtifactFileCard";
import { PdfViewer } from "../../../components/messages/PdfViewer";
import { SandboxedHtmlViewer } from "../../../components/messages/SandboxedHtmlViewer";
import { TextArtifactPreview } from "../../../components/messages/TextArtifactPreview";
import { useObjectUrl } from "../../../lib/pages/use-object-url";
import { parseCsv } from "./csv";
import { CsvTable, MAX_TABLE_ROWS } from "./csv-table";
import { fileKind } from "./file-kind";
import { FileGlyph } from "./glyphs";

export type PreviewFile = { name: string; mimeType: string };

/** An open file's contents, filling the sheet it is shown on. */
export function FilePreview({
  file,
  bytes,
  onEscape,
}: {
  file: PreviewFile;
  bytes: Uint8Array;
  onEscape: () => void;
}) {
  switch (artifactPreviewKind(file.mimeType)) {
    case "html":
      return (
        <>
          <SandboxedHtmlViewer
            html={new TextDecoder("utf-8").decode(bytes)}
            title={file.name}
            onEscape={onEscape}
          />
          <div className="absolute end-3 bottom-3 flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1.5 text-caption text-white">
            <Lock size={12} strokeWidth={2} />
            <span>
              <Trans>Isolated preview: no access to your account</Trans>
            </span>
          </div>
        </>
      );
    case "markdown":
      return (
        <div className="h-full overflow-y-auto">
          <article
            data-file-preview-body
            // biome-ignore lint/a11y/noNoninteractiveTabindex: Focus the file body for keyboard selection.
            tabIndex={0}
            className="drive-prose outline-none"
          >
            <ChatMarkdown>{new TextDecoder("utf-8").decode(bytes)}</ChatMarkdown>
          </article>
        </div>
      );
    case "text":
      return <TextPreview file={file} bytes={bytes} />;
    case "pdf":
      return <PdfViewer bytes={bytes} title={file.name} />;
    case "video":
      return <VideoPreview bytes={bytes} name={file.name} />;
    case "image":
      return <ImagePreview bytes={bytes} mimeType={file.mimeType} name={file.name} />;
    case "none":
      return <NoPreview file={file} />;
  }
}

export function NoPreview({ file }: { file: PreviewFile }) {
  return (
    <div className="grid h-full place-content-center justify-items-center gap-4 p-8 text-center text-body-lg">
      <FileGlyph kind={fileKind(file.name, file.mimeType)} />
      <p className="max-w-80 text-balance">
        <Trans>Preview isn't available for this file type. Download it to view it.</Trans>
      </p>
    </div>
  );
}

function TextPreview({ file, bytes }: { file: PreviewFile; bytes: Uint8Array }) {
  const text = useMemo(() => new TextDecoder("utf-8").decode(bytes), [bytes]);
  const kind = fileKind(file.name, file.mimeType);
  const rows = useMemo(() => (kind === "table" ? parseCsv(text) : null), [kind, text]);
  // A very long table reads as plain text rather than as a page that cannot scroll.
  if (rows && rows.length > 1 && rows.length <= MAX_TABLE_ROWS) return <CsvTable rows={rows} />;
  if (kind === "code" && !/\.(patch|diff)$/i.test(file.name))
    return (
      <CodeBlockContent lineNumbers data-file-preview-body className="h-full py-5 text-body-sm">
        {text}
      </CodeBlockContent>
    );
  return (
    <div className="h-full overflow-auto">
      <TextArtifactPreview text={text} name={file.name} />
    </div>
  );
}

/** A picture fitted to the sheet; a click shows it at its own size. */
function ImagePreview({
  bytes,
  mimeType,
  name,
}: {
  bytes: Uint8Array;
  mimeType: string;
  name: string;
}) {
  const { t } = useLingui();
  const [zoomed, setZoomed] = useState(false);
  const url = useObjectUrl(bytes, mimeType);
  if (!url) return null;
  return (
    <button
      type="button"
      aria-label={zoomed ? t`Fit to window` : t`Zoom in`}
      onClick={() => setZoomed((value) => !value)}
      className={cn(
        "flex h-full w-full overflow-auto p-4 outline-none sm:p-6",
        zoomed ? "cursor-zoom-out" : "cursor-zoom-in",
      )}
    >
      <img
        src={url}
        alt={name}
        className={cn(
          "m-auto rounded-lg shadow-lg",
          zoomed ? "max-w-none" : "max-h-full max-w-full",
        )}
      />
    </button>
  );
}
