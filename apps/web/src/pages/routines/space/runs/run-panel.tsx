import { Trans, useLingui } from "@lingui/react/macro";
import type {
  RoutineChainRun,
  RoutineNode,
  RoutineNodeOutput,
  RoutineNodeState,
} from "@rakazo/contracts";
import { Button, SectionHeading, Textarea } from "@rakazo/ui-web";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { Notice } from "../../../../components/Notice";
import { useSave, useSpaceQueries } from "../../../../lib/query/query";
import { PanelFrame } from "../panel-frame";
import { useRoutineTime } from "../routine-time";
import { readableOutput } from "./run-words";

type RunPanelProps = {
  run: RoutineChainRun;
  node: RoutineNode;
  /** How Start reads, for its title. */
  startTitle: string;
  state: RoutineNodeState | undefined;
  declared: readonly RoutineNodeOutput[] | null;
  onClose: () => void;
};

const textOf = (output: unknown) =>
  output && typeof output === "object" && "text" in output && typeof output.text === "string"
    ? output.text
    : "";

/** What one step did in a run: its output, why it failed, what it would have sent, or what it waits for. */
export function RunPanel({ run, node, startTitle, state, declared, onClose }: RunPanelProps) {
  const { t } = useLingui();
  const time = useRoutineTime();
  const name = node.kind === "start" ? startTitle : node.name;
  const waiting = state?.status === "waiting";
  const rows =
    state?.status === "done" && !state.preview ? readableOutput(state.output, declared) : [];
  return (
    <PanelFrame
      label={t`Step in this run`}
      title={
        <SectionHeading as="h2" className="truncate">
          {name}
        </SectionHeading>
      }
      onClose={onClose}
    >
      {state?.status === "failed" ? (
        <Notice tone="error">{state.reason ?? t`This step failed.`}</Notice>
      ) : null}
      {waiting && node.kind === "ask" ? (
        <AskWaiting run={run} node={node} state={state} />
      ) : waiting && state.approval ? (
        <HeldAction run={run} nodeId={node.id} state={state} />
      ) : null}
      {state?.preview ? (
        <div className="flex flex-col gap-3">
          <p className="text-body-sm text-muted-foreground">
            <Trans>Nothing was sent. This would have gone to {state.preview.to}:</Trans>
          </p>
          <Paper title={state.preview.title} text={state.preview.text} />
        </div>
      ) : null}
      {state?.status === "done" && state.summary && !rows.length && !state.preview ? (
        <p className="whitespace-pre-wrap text-body">{state.summary}</p>
      ) : null}
      {rows.length ? (
        <dl className="flex flex-col gap-3">
          {rows.map((row) => (
            <div key={row.label} className="flex flex-col gap-0.5">
              <dt className="text-body-sm text-muted-foreground">{row.label}</dt>
              <dd className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words text-body">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {!state || state.status === "pending" || state.status === "blocked" ? (
        <p className="text-body text-muted-foreground">
          <Trans>This step did not run.</Trans>
        </p>
      ) : null}
      {state?.startedAt ? (
        <dl className="grid grid-cols-[6rem_1fr] gap-x-3 gap-y-2 text-body-sm tabular-nums">
          <dt className="text-muted-foreground">
            <Trans>Started</Trans>
          </dt>
          <dd>{time.time(state.startedAt)}</dd>
          {state.endedAt ? (
            <>
              <dt className="text-muted-foreground">
                <Trans>Stopped</Trans>
              </dt>
              <dd>{time.time(state.endedAt)}</dd>
            </>
          ) : null}
        </dl>
      ) : null}
    </PanelFrame>
  );
}

/** A sheet a bot made: what was or would be sent. */
function Paper({ title, text }: { title?: string | undefined; text: string }) {
  return (
    <div
      data-theme="light"
      className="clay-paper flex flex-col gap-2 rounded-[18px] px-5 py-4 text-body"
    >
      {title ? <p className="font-semibold">{title}</p> : null}
      <p className="whitespace-pre-wrap break-words">{text}</p>
    </div>
  );
}

function useAnswer(chainRunId: string, nodeId: string) {
  const { t } = useLingui();
  const queries = useSpaceQueries();
  return useSave({
    save: (answer: { yes: boolean; text?: string }, rpc) =>
      rpc.routines.answer({ chainRunId, nodeId, ...answer }),
    stale: [queries.routines.key()],
    failed: t`Could not send your answer`,
  });
}

/** An Ask me waiting for the owner: the text to approve, editable, and the answer. */
function AskWaiting({
  run,
  node,
  state,
}: {
  run: Pick<RoutineChainRun, "id">;
  node: Extract<RoutineNode, { kind: "ask" }>;
  state: RoutineNodeState;
}) {
  const { t } = useLingui();
  const time = useRoutineTime();
  const shown = textOf(state.output);
  const [text, setText] = useState(shown);
  const [editing, setEditing] = useState(false);
  const answer = useAnswer(run.id, node.id);
  const told = state.notifiedAt ? time.time(state.notifiedAt) : null;
  const ends = state.expiresAt ? time.day(state.expiresAt) : null;
  return (
    <section aria-label={t`Waiting for your answer`} className="flex flex-col gap-4">
      {node.question && node.question !== node.name ? (
        <p className="text-body">{node.question}</p>
      ) : null}
      {editing ? (
        <Textarea
          aria-label={t`Text to approve`}
          rows={8}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      ) : shown ? (
        <Paper text={text} />
      ) : null}
      <div className="flex items-center gap-2">
        {shown && !editing ? (
          <Button
            variant="ghost"
            className="text-muted-foreground"
            onClick={() => setEditing(true)}
          >
            <Pencil />
            <Trans>Edit</Trans>
          </Button>
        ) : null}
        <span className="flex-1" />
        <Button
          variant="secondary"
          disabled={answer.pending}
          onClick={() => answer.run({ yes: false })}
        >
          <Trans>No</Trans>
        </Button>
        <Button
          disabled={answer.pending}
          onClick={() => answer.run({ yes: true, ...(text !== shown ? { text } : {}) })}
        >
          <Trans>Yes</Trans>
        </Button>
      </div>
      {told && ends ? (
        <p className="text-faint-foreground text-label">
          <Trans>
            Sent to your phone at {told}. Expires {ends}.
          </Trans>
        </p>
      ) : ends ? (
        <p className="text-faint-foreground text-label">
          <Trans>Expires {ends}.</Trans>
        </p>
      ) : null}
    </section>
  );
}

/** An Action that asks first, held until the owner allows or denies the call. */
function HeldAction({
  run,
  nodeId,
  state,
}: {
  run: RoutineChainRun;
  nodeId: string;
  state: RoutineNodeState;
}) {
  const answer = useAnswer(run.id, nodeId);
  return (
    <section className="flex flex-col gap-4">
      <p className="text-body">
        <Trans>This step waits for you to allow it.</Trans>
      </p>
      {state.summary ? <p className="text-body text-muted-foreground">{state.summary}</p> : null}
      <div className="flex justify-end gap-2">
        <Button
          variant="secondary"
          disabled={answer.pending}
          onClick={() => answer.run({ yes: false })}
        >
          <Trans>Deny</Trans>
        </Button>
        <Button disabled={answer.pending} onClick={() => answer.run({ yes: true })}>
          <Trans>Allow</Trans>
        </Button>
      </div>
    </section>
  );
}
