// @vitest-environment jsdom
import type { MessageBlock } from "@rakazo/contracts";
import { act } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RequestSlip } from "./request-slip";

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const bot = { id: "bot-1", color: "#4C8DF6" };
const ask: MessageBlock = { kind: "ask", text: "Which **city**?", status: "pending" };
const draw = (block: MessageBlock, held: boolean) =>
  act(() =>
    root.render(
      <RequestSlip block={block} bot={bot} canAnswer held={held}>
        <input aria-label="answer" />
      </RequestSlip>,
    ),
  );

it("keeps a half-written answer when a newer request takes the bot", () => {
  draw(ask, true);
  const input = container.querySelector("input")!;
  input.value = "Lis";
  expect(container.querySelector("[data-held]")).not.toBeNull();
  draw(ask, false);
  expect(container.querySelector("[data-held]")).toBeNull();
  expect(container.querySelector("input")).toBe(input);
});

it("folds an answered request to one line that opens again", () => {
  draw({ ...ask, status: "answered", answer: "Lisbon" }, false);
  const line = container.querySelector<HTMLButtonElement>(
    '[data-testid="settled-request"] button',
  )!;
  expect(line.textContent).toBe("Which city?Lisbon");
  expect(container.querySelector("input")).toBeNull();
  act(() => line.click());
  expect(container.querySelector("input")).not.toBeNull();
});
