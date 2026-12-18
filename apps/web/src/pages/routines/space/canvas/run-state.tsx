import { Trans, useLingui } from "@lingui/react/macro";
import type { RoutineNodeState } from "@rakazo/contracts";
import { Button, Spinner, Textarea } from "@rakazo/ui-web";
import { CircleAlert } from "lucide-react";
import { useState } from "react";
import { useSave, useSpaceQueries } from "../../../../lib/query/query";
import { useCanvasWords } from "./canvas-words";

/** What a node's output says, as text: its main field when it has one, else the whole of it. */
function outputText(output: unknown): string {
  if (output == null) return "";
  if (typeof output === "string") return output;
  if (typeof output === "object" && !Array.isArray(output)) {
    const fields = output as Record<string, unknown>;
    for (const key of ["result", "sent", "text"])
      if (typeof fields[key] === "string") return fields[key] as string;
    if (typeof fields.answer === "string")
      return [fields.answer, fields.reason].filter((part) => typeof part === "string").join(": ");
  }
  return JSON.stringify(output, null, 2);
}

/** A node's state in the run on screen: what it did, or why it did not. */
export function RunState({ state }: { state: RoutineNodeState | undefined }) {
  const words = useCanvasWords();
  const status = state?.status ?? "pending";
  const detail =
    status === "done"
      ? (state?.summary ?? outputText(state?.output))
      : (state?.reason ?? (status === "running" ? state?.summary : undefined));
  return (
    <div className="flex flex-col gap-1 px-1 pb-0.5">
      <span className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
        {status === "running" ? <Spinner className="size-3" /> : null}
        {status === "failed" ? (
          <CircleAlert aria-hidden className="size-3.5 text-destructive" />
        ) : null}
        {words.status(status)}
        {state?.stub ? (
          <span className="text-faint-foreground">
            <Trans>(stand-in, not called in a test)</Trans>
          </span>
        ) : null}
      </span>
      {detail ? (
        <p className="nodrag nowheel max-h-40 cursor-text select-text overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-muted px-3 py-2 text-body-sm">
          {detail}
        </p>
      ) : null}
    </div>
  );
}

/** An Ask me waiting in a run: the text to approve, editable, and the answer. */
export function AskAnswer({
  chainRunId,
  nodeId,
  question,
  shown,
}: {
  chainRunId: string;
  nodeId: string;
  question: string;
  shown: string;
}) {
  const { t } = useLingui();
  const queries = useSpaceQueries();
  const [text, setText] = useState(shown);
  const answer = useSave({
    save: (yes: boolean, rpc) =>
      rpc.routines.answer({
        chainRunId,
        nodeId,
        yes,
        ...(yes && text !== shown ? { text } : {}),
      }),
    stale: [queries.routines.key()],
    failed: t`Could not send your answer`,
  });
  return (
    <section aria-label={t`Waiting for your answer`} className="flex flex-col gap-2">
      <p className="px-1 text-body font-medium">{question}</p>
      {shown ? (
        <Textarea
          aria-label={t`Text to approve`}
          rows={5}
          value={text}
          className="nodrag nowheel"
          onChange={(event) => setText(event.target.value)}
        />
      ) : null}
      <div className="flex justify-end gap-2">
        <Button
          variant="secondary"
          size="sm"
          className="nodrag"
          disabled={answer.pending}
          onClick={() => answer.run(false)}
        >
          <Trans>No, stop it</Trans>
        </Button>
        <Button
          size="sm"
          className="nodrag"
          disabled={answer.pending}
          onClick={() => answer.run(true)}
        >
          <Trans>Yes, go on</Trans>
        </Button>
      </div>
    </section>
  );
}
