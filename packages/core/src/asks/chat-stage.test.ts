import type { MessageBlock } from "@rakazo/contracts";
import { expect, it } from "vitest";
import { chatStage, isFirstChat } from "./chat-stage.js";

const ask: MessageBlock = { kind: "ask", text: "Send it?" };
const file = { kind: "file", name: "menu.pdf" } as MessageBlock;
const choice: MessageBlock = { kind: "choice", question: "Start with?", options: [] };
const say = (id: string, role: "bot" | "user", ...blocks: MessageBlock[]) => ({ id, role, blocks });

it("holds up the newest request this person can answer", () => {
  const messages = [say("old", "bot", ask), say("new", "bot", ask), say("theirs", "bot", ask)];
  expect(chatStage(messages, new Set(["old", "new"])).request).toBe("new");
});

it("keeps a request a run waits for, but puts down an offer the person wrote past", () => {
  const answerable = new Set(["m"]);
  const after = say("u", "user", { kind: "text", text: "Later" });
  expect(chatStage([say("m", "bot", ask), after], answerable).request).toBe("m");
  expect(chatStage([say("m", "bot", choice)], answerable).request).toBe("m");
  expect(chatStage([say("m", "bot", choice), after], answerable).request).toBeUndefined();
});

it("shows the newest bot file unless an open request came after it", () => {
  const files = [say("a", "bot", file), say("b", "bot", file), say("mine", "user", file)];
  expect(chatStage(files, new Set()).file).toBe("b");
  expect(chatStage([...files, say("q", "bot", ask)], new Set(["q"]))).toEqual({ request: "q" });
});

it("is a first chat until the person writes or answers the opening question", () => {
  const chat = (...messages: ReturnType<typeof say>[]) => ({ messages, olderCursor: null });
  const opening = say("m", "bot", choice);
  expect(isFirstChat(chat())).toBe(true);
  expect(isFirstChat(chat(opening))).toBe(true);
  expect(isFirstChat(chat(opening, say("u", "user", file)))).toBe(false);
  expect(isFirstChat(chat(say("m", "bot", { ...choice, answerId: "a" } as MessageBlock)))).toBe(
    false,
  );
  expect(isFirstChat({ ...chat(), olderCursor: 4 })).toBe(false);
});
