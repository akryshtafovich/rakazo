// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import type { Bot } from "@rakazo/contracts";
import { deferred } from "@rakazo/core/test-async";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  restoreInstructions: vi.fn(),
  update: vi.fn(),
  get: vi.fn(),
  list: vi.fn(),
  changes: vi.fn(),
}));
vi.mock("../../../lib/query/rpc", () => {
  const rpc = { bots: api };
  return { rpc, rpcForSpace: () => rpc, createSpaceRpc: () => rpc, selectedSpaceId: () => null };
});

import { useSpaceQueries } from "../../../lib/query/query";
import { InstructionSettings } from "./instruction-settings";

const detail = { id: "fixture", instructions: "Current" } as Bot;
const bot = detail;
const fromChat = {
  id: "change-1",
  changes: [{ field: "instructions", before: "Current", after: "Current\nSign off as Juno." }],
  source: "chat" as const,
  messageId: "message-1",
  threadId: "thread-1",
  versionId: "version",
  createdAt: "2026-10-01T09:44:00Z",
};

/** Another screen that lists the space's bots. */
function Roster() {
  useQuery(useSpaceQueries().bots.list.queryOptions());
  return null;
}

let host: HTMLDivElement;
let root: Root;
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  i18n.loadAndActivate({ locale: "en", messages: {} });
  for (const call of Object.values(api)) call.mockReset();
  api.list.mockResolvedValue([bot]);
  api.get.mockResolvedValue(detail);
  api.changes.mockResolvedValue([fromChat]);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root.render(
      <MemoryRouter>
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <Roster />
          <InstructionSettings bot={bot} />
        </QueryClientProvider>
      </MemoryRouter>,
    ),
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const field = () => host.querySelector("textarea")!;
async function edit(value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
      field(),
      value,
    );
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const leave = () =>
  act(async () => field().dispatchEvent(new FocusEvent("focusout", { bubbles: true })));

it("lists a change from chat with its message and restores it against the current text", async () => {
  const list = await vi.waitFor(() => {
    const changes = host.querySelector('[data-testid="instruction-changes"]');
    expect(changes).not.toBeNull();
    return changes!;
  });
  expect(list.textContent).toContain("Added “Sign off as Juno.”");
  expect(list.textContent).toMatch(/In chat, .*See message/);
  expect(list.querySelector("a")?.getAttribute("href")).toBe("/app/fixture?m=message-1");
  api.restoreInstructions.mockResolvedValue({ ...detail, instructions: "Earlier" });
  await act(async () =>
    [...list.querySelectorAll("button")]
      .find((button) => button.textContent === "Restore")!
      .click(),
  );
  expect(api.restoreInstructions).toHaveBeenCalledWith({
    botId: "fixture",
    versionId: "version",
    expectedInstructions: "Current",
  });
  expect(host.querySelector("textarea")?.value).toBe("Earlier");
});

it("holds the field while an edit saves, then reads the bots again", async () => {
  const saving = deferred<Bot>();
  api.update.mockReturnValue(saving.promise);
  await edit("Edited");
  await leave();
  expect(api.update.mock.calls).toEqual([
    [{ botId: "fixture", instructions: "Edited", expectedInstructions: "Current" }],
  ]);
  expect(field().disabled).toBe(true);

  await act(async () => saving.resolve({ ...bot, instructions: "Edited" }));
  await vi.waitFor(() => expect(field().disabled).toBe(false));
  expect(api.list).toHaveBeenCalledTimes(2);
  expect(field().value).toBe("Edited");
});

it("says why an edit was not saved, keeps it and offers the field again", async () => {
  api.update.mockRejectedValue(new TypeError("Failed to fetch"));
  await edit("Edited");
  await leave();
  await vi.waitFor(() => expect(host.textContent).toContain("Could not reach the server"));
  expect(field().disabled).toBe(false);
  expect(field().value).toBe("Edited");
  expect(api.list).toHaveBeenCalledTimes(1);
});
