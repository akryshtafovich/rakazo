// @vitest-environment jsdom

import type { BotAvatarSet, Space } from "@rakazo/contracts";
import { BOT_COLORS } from "@rakazo/contracts";
import type { ExistingBotLook } from "@rakazo/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { act } from "react";
import { createRoot as createReactRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { spaceQueries } from "../../../lib/query/query";
import type { CreateBotDialogInput } from "./create-bot-dialog";

const suggestName = vi.hoisted(() =>
  vi.fn(async ({ job }: { job?: string }) => ({ name: job ? "Morning Owl" : "Scout" })),
);
vi.mock("../../../lib/query/rpc", async (importOriginal) => {
  // The Space's policy is set per test where it matters; elsewhere it never arrives.
  const rpc = { bots: { suggestName }, spacePolicy: { get: () => new Promise(() => undefined) } };
  return {
    ...(await importOriginal<typeof import("../../../lib/query/rpc")>()),
    rpc,
    rpcForSpace: () => rpc,
    createSpaceRpc: () => rpc,
  };
});

import { CreateBotDialog } from "./create-bot-dialog";

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function render(
  onCreate: (input: CreateBotDialogInput) => Promise<void>,
  avatarSet: BotAvatarSet = "organic",
  spaces: Space[] = [],
  currentSpaceId: string | null = spaces[0]?.id ?? null,
  bots: readonly ExistingBotLook[] = [],
  onImport?: () => void,
) {
  await act(async () => {
    root.render(
      <CreateBotDialog
        avatarSet={avatarSet}
        bots={bots}
        spaces={spaces}
        currentSpaceId={currentSpaceId}
        onCancel={() => undefined}
        onCreate={onCreate}
        onImport={onImport}
      />,
    );
  });
}

const twoSpaces = [
  { id: "space-a", name: "Alpha" },
  { id: "space-b", name: "Beta" },
] as Space[];

function button(name: string) {
  const found = [...document.querySelectorAll("button")].find(
    (element) => element.getAttribute("aria-label") === name || element.textContent === name,
  );
  if (!found) throw new Error(`No button ${name}`);
  return found;
}

const field = (label: string) => {
  const id = [...document.querySelectorAll("label")]
    .find((element) => element.textContent === label)
    ?.getAttribute("for");
  return document.getElementById(id!) as HTMLInputElement | HTMLTextAreaElement;
};
const typeJob = (value: string) => type(field("What should it do?"), value);
const typeName = (value: string) => type(field("Name"), value);
const color = (hex: string) =>
  document.querySelector<HTMLInputElement>(`input[aria-label="Color ${hex}"]`)!;

async function type(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** Waits out the pause before the name follows the job. */
const suggested = (name: string) =>
  vi.waitFor(() => expect(field("Name").getAttribute("placeholder")).toBe(name));

async function click(element: HTMLElement) {
  await act(async () => {
    element.click();
  });
}

describe("CreateBotDialog", () => {
  it("keeps a member from creating a bot in a Space where only its owner can", async () => {
    queryClient.setQueryData(spaceQueries(null, "space-b").spacePolicy.get.queryKey(), {
      model: null,
      membersCreateBots: false,
      allowedTools: null,
      canEdit: false,
    });
    await render(async () => undefined, "organic", twoSpaces, "space-b");
    await typeJob("Find suppliers");
    await typeName("Scout");
    expect(button("Create").disabled).toBe(true);
  });

  it("asks what it should do first and creates with the job and the suggested name", async () => {
    const onCreate = vi.fn(async (_input: CreateBotDialogInput) => undefined);
    await render(onCreate);
    await vi.waitFor(() => expect(document.activeElement).toBe(field("What should it do?")));
    expect(button("Create").disabled).toBe(true);
    await typeJob("   ");
    expect(button("Create").disabled).toBe(true);
    await typeJob("  Tell me what is on my calendar  ");
    await suggested("Morning Owl");
    expect(suggestName).toHaveBeenLastCalledWith(
      { job: "Tell me what is on my calendar" },
      expect.anything(),
    );
    await click(button("Create"));
    expect(onCreate.mock.lastCall?.[0]).toMatchObject({
      name: "Morning Owl",
      job: "Tell me what is on my calendar",
    });
    expect(onCreate.mock.lastCall?.[0]).not.toHaveProperty("description");
  });

  it("fills the job from a template chip and keeps a typed name over the suggestion", async () => {
    const onCreate = vi.fn(async (_input: CreateBotDialogInput) => undefined);
    await render(onCreate);
    await click(button("Inbox triage"));
    expect(field("What should it do?").value).toMatch(/email/);
    await typeName("Postie");
    await click(button("Create"));
    expect(onCreate.mock.lastCall?.[0]).toMatchObject({ name: "Postie" });
  });

  it("offers colours but no shapes, and keeps the drawn shape with a picked colour", async () => {
    const onCreate = vi.fn(async (_input: CreateBotDialogInput) => undefined);
    await render(onCreate);
    expect(document.querySelector('button[aria-label="wedge"]')).toBeNull();
    await click(color("#FF781C"));
    await typeJob("Find suppliers");
    await typeName("Scout");
    await click(button("Create"));
    expect(onCreate.mock.lastCall?.[0]?.color).toMatch(/^#FF781C::shape_\d$/);
  });

  it("moves Import into the dialog", async () => {
    const onImport = vi.fn();
    await render(async () => undefined, "organic", [], null, [], onImport);
    await click(button("Import a bot"));
    expect(onImport).toHaveBeenCalledOnce();
  });

  it("hides the space selector when the account has one space", async () => {
    await render(async () => undefined, "organic", [twoSpaces[0]!]);
    expect(document.querySelector('[data-testid="create-bot-space"]')).toBeNull();
  });

  it("offers a space selector and creates in the current space by default", async () => {
    const onCreate = vi.fn(async (_input: CreateBotDialogInput) => undefined);
    await render(onCreate, "organic", twoSpaces, "space-b");
    expect(document.querySelector('[data-testid="create-bot-space"]')?.textContent).toBe("Beta");
    await typeJob("Find suppliers");
    await typeName("Scout");
    await click(button("Create"));
    expect(onCreate.mock.lastCall?.[0]).not.toHaveProperty("spaceId");
  });

  it("starts with a least-used color from the existing bots", async () => {
    const onCreate = vi.fn(async (_input: CreateBotDialogInput) => undefined);
    const unused = BOT_COLORS.at(-1)!;
    const existing = BOT_COLORS.slice(0, -1).map((value, index) => ({
      id: `bot-${index}`,
      color: value,
    }));
    await render(onCreate, "organic", [], null, existing);
    await typeJob("Find suppliers");
    await typeName("Scout");
    await click(button("Create"));
    expect(onCreate.mock.lastCall?.[0]).toMatchObject({
      color: expect.stringContaining(`${unused}::shape_`),
    });
  });

  it("uses the selected space's bots when switching spaces before picking a look", async () => {
    const onCreate = vi.fn(async (_input: CreateBotDialogInput) => undefined);
    const unusedInBeta = BOT_COLORS[0]!;
    const spacesWithBots = [
      {
        id: "space-a",
        name: "Alpha",
        bots: [{ id: "a-1", color: unusedInBeta }],
      },
      {
        id: "space-b",
        name: "Beta",
        bots: BOT_COLORS.slice(1).map((value, index) => ({ id: `b-${index}`, color: value })),
      },
    ] as Space[];
    await render(onCreate, "organic", spacesWithBots, "space-a");
    await click(document.querySelector<HTMLElement>('[data-testid="create-bot-space"]')!);
    const betaOption = [...document.querySelectorAll('[role="option"]')].find(
      (element) => element.textContent === "Beta",
    ) as HTMLElement;
    await click(betaOption);
    await typeJob("Find suppliers");
    await typeName("Scout");
    await click(button("Create"));
    expect(onCreate.mock.lastCall?.[0]).toMatchObject({
      spaceId: "space-b",
      color: expect.stringContaining(`${unusedInBeta}::shape_`),
    });
  });

  it("shows the error and stays open when creating fails", async () => {
    await render(async () => {
      throw new Error("Bot limit reached");
    });
    await typeJob("Find suppliers");
    await typeName("Scout");
    await click(button("Create"));
    expect(document.querySelector('[data-testid="create-bot-error"]')?.textContent).toBe(
      "Bot limit reached",
    );
    expect(document.querySelector('[data-testid="create-bot-dialog"]')).not.toBeNull();
  });
});

it("keeps the picked look through a failed create and a retry", async () => {
  const onCreate = vi
    .fn(async (_input: CreateBotDialogInput) => undefined)
    .mockRejectedValueOnce(new Error("Try again"));
  await render(onCreate, "graphic");
  await click(color("#00C972"));
  await typeJob("Find suppliers");
  await typeName("First name");
  await render(onCreate, "graphic");
  await click(button("Create"));
  const first = onCreate.mock.lastCall![0];
  await typeName("Retry name");
  await click(button("Create"));
  const second = onCreate.mock.lastCall![0];
  expect(first.id).toMatch(/^c[a-z0-9]{24}$/);
  expect(second.id).toBe(first.id);
  expect(second.color).toBe(first.color);
});

let queryClient: QueryClient;

/** Saves need a query client; each root gets its own. */
function createRoot(container: Element) {
  const root = createReactRoot(container);
  queryClient = new QueryClient();
  return {
    render: (node: ReactNode) =>
      root.render(<QueryClientProvider client={queryClient}>{node}</QueryClientProvider>),
    unmount: () => root.unmount(),
  };
}
