// @vitest-environment jsdom

import type { Bot } from "@rakazo/contracts";
import { flush } from "@rakazo/core/test-async";
import type * as UiWeb from "@rakazo/ui-web";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps, ReactNode } from "react";
import { act } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLabs } from "../../../lib/bootstrap";
import { subscribeComposerOffer } from "../../../lib/composer/composer-draft";

const updateSpeech = vi.fn(async (_input: unknown) => ({}));
vi.mock("../../../lib/query/rpc", () => {
  const rpc = {
    // No earlier versions of the computer's files to restore.
    computer: {
      status: vi.fn(async () => ({ state: "stopped" })),
      homeVersions: vi.fn(async () => []),
    },
    memory: { list: vi.fn(async () => []) },
    botAvatars: { generation: vi.fn(async () => ({ available: false })) },
    voice: { voices: vi.fn(async () => []) },
    models: {
      credentials: vi.fn(async () => []),
      list: vi.fn(async () => []),
    },
    me: vi.fn(async () => ({})),
    spacePolicy: {
      get: vi.fn(async () => ({
        model: null,
        membersCreateBots: true,
        allowedTools: null,
        canEdit: true,
      })),
    },
    // This server receives no email, so the panel offers no address.
    bots: {
      browserEgress: vi.fn(async () => ({ available: false, setting: null })),
      emailAddress: vi.fn(async () => null),
      get: vi.fn(async () => bot),
      abilities: vi.fn(async () => ({ botId: bot.id, canEdit: true, apps: [] })),
      changes: vi.fn(async () => []),
      update: (input: unknown) => updateSpeech(input),
    },
  };
  return {
    rpc,
    rpcForSpace: () => rpc,
    createSpaceRpc: () => rpc,
    selectedSpaceId: () => null,
  };
});
vi.mock("./bot-files", () => ({ BotFiles: () => null }));
vi.mock("./bot-profile-header", () => ({
  BotOnEdge: () => null,
  BotProfileHeader: ({
    name,
    editLook,
    onTabChange,
  }: {
    name: ReactNode;
    editLook: ReactNode;
    onTabChange: (tab: "settings" | "options") => void;
  }) => (
    <div data-testid="bot-profile-header">
      {editLook}
      {name}
      <button
        type="button"
        data-testid="bot-settings-open"
        onClick={() => onTabChange("options")}
      />
      <button
        type="button"
        data-testid="bot-profile-open"
        onClick={() => onTabChange("settings")}
      />
    </div>
  ),
}));
vi.mock("@rakazo/ui-web", async (importOriginal) => ({
  OptionSelect: (await importOriginal<typeof UiWeb>()).OptionSelect,
  clayVars: () => ({}),
  SectionHeading: ({ variant, ...props }: ComponentProps<"h3"> & { variant?: string }) => (
    <h3 data-variant={variant} {...props} />
  ),
  Button: ({
    variant: _variant,
    size: _size,
    ...props
  }: ComponentProps<"button"> & { variant?: string; size?: string }) => <button {...props} />,
  Input: (props: ComponentProps<"input">) => <input {...props} />,
  Textarea: (props: ComponentProps<"textarea">) => <textarea {...props} />,
  Switch: ({
    checked,
    onCheckedChange,
    ...props
  }: ComponentProps<"button"> & {
    checked?: boolean;
    onCheckedChange?: (checked: boolean) => void;
  }) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange?.(!checked)}
      {...props}
    />
  ),
  DropdownMenu: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: ReactNode }) => (
    <button type="button">{children}</button>
  ),
  DropdownMenuContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DropdownMenuItem: ({
    variant: _variant,
    ...props
  }: ComponentProps<"button"> & { variant?: string }) => <button type="button" {...props} />,
  Popover: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  PopoverTrigger: (props: ComponentProps<"button">) => <button type="button" {...props} />,
  PopoverContent: () => null,
  Field: ({ children, ...props }: ComponentProps<"div"> & { orientation?: string }) => (
    <div {...props}>{children}</div>
  ),
  FieldLabel: ({ children, htmlFor, ...props }: ComponentProps<"label">) => (
    <label htmlFor={htmlFor} {...props}>
      {children}
    </label>
  ),
  ListSearchInput: () => null,
}));
vi.mock("./memory-suggestions-section", () => ({ MemorySuggestionsSection: () => null }));
vi.mock("../../space/ScratchpadSection", () => ({ ScratchpadSection: () => null }));
vi.mock("../../space/KnowledgeSection", () => ({ KnowledgeSection: () => null }));
vi.mock("./avatar-studio-popover", () => ({
  AvatarStudioPopover: ({ onGenerate }: { onGenerate?: () => void }) =>
    onGenerate ? (
      <button type="button" onClick={onGenerate}>
        Generate
      </button>
    ) : null,
}));
vi.mock("../../../components/pages/PagesList", () => ({ PagesList: () => null }));

