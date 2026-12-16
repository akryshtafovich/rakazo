import { chatStage } from "@rakazo/core";
import type { ReactNode } from "react";
import { useMemo } from "react";
import type { MobileBot, MobileMessage, MobileSnapshot } from "../../lib/api/mobile-types";
import type { ClayBot } from "../clay/paper-card";
import { MessageStage } from "../clay/paper-card";

type Stage = { request?: string; file?: string; first: boolean; holder?: ClayBot };

/** What the bots of this chat hold up: the newest open request and the newest file. */
export function useThreadStage({
  messages,
  answerableAskIds,
  members,
  bots,
  readOnly,
  first,
}: {
  messages: readonly MobileMessage[];
  answerableAskIds: ReadonlySet<string>;
  members: MobileSnapshot["members"];
  bots: readonly MobileBot[];
  readOnly: boolean;
  /** Nobody wrote in this chat yet. */
  first: boolean;
}): Stage {
  const { request, file } = useMemo(
    () => chatStage(messages, answerableAskIds),
    [messages, answerableAskIds],
  );
  const botId = request && messages.find((message) => message.id === request)?.botId;
  const bot =
    members?.find((member) => member.botId === botId) ?? bots.find(({ id }) => id === botId);
  const color = bot?.color;
  const avatarSet = bot?.avatarSet;
  return useMemo(
    () => ({
      request,
      file,
      first,
      holder: botId && color && !readOnly ? { id: botId, color, avatarSet } : undefined,
    }),
    [request, file, first, botId, color, avatarSet, readOnly],
  );
}

const SHEET = { sheet: true };
const PLAIN = {};

/** Tells one message's cards what they show on the stage. */
export function ThreadStageRow({
  stage,
  messageId,
  children,
}: {
  stage: Stage;
  messageId: string;
  children: ReactNode;
}) {
  const value = messageId === stage.request ? stage : messageId === stage.file ? SHEET : PLAIN;
  return <MessageStage.Provider value={value}>{children}</MessageStage.Provider>;
}
