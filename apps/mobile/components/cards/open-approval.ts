import type { MessageBlock } from "@rakazo/contracts";
import { isUndoableChange } from "./change-undo";

/** An approval or a question with options, still open. A draft draws its own sheet. */
export function isOpenApproval(block: MessageBlock): boolean {
  return (
    block.kind === "ask" &&
    Boolean(block.actions?.length) &&
    block.status !== "answered" &&
    !block.outgoingDraft &&
    !isUndoableChange(block)
  );
}
