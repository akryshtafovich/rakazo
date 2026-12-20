import type { MessageBlock } from "@rakazo/contracts";
import { isRetiredImportSetup, isToolActivityBlock } from "@rakazo/core";

/** Number of tool calls behind a steps block: the sum of each row's count. */
export function toolStepCount(steps: readonly { count: number }[]): number {
  return steps.reduce((total, step) => total + step.count, 0);
}

/**
 * A run's work shows as its one-line `steps` summary. Live `thinking` and `progress` blocks
 * marked `activity: true` never render.
 */
export function shouldRenderToolCard(block: MessageBlock): boolean {
  return block.kind === "steps";
}

/** Blocks that survive into a message render. */
export function renderableMessageBlocks(blocks: readonly MessageBlock[]): MessageBlock[] {
  return blocks.filter(isShown);
}

function isShown(block: MessageBlock): boolean {
  if (isRetiredImportSetup(block)) return false;
  return !isToolActivityBlock(block) || shouldRenderToolCard(block);
}

/**
 * True when a bot message's only visible blocks are work lines, such as a live run that has
 * called tools but not written anything yet. Such a message renders as slim lines between
 * messages instead of inside a chat bubble.
 */
export function isToolOnlyNarration(blocks: readonly MessageBlock[]): boolean {
  const visible = renderableMessageBlocks(blocks);
  return visible.length > 0 && visible.every((block) => block.kind === "steps");
}

/** True when a message still has at least one block to show. */
export function messageHasVisibleBlocks(blocks: readonly MessageBlock[]): boolean {
  return blocks.some(isShown);
}
