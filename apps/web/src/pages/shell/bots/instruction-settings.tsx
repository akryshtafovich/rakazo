import { Trans, useLingui } from "@lingui/react/macro";
import { ORPCError } from "@orpc/client";
import type { ListedBot } from "@rakazo/contracts";
import { BOT_INSTRUCTIONS_MAX_LENGTH } from "@rakazo/contracts";
import { Button, Textarea } from "@rakazo/ui-web";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { Notice } from "../../../components/Notice";
import { useSave, useSpaceQueries } from "../../../lib/query/query";
import { errorText } from "../../../lib/query/user-error";
import { InstructionChanges } from "./instruction-changes";

type Change = { kind: "edit" } | { kind: "restore"; versionId: string } | { kind: "reload" };

export function InstructionSettings({
  bot,
  canEdit = true,
}: {
  bot: ListedBot;
  canEdit?: boolean;
}) {
  const { t } = useLingui();
  const queries = useSpaceQueries();
  const queryClient = useQueryClient();
  const detailOptions = queries.bots.get.queryOptions({ input: { botId: bot.id } });
  const { data: detail, error: detailError, refetch } = useQuery(detailOptions);
  const detailOwnsInstructions = bot.instructions.length === 0;
  const lastRosterKey = useRef(`${bot.updatedAt}\0${bot.instructions}`);
  useEffect(() => {
    const nextKey = `${bot.updatedAt}\0${bot.instructions}`;
    if (lastRosterKey.current === nextKey) return;
    lastRosterKey.current = nextKey;
    void refetch();
  }, [bot.updatedAt, bot.instructions, refetch]);
  const id = useId();
  const initialSource = detailOwnsInstructions ? (detail ?? bot) : bot;
  const [previousBot, setPreviousBot] = useState(bot);
  const [previousDetail, setPreviousDetail] = useState(detail);
  const [current, setCurrent] = useState(initialSource);
  const [baseline, setBaseline] = useState(initialSource.instructions);
  const [instructions, setInstructions] = useState(initialSource.instructions);
  const [conflict, setConflict] = useState(false);
  if (detailOwnsInstructions && detail !== previousDetail) {
    setPreviousDetail(detail);
    if (detail) {
      if (instructions === baseline) {
        setInstructions(detail.instructions);
        setBaseline(detail.instructions);
      }
      setCurrent(detail);
    }
  }
  if (bot !== previousBot) {
    setPreviousBot(bot);
    if (!detailOwnsInstructions) {
      if (instructions === baseline) {
        setInstructions(bot.instructions);
        setBaseline(bot.instructions);
      }
      setCurrent(bot);
    }
  }
  const change = useSave({
    save: (input: Change, rpc) =>
      input.kind === "restore"
        ? rpc.bots.restoreInstructions({
            botId: bot.id,
            versionId: input.versionId,
            expectedInstructions: current.instructions,
          })
        : input.kind === "reload"
          ? rpc.bots.get({ botId: bot.id })
          : rpc.bots.update({ botId: bot.id, instructions, expectedInstructions: baseline }),
    stale: (input) =>
      input.kind === "reload" ? [] : [queries.bots.list.key(), queries.bots.changes.key()],
    onSaved: async (updated) => {
      await queryClient.cancelQueries({ queryKey: detailOptions.queryKey });
      queryClient.setQueryData(detailOptions.queryKey, updated);
      setConflict(false);
      setCurrent(updated);
      setInstructions(updated.instructions);
      setBaseline(updated.instructions);
    },
    onFailed: (error) => {
      if (error instanceof ORPCError && error.code === "CONFLICT") setConflict(true);
    },
  });
  const pending = change.pending;
  const ready = detail !== undefined || bot.instructions.length > 0;
  return (
    <div className="space-y-2">
      {/* The row above is named Instructions already. */}
      <label htmlFor={`${id}-instructions`} className="sr-only">
        <Trans>Instructions</Trans>
      </label>
      <Textarea
        id={`${id}-instructions`}
        className="max-h-[60dvh] min-h-40 resize-none field-sizing-content"
        value={instructions}
        placeholder={t`What it does and how it should work`}
        maxLength={BOT_INSTRUCTIONS_MAX_LENGTH}
        disabled={pending || !ready || !canEdit}
        onChange={(event) => setInstructions(event.target.value)}
        onBlur={() => {
          if (ready && canEdit && !conflict && instructions !== current.instructions)
            change.run({ kind: "edit" });
        }}
      />
      {change.error ? (
        <p className="text-body text-destructive">{errorText(change.error)}</p>
      ) : detailOwnsInstructions && !detail && detailError ? (
        <Notice tone="error">
          <div className="flex items-center justify-between gap-2">
            <span>{errorText(detailError)}</span>
            <Button variant="outline" size="xs" onClick={() => void refetch()}>
              <Trans>Retry</Trans>
            </Button>
          </div>
        </Notice>
      ) : null}
      {conflict ? (
        <Button variant="outline" disabled={pending} onClick={() => change.run({ kind: "reload" })}>
          <Trans>Reload</Trans>
        </Button>
      ) : null}
      <InstructionChanges
        botId={bot.id}
        canRestore={canEdit && !pending}
        onRestore={(versionId) => change.run({ kind: "restore", versionId })}
      />
    </div>
  );
}
