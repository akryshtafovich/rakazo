import { Trans, useLingui } from "@lingui/react/macro";
import type { BotAbilityChange, MessageBlock } from "@rakazo/contracts";
import {
  OutgoingDraftValues,
  outgoingDraftAnswer,
  outgoingDraftPresentation,
} from "@rakazo/contracts";
import { Button, buttonVariants, Input, Label, Textarea } from "@rakazo/ui-web";
import { ArrowUpRight, Check, Globe, Mail, MessageSquare, X } from "lucide-react";
import { useId, useState } from "react";
import { errorText } from "../../lib/query/user-error";
import type { CardAnswerOptions } from "../../pages/shell/chat/chat-shared";
import { Notice } from "../Notice";
import { AbilityGrantLine, alwaysLetLabel } from "./AbilityGrantLine";
import { ChatCard, ChatCardActions, ChatCardHeader } from "./ChatCard";

type DraftAnswer = { answer: string; options?: CardAnswerOptions };

/**
 * A message the bot wants to send, shown as it will go out. Edit opens the same fields in place.
 * Once answered it folds to one line: "Sent · Email to lena@example.com".
 */
export function OutgoingDraftCard({
  block,
  canAnswer,
  botName,
  declining = false,
  onAnswer,
  onDecline,
  onOpenAbilities,
}: {
  block: Extract<MessageBlock, { kind: "ask" }>;
  canAnswer: boolean;
  /** The bot asking, for "Always let <bot> …". */
  botName?: string;
  /** Don't send was pressed and the composer is asking why. */
  declining?: boolean;
  onAnswer: (
    answer: string,
    options?: CardAnswerOptions,
  ) => Promise<{ ability?: BotAbilityChange } | undefined>;
  /** Hands the refusal to the composer, so the next message says why. */
  onDecline?: () => void;
  onOpenAbilities?: () => void;
}) {
  const draft = block.outgoingDraft!;
  const { t } = useLingui();
  const id = useId();
  const [values, setValues] = useState(draft.values);
  const [editing, setEditing] = useState(false);
  const [submitted, setSubmitted] = useState<DraftAnswer>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [granted, setGranted] = useState<BotAbilityChange>();
  const { status, shown, isEmail, isPost, isReply } = outgoingDraftPresentation(
    block,
    draft.values,
    values,
    canAnswer,
    pending || error ? undefined : submitted?.answer,
  );
  const open = status === "pending";
  const offersAlways =
    Boolean(block.ability && botName) &&
    Boolean(block.actions?.some((action) => action.id === "always"));
  const alwaysAnswered =
    offersAlways && (block.status === "answered" ? block.answer === "always" : Boolean(granted));

  async function answer(next: DraftAnswer) {
    if (pending) return;
    setPending(true);
    setError(null);
    setSubmitted(next);
    try {
      const result = await onAnswer(next.answer, next.options);
      if (result?.ability) setGranted(result.ability);
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setPending(false);
    }
  }

  function send() {
    const changed = JSON.stringify(values) !== JSON.stringify(draft.values);
    void answer(
      changed
        ? { answer: "allow", options: { edited: values } }
        : { answer: outgoingDraftAnswer(draft.values) },
    );
  }

  const Icon = isEmail ? Mail : isPost ? Globe : MessageSquare;
  const label = isReply ? t`${draft.source} reply` : t`${draft.source} draft`;
  const title = shown.kind === "email" ? t`Email to ${shown.to}` : label;

  if (!open) {
    const sent = status === "approved";
    return (
      <div data-testid="outgoing-draft-card" data-status={status} className="max-w-lg space-y-0.5">
        <div className="flex min-h-7 flex-wrap items-center gap-x-2 gap-y-0.5 py-0.5 text-body-sm text-muted-foreground">
          {sent ? (
            <Check aria-hidden className="size-3.5 shrink-0" />
          ) : (
            <X aria-hidden className="size-3.5 shrink-0" />
          )}
          <span className="shrink-0">
            {status === "expired"
              ? t`Expired`
              : status === "discarded"
                ? t`Not sent`
                : sent
                  ? t`Sent`
                  : t`No longer active`}
          </span>
          <span aria-hidden>·</span>
          <span className="min-w-0 break-all">{title}</span>
        </div>
        {alwaysAnswered && block.ability && botName ? (
          <AbilityGrantLine
            botName={botName}
            ability={block.ability}
            previousLevel={granted?.previousLevel}
            onChange={onOpenAbilities}
          />
        ) : null}
      </div>
    );
  }

  const inlineField = "rounded-sm border-transparent px-0 py-0 shadow-none dark:bg-transparent";
  return (
    <ChatCard data-testid="outgoing-draft-card" size={isEmail ? "lg" : "xl"}>
      <ChatCardHeader
        icon={<Icon aria-hidden="true" className="size-4 shrink-0" />}
        label={label}
        action={
          isPost && draft.replyLink ? (
            <a
              href={draft.replyLink}
              target="_blank"
              rel="noreferrer"
              className={`${buttonVariants({ variant: "ghost", size: "xs" })} -me-2 font-normal text-muted-foreground hover:text-foreground`}
            >
              <Trans>View post</Trans>
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </a>
          ) : null
        }
      />
      {block.detail ? (
        <p className="mt-3 whitespace-pre-wrap break-words border-s-2 border-warning ps-3 text-body-sm">
          {block.detail}
        </p>
      ) : null}
      <fieldset disabled={pending} className="mt-3 min-w-0">
        {values.kind === "post" ? null : (
          <div className="flex min-w-0 items-baseline gap-3 border-b border-border pb-2">
            <Label
              htmlFor={`${id}-to`}
              className="w-14 shrink-0 text-body-sm font-normal text-muted-foreground"
            >
              <Trans>To</Trans>
            </Label>
            {editing ? (
              <Textarea
                id={`${id}-to`}
                rows={1}
                inputMode={isEmail ? "email" : "text"}
                spellCheck={false}
                autoCapitalize="none"
                className={`${inlineField} min-h-0 resize-none break-all`}
                value={values.to}
                onChange={(event) => setValues({ ...values, to: event.target.value })}
              />
            ) : (
              <p id={`${id}-to`} className="min-w-0 break-all text-body">
                {values.to}
              </p>
            )}
          </div>
        )}
        {values.kind === "email" ? (
          <div className="flex min-w-0 items-baseline gap-3 border-b border-border py-2">
            <Label
              htmlFor={`${id}-subject`}
              className="w-14 shrink-0 text-body-sm font-normal text-muted-foreground"
            >
              <Trans>Subject</Trans>
            </Label>
            {editing ? (
              <Input
                id={`${id}-subject`}
                className={`${inlineField} h-auto`}
                value={values.subject}
                onChange={(event) => setValues({ ...values, subject: event.target.value })}
              />
            ) : (
              <p id={`${id}-subject`} className="min-w-0 break-words text-body">
                {values.subject}
              </p>
            )}
          </div>
        ) : null}
        <div className="mt-3">
          {editing ? (
            <Textarea
              aria-label={t`Message`}
              rows={isPost ? 1 : 3}
              className={`${inlineField} ${isPost ? "field-sizing-content min-h-6" : "min-h-20"} resize-none leading-relaxed`}
              value={values.body}
              onChange={(event) => setValues({ ...values, body: event.target.value })}
            />
          ) : (
            <p className="whitespace-pre-wrap break-words text-body leading-relaxed">
              {values.body}
            </p>
          )}
        </div>
      </fieldset>
      <ChatCardActions>
        <Button
          type="button"
          disabled={pending || !OutgoingDraftValues.safeParse(values).success}
          onClick={send}
        >
          {isPost ? <Trans>Post</Trans> : <Trans>Send</Trans>}
        </Button>
        {offersAlways && !editing && block.ability && botName ? (
          <Button
            type="button"
            variant="outline"
            className="h-auto min-h-8 min-w-0 whitespace-normal py-1 text-start"
            disabled={pending}
            onClick={() => void answer({ answer: "always", options: { alwaysFor: "bot" } })}
          >
            {alwaysLetLabel(botName, block.ability)}
          </Button>
        ) : null}
        {declining || !onDecline ? (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => void answer({ answer: "deny" })}
          >
            {declining ? <Trans>Just don't send</Trans> : <Trans>Don't send</Trans>}
          </Button>
        ) : (
          <Button type="button" variant="outline" disabled={pending} onClick={onDecline}>
            <Trans>Don't send</Trans>
          </Button>
        )}
        {editing ? null : (
          <Button
            type="button"
            variant="ghost"
            className="ms-auto text-muted-foreground"
            disabled={pending}
            onClick={() => setEditing(true)}
          >
            <Trans>Edit</Trans>
          </Button>
        )}
      </ChatCardActions>
      {error ? (
        <Notice tone="error" className="mt-3">
          {errorText(error, t`Couldn’t submit the draft`)}
        </Notice>
      ) : null}
    </ChatCard>
  );
}
