import type { MessageBlock, ThreadSnapshot } from "@rakazo/contracts";
import { describe, expect, it } from "vitest";
import { chatStage, isFirstChat } from "./chat-stage";

const message = (id: string, role: "bot" | "user", ...blocks: MessageBlock[]) =>
  ({ id, role, blocks }) as ThreadSnapshot["messages"][number];
const ask: MessageBlock = { kind: "ask", text: "Which one?", status: "pending" };
const choice: MessageBlock = {
  kind: "choice",
  question: "What first?",
  options: [{ id: "a", letter: "A", label: "Mail" }],
};
const file = (artifactId: string): MessageBlock => ({
  kind: "file",
  artifactId,
  name: "plan.md",
  mimeType: "text/markdown",
  size: 10,
});
const text: MessageBlock = { kind: "text", text: "Hello" };

describe("chatStage", () => {
  it("holds only the newest open request and puts down the file above it", () => {
    const messages = [
      message("1", "bot", ask),
      message("2", "bot", file("a")),
      message("3", "bot", text, ask),
    ];
    expect(chatStage(messages, new Set(["1", "3"]))).toEqual({
      held: { messageId: "3", index: 1 },
    });
  });

  it("shows only the newest file as a sheet, also after an open request", () => {
    const messages = [
      message("1", "bot", file("a")),
      message("2", "bot", ask),
      message("3", "bot", file("b")),
    ];
    expect(chatStage(messages, new Set(["2"]))).toEqual({
      held: { messageId: "2", index: 0 },
      sheet: { messageId: "3", index: 0 },
    });
  });

  it("leaves a request nobody here can answer, and a file the person sent, off the stage", () => {
    expect(
      chatStage([message("1", "user", file("a")), message("2", "bot", ask)], new Set()),
    ).toEqual({});
  });

  it("puts a choice down once the person writes past it, but never a question a run waits on", () => {
    const after = message("2", "user", text);
    expect(chatStage([message("1", "bot", choice), after], new Set()).held).toBeUndefined();
    expect(chatStage([message("1", "bot", ask), after], new Set(["1"])).held).toEqual({
      messageId: "1",
      index: 0,
    });
  });
});

describe("isFirstChat", () => {
  const chat = (over: Partial<ThreadSnapshot>): ThreadSnapshot => ({
    threadId: "t",
    cursor: 0,
    messages: [],
    olderCursor: null,
    run: null,
    botId: "b",
    ...over,
  });
  it("is an empty bot chat or only its opening question", () => {
    expect(isFirstChat(chat({}))).toBe(true);
    expect(isFirstChat(chat({ messages: [message("1", "bot", choice)] }))).toBe(true);
    expect(isFirstChat(chat({ groupId: "g" }))).toBe(false);
    expect(isFirstChat(chat({ messages: [message("1", "bot", text)] }))).toBe(false);
    expect(
      isFirstChat(chat({ messages: [message("1", "user", text), message("2", "bot", choice)] })),
    ).toBe(false);
  });
});
