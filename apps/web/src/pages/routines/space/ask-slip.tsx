import { Trans, useLingui } from "@lingui/react/macro";
import type { RoutineChainRun } from "@rakazo/contracts";
import { Button, Field, FieldLabel, SectionHeading, Textarea } from "@rakazo/ui-web";
import { useId, useState } from "react";
import { useSave, useSpaceQueries } from "../../../lib/query/query";

/** A run waiting at an "ask me" step: its question, the result to approve, and the answer. */
export function AskSlip({
  run,
  routineName,
}: {
  run: RoutineChainRun & { waiting: NonNullable<RoutineChainRun["waiting"]> };
  routineName?: string;
}) {
  const { t } = useLingui();
  const fieldId = useId();
  const queries = useSpaceQueries();
  const [result, setResult] = useState(run.waiting.result);
  const answer = useSave({
    save: (yes: boolean, rpc) =>
      rpc.routines.answer({
        chainRunId: run.id,
        yes,
        ...(yes && result !== run.waiting.result ? { result } : {}),
      }),
    stale: [queries.routines.key()],
    failed: t`Could not send your answer`,
  });
  return (
    <section
      aria-label={t`Waiting for your answer`}
      className="flex flex-col gap-3 rounded-2xl bg-foreground p-4 text-background"
    >
      {routineName ? <span className="text-body-sm text-background/70">{routineName}</span> : null}
      <SectionHeading className="text-background">{run.waiting.question}</SectionHeading>
      {run.waiting.result ? (
        <Field>
          <FieldLabel htmlFor={fieldId} className="font-normal text-background/70">
            <Trans>Result to approve</Trans>
          </FieldLabel>
          <Textarea
            id={fieldId}
            rows={5}
            value={result}
            onChange={(event) => setResult(event.target.value)}
            className="bg-background text-foreground dark:bg-background"
          />
        </Field>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="text-background hover:bg-background/15 hover:text-background"
          disabled={answer.pending}
          onClick={() => answer.run(false)}
        >
          <Trans>No, stop it</Trans>
        </Button>
        <Button
          size="sm"
          className="bg-background text-foreground hover:bg-background/90"
          disabled={answer.pending}
          onClick={() => answer.run(true)}
        >
          <Trans>Yes, go on</Trans>
        </Button>
      </div>
    </section>
  );
}
