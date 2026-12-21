import { t } from "@lingui/core/macro";
import type {
  BotAbilityChange,
  LoginFieldInput,
  OutgoingDraftValues,
  ThreadMessage,
} from "@rakazo/contracts";
import { previewMessageText as previewText } from "@rakazo/core";

/** What an answer to a waiting card may carry besides its text. */
export type CardAnswerOptions = {
  /** A login card's fields; the text is then empty. */
  fields?: LoginFieldInput[];
  /** Turns down a secret request without a value. */
  dismiss?: true;
  /** A login used once instead of saved. */
  remember?: false;
  /** With `deny`: why, or what to do instead. */
  reason?: string;
  /** With `allow` on a draft card: the draft as edited. */
  edited?: OutgoingDraftValues;
  /** With `always` on a card that names an ability: allow it for this bot. */
  alwaysFor?: "bot";
};

/** Answers a waiting card in the open chat; returns the ability it changed, if any. */
export type AnswerCard = (
  message: ThreadMessage,
  text: string,
  options?: CardAnswerOptions,
) => Promise<{ ability?: BotAbilityChange } | undefined>;

export type PendingAttachment = {
  id: string;
  threadKey: string;
  file: File;
  previewUrl?: string;
  /** Going out with a send under way, so it can no longer be removed. */
  sending?: true;
};

/** Identity colour for bots the roster no longer knows about. */
export const FALLBACK_BOT_COLOR = "#85858A";

export function previewMessageText(message: ThreadMessage): string {
  return previewText(message, { photo: t`Photo`, attachment: t`Attachment`, message: t`Message` });
}