import type { BotPanelView } from "../right-panel-state";
import { BotSettings } from "./bot-panel";

const bot = {
  id: "bot-1",
  spaceId: "space-1",
  name: "Ada",
  title: "Helper",
  description: "Helps",
  instructions: "Helps",
  color: "ink",
  notifyOnFinish: true,
  pinned: false,
  sectionId: null,
  archivedAt: null,
  unread: false,
  parentBotId: null,
  memoryScope: null,
  threadId: "thread-1",
  preview: "",
  status: "idle",
  computerMode: "dedicated",
  fleetManagement: true,
  updatedAt: "2026-09-01T00:00:00.000Z",
  createdAt: "2026-09-01T00:00:00.000Z",
  voiceId: null,
  autoSpeak: false,
  modelProvider: null,
  modelId: null,
  thinkingLevel: null,
  teamChatAmbientEnabled: false,
  teamChatRules: "",
  disabledBuiltinTools: ["remember"],
  webhookConfigured: false,
  spawnKey: null,
} as Bot;

let container: HTMLDivElement;
let root: Root;
let queryClient: QueryClient;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  queryClient.clear();
  container.remove();
});

type SavePatch = {
  disabledBuiltinTools?: string[];
  name?: string;
  title?: string;
  fleetManagement?: boolean;
};

function setField(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

async function toolOptions(picker: HTMLElement) {
  await act(async () => picker.click());
  return [...document.querySelectorAll<HTMLElement>('[role="option"]')];
}

async function _submitToolName(picker: HTMLElement, label: string) {
  const option = (await toolOptions(picker)).find((entry) => entry.textContent === label);
  await act(async () => option?.click());
  await act(flush);
}

async function renderSettings(
  onSave: (patch: SavePatch) => Promise<void>,
  currentBot = bot,
  view?: BotPanelView,
) {
  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <BotSettings
          view={view}
          focusModel={1}
          bot={currentBot}
          onSave={onSave}
          onExport={async () => undefined}
          onClear={() => undefined}
        />
      </QueryClientProvider>,
    );
  });
  await act(flush);
}

it("changes meeting speech independently without overwriting the other audience", async () => {
  const { rpc } = await import("../../../lib/query/rpc");
  vi.mocked(rpc.bots.get).mockResolvedValueOnce({
    ...bot,
    meetingVoiceAvailable: true,
    speakInInternalMeetings: true,
    speakInExternalMeetings: false,
  });
  await renderSettings(async () => undefined, bot, "options");
  const external = container.querySelector<HTMLButtonElement>('[id$="-external-speech"]');
  expect(container.querySelector('[id$="-internal-speech"]')?.getAttribute("aria-checked")).toBe(
    "true",
  );
  expect(external?.getAttribute("aria-checked")).toBe("false");
  await act(async () => external?.click());
  expect(updateSpeech).toHaveBeenCalledWith({ botId: bot.id, speakInExternalMeetings: true });
});

