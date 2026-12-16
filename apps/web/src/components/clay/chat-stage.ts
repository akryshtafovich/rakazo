import type { MessageBlock, ThreadMessage, ThreadSnapshot } from "@rakazo/contracts";
import { TAKEOVER_COMPUTER_PENDING_STATE } from "@rakazo/core";

type Messages = readonly Pick<ThreadMessage, "id" | "role" | "blocks">[];

/** The ways a bot asks for something; each is drawn as a slip of paper while it is open. */
export function isRequestBlock(block: MessageBlock): boolean {
  switch (block.kind) {
    case "ask":
    case "choice":
    case "app_connect":
    case "mcp_approval":
    case "tool_question":
      return true;
    case "computer":
      return block.state === TAKEOVER_COMPUTER_PENDING_STATE;
    default:
      return false;
  }
}

/** Whether a request still takes this person's answer. */
export function isOpenRequest(block: MessageBlock, canAnswer: boolean): boolean {
  switch (block.kind) {
    case "ask":
      return canAnswer && block.status !== "answered";
    case "tool_question":
      return canAnswer && block.status === "pending";
    case "computer":
      return canAnswer && isRequestBlock(block);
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

/** A place in the chat: a message and the block in it. */
type StagePlace = { messageId: string; index: number };
type ChatStage = { held?: StagePlace; sheet?: StagePlace };

/**
 * What a bot holds up in this chat. The newest open request gets the big character; a file shows
 * as a sheet only while it is the newest one and no open request came after it. Requests no run
 * waits for (a connection, a first choice) are put down once the person writes past them.
 */
export function chatStage(messages: Messages, answerable: ReadonlySet<string>): ChatStage {
  let sheet: StagePlace | undefined;
  let past = false;
  for (const message of messages.toReversed()) {
    if (message.role === "user") {
      past = true;
      continue;
    }
    if (message.role !== "bot") continue;
    const canAnswer = answerable.has(message.id);
    const request = message.blocks.findIndex(
      (block) =>
        isOpenRequest(block, canAnswer) &&
        (!past ||
          block.kind === "ask" ||
          block.kind === "tool_question" ||
          block.kind === "computer"),
    );
    const file = message.blocks.findLastIndex(
      (block) => block.kind === "file" || block.kind === "image",
    );
    if (!sheet && file > request) sheet = { messageId: message.id, index: file };
    if (request !== -1) return { held: { messageId: message.id, index: request }, sheet };
  }
  return { sheet };
}

/** A bot's chat before anyone wrote in it: nothing there, or only its opening question. */
export function isFirstChat(snapshot: ThreadSnapshot | null): boolean {
  if (!snapshot || snapshot.groupId || snapshot.run || snapshot.olderCursor !== null) return false;
  const last = snapshot.messages.at(-1);
  if (!last) return true;
  return (
    snapshot.messages.every((message) => message.role === "bot") &&
    last.blocks.some((block) => block.kind === "choice" && !block.answerId)
  );
}
