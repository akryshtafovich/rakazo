import type { MessageBlock, ThreadMessage } from "@rakazo/contracts";
import { TAKEOVER_COMPUTER_PENDING_STATE } from "../threads/thread-message-updates.js";

type StageMessage = Pick<ThreadMessage, "id" | "role" | "blocks">;

/** Whether a bot's request still takes this person's answer. */
function isOpenRequest(block: MessageBlock, canAnswer: boolean): boolean {
  switch (block.kind) {
    case "ask":
      return canAnswer && block.status !== "answered";
    case "tool_question":
      return canAnswer && block.status === "pending";
    case "computer":
      return canAnswer && block.state === TAKEOVER_COMPUTER_PENDING_STATE;
    case "choice":
      return !block.answerId;
    case "app_connect":
      return block.status === "pending";
    case "mcp_approval":
      return block.status !== "connected" && block.status !== "dismissed";
    default:
      return false;
  }
}

/** Requests a run stands still for; the rest are put down once the person writes past them. */
const RUN_WAITS = new Set<MessageBlock["kind"]>(["ask", "tool_question", "computer"]);

/**
 * What a bot holds up in this chat, by message: the newest open request, and the newest file
 * unless an open request came after it.
 */
export function chatStage(
  messages: readonly StageMessage[],
  answerable: ReadonlySet<string>,
): { request?: string; file?: string } {
  let file: string | undefined;
  let past = false;
  for (const message of messages.toReversed()) {
    if (message.role === "user") past = true;
    if (message.role !== "bot") continue;
    const canAnswer = answerable.has(message.id);
    if (
      message.blocks.some(
        (block) => isOpenRequest(block, canAnswer) && (!past || RUN_WAITS.has(block.kind)),
      )
    )
      return { request: message.id, file };
    if (!file && message.blocks.some((block) => block.kind === "file")) file = message.id;
  }
  return { file };
}

/** A bot's chat before anyone wrote in it: nothing there, or only its opening question. */
export function isFirstChat(
  snapshot: {
    groupId?: string | null;
    run?: unknown;
    olderCursor?: number | null;
    messages: readonly StageMessage[];
  } | null,
): boolean {
  if (!snapshot || snapshot.groupId || snapshot.run || snapshot.olderCursor != null) return false;
  const last = snapshot.messages.at(-1);
  return (
    !last ||
    (snapshot.messages.every((message) => message.role === "bot") &&
      last.blocks.some((block) => block.kind === "choice" && !block.answerId))
  );
}
