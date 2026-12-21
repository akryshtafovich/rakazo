// @vitest-environment jsdom

import type { Bot } from "@rakazo/contracts";
import { BOT_COLORS } from "@rakazo/contracts";
import type * as UiWeb from "@rakazo/ui-web";
import type { ComponentProps, ReactNode } from "react";
import { act } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@rakazo/ui-web", async (importOriginal) => {
  const actual = await importOriginal<typeof UiWeb>();
  const Plain = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    ...actual,
    BotAvatar: () => null,
    Input: (props: Record<string, unknown>) => <input {...props} />,
    GroupAvatar: () => null,
    Button: ({
      variant: _v,
      size: _s,
      ...props
    }: ComponentProps<"button"> & Record<string, unknown>) => <button type="button" {...props} />,
    Dialog: ({ open, children }: { open: boolean; children?: ReactNode }) =>
      open ? <div role="dialog">{children}</div> : null,
    DialogContent: Plain,
    DialogHeader: Plain,
    DialogTitle: Plain,
  };
});
vi.mock("../../../components/IconTooltip", () => ({
  IconTooltip: ({ children }: { children: ReactNode }) => children,
}));

import { ChatHeader } from "./chat-header";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete window.rakazoDesktop;
  vi.unstubAllGlobals();
});

function renderHeader({ inGroup = false, bot = {} as Partial<Bot>, failed = false } = {}) {
  act(() =>
    root.render(
      <MemoryRouter>
        <ChatHeader
          inGroup={inGroup}
          failed={failed}
          active={
            inGroup
              ? undefined
              : ({
                  id: "bot-1",
                  name: "Helper",
                  color: BOT_COLORS[0],
                  status: "idle",
                  ...bot,
                } as Bot)
          }
          activeGroup={undefined}
          activeSnapshot={null}
          panelOpen={false}
          onOpenNavigation={() => undefined}
          onTogglePanel={() => undefined}
        />
      </MemoryRouter>,
    ),
  );
}

it("clears the macOS traffic lights beside Open navigation on a narrow desktop window", () => {
  window.rakazoDesktop = { platform: "darwin" } as never;
  renderHeader();
  const spacer = container.querySelector<HTMLElement>('[aria-hidden="true"].app-drag');
  expect(spacer?.style.width).toBe("72px");

  delete window.rakazoDesktop;
  renderHeader();
  expect(container.querySelector('[aria-hidden="true"].app-drag')).toBeNull();
});

it.each([
  [{ presence: { state: "waiting" } }, false, "Waiting for you"],
  [{ presence: { state: "working" } }, false, "Working"],
  [{ presence: { state: "ready", computerAsleep: true } }, false, "Ready"],
  [{ status: "running" }, false, "Working"],
  [{ status: "waiting_input" }, false, "Waiting for you"],
  [{ presence: { state: "ready" } }, true, "Could not finish"],
] as const)("says the bot's one status word for %o", (bot, failed, word) => {
  renderHeader({ bot: bot as Partial<Bot>, failed });
  expect(container.querySelector('[data-testid="chat-state"]')?.textContent).toBe(word);
});
