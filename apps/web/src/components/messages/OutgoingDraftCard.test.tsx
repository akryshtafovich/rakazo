// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import type { MessageBlock } from "@rakazo/contracts";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createQueryRoot } from "../../lib/query/query-root.test-support";
import { OutgoingDraftCard } from "./OutgoingDraftCard";

type Ask = Extract<MessageBlock, { kind: "ask" }>;

const email: Ask = {
  kind: "ask",
  text: "Send this email?",
  approvalEffectId: "effect-1",
  status: "pending",
  outgoingDraft: {
    source: "Gmail",
    values: { kind: "email", to: "lena@example.com", subject: "Friday", body: "See you then." },
    keys: { to: "to", subject: "subject", body: "body" },
  },
  actions: [
    { id: "allow", label: "Send" },
    { id: "always", label: "Always" },
    { id: "deny", label: "Discard" },
  ],
  ability: { botId: "bot-1", actionId: "gmail.send", label: "Send email", appName: "Gmail" },
} as Ask;

let host: HTMLDivElement;
let root: ReturnType<typeof createQueryRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  i18n.loadAndActivate({ locale: "en", messages: {} });
  host = document.createElement("div");
  document.body.append(host);
  root = createQueryRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const button = (name: string) =>
  [...host.querySelectorAll("button")].find((item) => item.textContent === name);

function draw(props: Partial<Parameters<typeof OutgoingDraftCard>[0]> = {}) {
  const onAnswer = vi.fn(async () => undefined);
  act(() =>
    root.render(
      <OutgoingDraftCard block={email} canAnswer botName="Juno" onAnswer={onAnswer} {...props} />,
    ),
  );
  return onAnswer;
}

it("shows the email as it goes out and sends an edited subject as `edited`", async () => {
  const onAnswer = draw();
  expect(host.textContent).toContain("lena@example.com");
  expect(host.textContent).toContain("Friday");
  expect(host.querySelector("input, textarea")).toBeNull();
  act(() => button("Edit")!.click());
  const subject = host.querySelector<HTMLInputElement>("input")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
      subject,
      "Friday at 10",
    );
    subject.dispatchEvent(new Event("input", { bubbles: true }));
  });
  // "Always" sends the bot's own draft, so it is not offered over an edit.
  expect(button("Always let Juno send email")).toBeUndefined();
  await act(async () => button("Send")!.click());
  expect(onAnswer).toHaveBeenCalledWith("allow", {
    edited: { ...email.outgoingDraft!.values, subject: "Friday at 10" },
  });
});

it("allows the action for this bot and folds to a line with Undo and Change", async () => {
  const onAnswer = vi.fn(async () => ({
    ability: {
      botId: "bot-1",
      actionId: "gmail.send",
      level: "allow" as const,
      previousLevel: "ask" as const,
    },
  }));
  const onOpenAbilities = vi.fn();
  draw({ onAnswer, onOpenAbilities });
  await act(async () => button("Always let Juno send email")!.click());
  expect(onAnswer).toHaveBeenCalledWith("always", { alwaysFor: "bot" });
  expect(host.textContent).toContain("Sent·Email to lena@example.com");
  expect(host.textContent).toContain("Juno can now send email without asking");
  act(() => button("Change")!.click());
  expect(onOpenAbilities).toHaveBeenCalledOnce();
  expect(button("Undo")).toBeDefined();
});

it("offers no Always without an ability", () => {
  draw({ block: { ...email, ability: undefined } });
  expect(host.textContent).not.toContain("Always let");
});

it("hands Don't send to the composer, then denies without a reason on Just don't send", async () => {
  const onDecline = vi.fn();
  const onAnswer = draw({ onDecline });
  act(() => button("Don't send")!.click());
  expect(onDecline).toHaveBeenCalledOnce();
  expect(onAnswer).not.toHaveBeenCalled();
  draw({ onDecline, declining: true, onAnswer });
  await act(async () => button("Just don't send")!.click());
  expect(onAnswer).toHaveBeenCalledWith("deny", undefined);
  expect(host.textContent).toContain("Not sent·Email to lena@example.com");
});