describe("BotSettings everyday settings", () => {
  it("saves each change on its own, whatever the bot had before", async () => {
    const onSave = vi.fn<(patch: SavePatch) => Promise<void>>(async () => undefined);
    await renderSettings(onSave, {
      ...bot,
      dailyCheckIns: false,
      crossSpaceCommunication: false,
      fleetManagement: false,
    });
    for (const [row, patch] of [
      ["-fleet-management", { fleetManagement: true }],
      ["-cross-space", { crossSpaceCommunication: true }],
      ["-daily-check-ins", { dailyCheckIns: true }],
    ] as const) {
      const toggle = container.querySelector<HTMLButtonElement>(`[id$="${row}"]`)!;
      expect(toggle.getAttribute("aria-checked")).toBe("false");
      await act(async () => toggle.click());
      await flush();
      expect(onSave).toHaveBeenLastCalledWith(patch);
      expect(container.querySelector(`[id$="${row}"]`)?.getAttribute("aria-checked")).toBe("true");
    }
  });

  it("offers short texts as soon as the account turns that lab on", async () => {
    const onSave = vi.fn<(patch: SavePatch) => Promise<void>>(async () => undefined);
    await renderSettings(onSave);
    expect(container.querySelector('[id$="-brief-updates"]')).toBeNull();
    await act(async () => setLabs(["brief_updates"]));
    const menu = container.querySelector<HTMLElement>('[id$="-brief-updates"]')!;
    expect(menu.textContent).toBe("Full messages");
    await act(async () => menu.click());
    const short = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (option) => option.textContent === "Short texts",
    );
    await act(async () => short!.click());
    await flush();
    expect(onSave).toHaveBeenLastCalledWith({ replyMode: "messages" });
    setLabs([]);
  });
});

it("omits projected identity values on unrelated saves but commits explicit inline edits", async () => {
  const onSave = vi.fn<(patch: SavePatch) => Promise<void>>(async () => undefined);
  await renderSettings(onSave, { ...bot, name: "Бот" });
  await act(async () =>
    container.querySelector<HTMLButtonElement>('[id$="-notify-finish"]')!.click(),
  );
  expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("name");
  await act(async () =>
    container.querySelector<HTMLButtonElement>('[aria-label="Edit name"]')!.click(),
  );
  const input = container.querySelector<HTMLInputElement>('[aria-label="Name"]')!;
  await act(async () => setField(input, "SupportBot2026"));
  await act(async () =>
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })),
  );
  expect(onSave.mock.calls[1]?.[0]).toMatchObject({ name: "SupportBot2026" });
});

it("puts the picture request in the chat's composer and closes the panel", async () => {
  const { rpc } = (await import("../../../lib/query/rpc")) as unknown as {
    rpc: { botAvatars: Record<string, ReturnType<typeof vi.fn>> };
  };
  rpc.botAvatars.generation!.mockResolvedValueOnce({ available: true });
  const offered = vi.fn();
  const unsubscribe = subscribeComposerOffer(`bot:${bot.id}`, offered);
  const onClose = vi.fn();
  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <BotSettings
          focusModel={1}
          bot={bot}
          onSave={vi.fn(async () => undefined)}
          onExport={async () => undefined}
          onClear={() => undefined}
          onClose={onClose}
        />
      </QueryClientProvider>,
    );
  });
  await act(flush);
  const generate = [...document.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "Generate",
  );
  await act(async () => generate!.click());
  await act(flush);
  unsubscribe();
  expect(offered).toHaveBeenCalledWith(expect.stringContaining("profile picture"));
  expect(onClose).toHaveBeenCalled();
});

it("offers Share as template only to the member who made the bot", async () => {
  const { rpc } = (await import("../../../lib/query/rpc")) as unknown as {
    rpc: { me: ReturnType<typeof vi.fn> };
  };
  rpc.me.mockResolvedValue({ userId: "user-1", templateSharingEnabled: true });
  const offered = () =>
    [...document.querySelectorAll("button, [role='menuitem']")].some(
      (item) => item.textContent?.trim() === "Share as template",
    );

  await renderSettings(
    vi.fn(async () => undefined),
    { ...bot, ownerId: "user-2" },
  );
  expect(offered()).toBe(false);
  await act(async () => root.unmount());
  root = createRoot(container);
  await renderSettings(
    vi.fn(async () => undefined),
    { ...bot, ownerId: "user-1" },
  );
  expect(offered()).toBe(true);
  rpc.me.mockResolvedValue({});
});
