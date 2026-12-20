import type { MessageBlock } from "@rakazo/contracts";
import { describe, expect, it } from "vitest";
import {
  isToolOnlyNarration,
  messageHasVisibleBlocks,
  renderableMessageBlocks,
  shouldRenderToolCard,
  toolStepCount,
} from "./tool-activity-view";

const stepsBlock: MessageBlock = { kind: "steps", steps: [{ label: "Shell", count: 2 }] };
const thinkingBlock: MessageBlock = { kind: "thinking", text: "Comparing the two guides." };
const textBlock: MessageBlock = { kind: "text", text: "Here you go." };
const liveActivity: MessageBlock = { kind: "progress", text: "Using shell", activity: true };
const narration: MessageBlock = { kind: "progress", text: "Let me check that." };

describe("tool step count", () => {
  it("sums each row's count", () => {
    expect(toolStepCount([{ count: 1 }, { count: 3 }])).toBe(4);
    expect(toolStepCount([])).toBe(0);
  });
});

describe("work line render decisions", () => {
  it("always renders a steps block and never thinking or tool activity", () => {
    expect(shouldRenderToolCard(stepsBlock)).toBe(true);
    expect(shouldRenderToolCard(thinkingBlock)).toBe(false);
    expect(shouldRenderToolCard(textBlock)).toBe(false);
    expect(shouldRenderToolCard(liveActivity)).toBe(false);
  });

  it("keeps text order and drops hidden activity", () => {
    const blocks = [textBlock, stepsBlock, thinkingBlock, liveActivity, narration];
    expect(renderableMessageBlocks(blocks)).toEqual([textBlock, stepsBlock, narration]);
    expect(messageHasVisibleBlocks([liveActivity, thinkingBlock])).toBe(false);
    expect(messageHasVisibleBlocks([stepsBlock])).toBe(true);
  });

  it("treats a message of only work lines as narration between messages", () => {
    expect(isToolOnlyNarration([liveActivity, stepsBlock])).toBe(true);
    expect(isToolOnlyNarration([thinkingBlock, stepsBlock])).toBe(true);
    expect(isToolOnlyNarration([stepsBlock, textBlock])).toBe(false);
    expect(isToolOnlyNarration([liveActivity])).toBe(false);
  });
});

describe("a retired import checklist", () => {
  const item = { kind: "routine" as const, routineId: "routine-1", name: "morning" };
  const retired: MessageBlock[] = [
    // As Undo leaves it now, and as a marked one written before items were emptied.
    { kind: "import_setup", items: [], undone: true },
    { kind: "import_setup", items: [item], undone: true },
    { kind: "import_setup", items: [] },
  ];

  it("gives its message no row", () => {
    for (const block of retired) {
      expect(messageHasVisibleBlocks([block])).toBe(false);
      expect(renderableMessageBlocks([block])).toEqual([]);
    }
  });

  it("still shows a live checklist and anything beside a retired one", () => {
    const live: MessageBlock = { kind: "import_setup", items: [item] };
    expect(messageHasVisibleBlocks([live])).toBe(true);
    expect(renderableMessageBlocks([retired[0]!, textBlock])).toEqual([textBlock]);
  });
});
