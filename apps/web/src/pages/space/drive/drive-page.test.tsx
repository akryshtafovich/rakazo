// @vitest-environment jsdom

import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import type { ArtifactFolderSummary, ListedArtifact } from "@rakazo/contracts";
import { deferred, flush } from "@rakazo/core/test-async";
import { TooltipProvider } from "@rakazo/ui-web";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  folders: vi.fn(),
  listSpace: vi.fn(),
  remove: vi.fn(),
  listVersions: vi.fn(),
  getById: vi.fn(),
}));
const computer = vi.hoisted(() => ({ files: vi.fn(), downloadFile: vi.fn(), status: vi.fn() }));
const rpcClient = vi.hoisted(() => ({ artifacts: api, computer, bootstrap: vi.fn() }));
const bots = vi.hoisted(() => [
  { id: "bot-1", name: "Writer", color: "#FF781C", status: "idle" },
  { id: "bot-2", name: "Scout", color: "#00C972", status: "idle" },
]);
vi.mock("../../../lib/query/rpc", () => ({
  rpc: rpcClient,
  rpcForSpace: () => rpcClient,
  createSpaceRpc: () => rpcClient,
  selectedSpaceId: () => null,
}));
vi.mock("../../../lib/bootstrap", () => ({ takeInitialBootstrap: async () => ({ bots }) }));

import { DrivePage } from "./drive-page";

function artifact(name: string, id: string, more: Partial<ListedArtifact> = {}): ListedArtifact {
  return {
    id,
    botId: "bot-1",
    groupId: null,
    runId: "run-1",
    name,
    description: null,
    mimeType: "text/markdown",
    size: 128,
    version: 1,
    createdAt: new Date().toISOString(),
    versionCount: 1,
    ...more,
  };
}

function folder(botId: string | null, sinceCount: number, newest: ListedArtifact[]) {
  return {
    botId,
    groupId: null,
    name: bots.find((bot) => bot.id === botId)?.name ?? null,
    color: null,
    fileCount: newest.length,
    latestName: newest[0]?.name ?? "",
    latestAt: newest[0]?.createdAt ?? "",
    made: { count: newest.length, sinceCount, newest },
  } satisfies ArtifactFolderSummary;
}

/** One sent file that opens with `content`. */
function sendFile(file: ListedArtifact, content: string) {
  api.listSpace.mockResolvedValue({ items: [file], nextCursor: null });
  api.listVersions.mockResolvedValue([file]);
  api.getById.mockResolvedValue({ ...file, contentBase64: btoa(content) });
}

let queryClient: QueryClient;
let container: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  i18n.loadAndActivate({ locale: "en", messages: {} });
  window.matchMedia = (() =>
    Object.assign(new EventTarget(), { matches: true })) as unknown as typeof window.matchMedia;
  for (const mock of [...Object.values(api), ...Object.values(computer)]) mock.mockReset();
  api.folders.mockResolvedValue([]);
  api.listSpace.mockResolvedValue({ items: [], nextCursor: null });
  api.listVersions.mockResolvedValue([]);
  computer.files.mockResolvedValue([]);
  computer.status.mockImplementation(async ({ botId }) => ({ botId, state: "running" }));
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

/** Folders, then the files in them, then an open file: each read follows the one before. */
const READS_IN_A_ROW = 4;
async function settle() {
  for (let read = 0; read < READS_IN_A_ROW; read += 1) {
    if (vi.isFakeTimers()) await act(async () => vi.advanceTimersByTimeAsync(0));
    else await act(flush);
  }
}

const rerender = () =>
  act(async () =>
    root.render(
      <I18nProvider i18n={i18n}>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <MemoryRouter initialEntries={[entry]}>
              <Routes>
                <Route path="/app/artifacts/:artifactId?" element={<DrivePage />} />
              </Routes>
            </MemoryRouter>
          </TooltipProvider>
        </QueryClientProvider>
      </I18nProvider>,
    ),
  );
let entry = "";

async function open(at: string) {
  entry = at;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await rerender();
  await settle();
}

async function close() {
  await act(async () => root.unmount());
  container.remove();
}

afterEach(async () => {
  await close();
  queryClient.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector);
const text = () => container.textContent ?? "";
const list = () => find("[data-drive-column]:last-child")?.textContent ?? "";
const heading = () => find("h1")?.textContent;
const back = () => find("a[aria-label='Back']")?.getAttribute("href");
const preview = () => find("[data-file-preview-body]");
const row = (name: string) => find<HTMLAnchorElement>(`[data-drive-row][title="${name}"]`);

async function click(element: HTMLElement | null | undefined) {
  await act(async () => element!.click());
  await settle();
}

async function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = document) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  await act(async () => target.dispatchEvent(event));
  await settle();
  return event;
}

async function type(label: string, value: string) {
  const input = find<HTMLInputElement>(`input[aria-label='${label}']`)!;
  await act(async () => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
  return input;
}

async function filterBy(label: string) {
  await click(find("button[aria-label='Filter sent files']"));
  await click(
    [...document.querySelectorAll<HTMLElement>("[role='menuitemradio']")].find(
      (item) => item.textContent === label,
    ),
  );
  await press("Escape", {}, find("[role='menu']") ?? document);
}

it("counts what was made today and opens a bot from its pocket", async () => {
  const plan = artifact("plan.md", "artifact-1", { description: "Start with number two." });
  api.folders.mockResolvedValue([folder("bot-1", 2, [plan]), folder(null, 1, [])]);
  computer.status.mockImplementation(async ({ botId }) => ({
    botId,
    state: botId === "bot-2" ? "suspended" : "stopped",
  }));
  await open("/app/artifacts");
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  expect(api.folders.mock.lastCall?.[0]).toEqual({ since: midnight.toISOString() });
  expect(heading()).toBe("Three things made for you today");
  expect(text()).toContain("Start with number two.");
  // Only a computer known to sleep closes its bot's eyes.
  expect(find('button[aria-label="Open Scout\'s files, computer asleep"]')).not.toBeNull();
  await click(find('button[aria-label="Open Writer\'s files"]'));
  expect(heading()).toBe("Writer");
  expect(api.listSpace.mock.lastCall?.[0]).toMatchObject({
    folder: { botId: "bot-1", groupId: null },
  });
  expect(back()).toBe("/app/artifacts");
  await click(find("a[aria-label='Back']"));
  expect(find("a[aria-label='Forward']")?.getAttribute("href")).toBe(
    "/app/artifacts?folder=bot-bot-1",
  );
});

it.each([
  ["one thing today", [folder("bot-1", 1, [])], "One thing made for you today"],
  [
    "nothing today",
    [folder("bot-1", 0, [artifact("plan.md", "artifact-1")])],
    "Nothing new today. Writer made the last one.",
  ],
  ["nothing at all", [], "Nothing sent to you yet"],
])("says so when there is %s", async (_case, folders, headline) => {
  api.folders.mockResolvedValue(folders);
  await open("/app/artifacts");
  expect(heading()).toBe(headline);
});

it("keeps loading later pages when the filter hides the current snapshot", async () => {
  const secondPage = deferred<{ items: ListedArtifact[]; nextCursor: null }>();
  api.listSpace.mockImplementation(async ({ cursor }: { cursor?: string }) =>
    cursor
      ? secondPage.promise
      : { items: [artifact("Alpha notes", "artifact-1")], nextCursor: "artifact-1" },
  );
  await open("/app/artifacts?folder=sent");
  expect(list()).toContain("Alpha notes");
  await type("Filter files", "Beta");
  expect(api.listSpace).toHaveBeenCalledWith(
    expect.objectContaining({ cursor: "artifact-1" }),
    expect.anything(),
  );
  expect(find("button[aria-label='Load more']")).not.toBeNull();
  await act(async () =>
    secondPage.resolve({ items: [artifact("Beta report", "artifact-2")], nextCursor: null }),
  );
  await settle();
  expect(list()).toContain("Beta report");
  expect(list()).not.toContain("Alpha notes");
});

it("finds an accented name typed in the other normalization form, in every folder", async () => {
  api.listSpace.mockResolvedValue({
    items: [artifact("José notes", "artifact-1")],
    nextCursor: null,
  });
  api.folders.mockResolvedValue([folder("bot-1", 1, [])]);
  await open("/app/artifacts");
  await type("Find a file or bot", "JOSÉ");
  expect(api.listSpace.mock.lastCall?.[0].folder).toBeUndefined();
  expect(find("[role='option']")?.textContent).toContain("José notes");
  await press("Enter", {}, find("input[role='combobox']")!);
  expect(heading()).toBe("Writer");
  expect(find("section[aria-label='José notes']")).not.toBeNull();
});

it("reopens with cached files and refreshes them in the background", async () => {
  api.listSpace.mockResolvedValue({
    items: [artifact("Cached notes", "artifact-1")],
    nextCursor: null,
  });
  await open("/app/artifacts?folder=sent");
  await close();
  await queryClient.invalidateQueries();

  const finish = deferred<{ items: ListedArtifact[]; nextCursor: null }>();
  api.listSpace.mockImplementationOnce(() => finish.promise);
  await open("/app/artifacts?folder=sent");
  expect(list()).toContain("Cached notes");
  expect(find("[aria-label='Loading…']")).toBeNull();
  await act(async () =>
    finish.resolve({ items: [artifact("Fresh report", "artifact-2")], nextCursor: null }),
  );
  await settle();
  expect(list()).toContain("Fresh report");
});

it("starts This week on the day the language does and moves on at midnight", async () => {
  vi.useFakeTimers();
  const sunday = new Date(2026, 10, 15, 23, 59, 59);
  vi.setSystemTime(sunday);
  api.listSpace.mockResolvedValue({
    items: [
      artifact("Sunday report", "sunday", { createdAt: sunday.toISOString() }),
      artifact("Monday report", "monday", { createdAt: new Date(2026, 10, 9).toISOString() }),
    ],
    nextCursor: null,
  });
  await open("/app/artifacts?folder=sent");
  await filterBy("This week");
  expect(list()).toContain("Sunday report");
  expect(list()).not.toContain("Monday report");
  i18n.loadAndActivate({ locale: "fr", messages: {} });
  await rerender();
  expect(list()).toContain("Monday report");
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(list()).not.toContain("Monday report");
  expect(list()).not.toContain("Sunday report");
});

it("leaves uploads out of everything sent until they are asked for", async () => {
  await open("/app/artifacts?folder=sent");
  expect(api.listSpace.mock.lastCall?.[0]).toMatchObject({ madeByBots: true });
  await filterBy("All files");
  expect(api.listSpace.mock.lastCall?.[0]).toMatchObject({ madeByBots: false });
});

const dialog = () => find("[role='alertdialog']");
const confirm = () =>
  [...(dialog()?.querySelectorAll("button") ?? [])].find((button) =>
    button.textContent?.startsWith("Delet"),
  );

async function askToDelete() {
  api.listSpace.mockResolvedValue({
    items: [artifact("notes.md", "artifact-1"), artifact("plan.md", "artifact-2")],
    nextCursor: null,
  });
  await open("/app/artifacts/artifact-1?folder=bot-bot-1");
  await click(find("button[aria-label='Delete notes.md']"));
}

it("deletes a file once, holds the confirmation meanwhile, then drops it from the list", async () => {
  const removing = deferred<void>();
  api.remove.mockReturnValue(removing.promise);
  await askToDelete();
  await act(async () => {
    confirm()!.click();
    confirm()!.click();
  });
  expect(api.remove.mock.calls).toEqual([[{ artifactId: "artifact-1" }]]);
  expect(confirm()?.textContent).toBe("Deleting…");
  // Even when the list cannot be read again.
  api.listSpace.mockRejectedValue(new TypeError("Failed to fetch"));
  await act(async () => removing.resolve());
  await act(async () => vi.waitFor(() => expect(dialog()).toBeNull()));
  expect(list()).not.toContain("notes.md");
  expect(list()).toContain("plan.md");
});

it("says why a file was not deleted and offers the confirmation again", async () => {
  api.remove.mockRejectedValue({ code: "INTERNAL_SERVER_ERROR" });
  await askToDelete();
  await click(confirm());
  expect(dialog()?.querySelector("[role='alert']")?.textContent).toBe(
    "Could not delete this artifact.",
  );
  expect(confirm()?.textContent).toBe("Delete");
  expect(list()).toContain("notes.md");
});

it("copies the raw source of an open file and scopes select-all to it", async () => {
  const source = "Raw **source**";
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  sendFile(artifact("notes.txt", "artifact-1", { mimeType: "text/plain" }), source);
  await open("/app/artifacts/artifact-1?folder=bot-bot-1");
  await click(find("button[aria-label='Copy notes.txt']"));
  expect(writeText).toHaveBeenCalledExactlyOnceWith(source);
  preview()!.focus();
  expect((await press("a", { ctrlKey: true }, preview()!)).defaultPrevented).toBe(true);
  expect(window.getSelection()?.toString()).toBe(source);
});

it("closes an open file on Escape, leaving the full window first", async () => {
  sendFile(artifact("notes.md", "artifact-1"), "# Notes");
  await open("/app/artifacts/artifact-1?folder=bot-bot-1");
  await press(" ", {}, document.body);
  expect(find("button[aria-label='Show list']")).not.toBeNull();
  // Holding Escape down is ignored.
  expect((await press("Escape", { repeat: true })).defaultPrevented).toBe(false);
  expect(find("button[aria-label='Show list']")).not.toBeNull();
  await press("Escape");
  expect(find("button[aria-label='Maximize']")).not.toBeNull();
  await press("Escape");
  expect(preview()).toBeNull();
  expect(list()).toContain("notes.md");
  await press("Escape");
  expect(heading()).toBe("Nothing sent to you yet");
});

it("keeps an open file when Escape belongs to the filter, an IME, a popover or the delete dialog", async () => {
  sendFile(artifact("notes.md", "artifact-1"), "# Notes");
  await open("/app/artifacts/artifact-1");
  const filter = await type("Filter files", "notes");
  await press("Escape", {}, filter);
  expect(filter.value).toBe("");
  expect(preview()).not.toBeNull();

  await press("Escape", { isComposing: true });
  expect(preview()).not.toBeNull();

  const popover = document.createElement("div");
  popover.setAttribute("data-slot", "popover-content");
  document.body.append(popover);
  await press("Escape");
  popover.remove();
  expect(preview()).not.toBeNull();

  await click(find("button[aria-label='Delete notes.md']"));
  await press("Escape");
  expect(preview()).not.toBeNull();
});

it("closes a web page when Escape arrives from its focused sandbox", async () => {
  sendFile(artifact("report.html", "artifact-1", { mimeType: "text/html" }), "<p>Report</p>");
  await open("/app/artifacts/artifact-1");
  const frame = () => find<HTMLIFrameElement>("iframe[title='report.html']");
  const pressInside = () =>
    act(async () =>
      window.dispatchEvent(
        new MessageEvent("message", {
          source: frame()!.contentWindow,
          data: { type: "rakazo-page:escape" },
        }),
      ),
    );
  await pressInside();
  expect(frame()).not.toBeNull();
  frame()!.focus();
  await pressInside();
  expect(frame()).toBeNull();
});

it("walks a bot's computer with the arrow keys before the bot has sent anything", async () => {
  computer.files.mockImplementation(async ({ path }: { path: string }) =>
    path === ""
      ? [
          { path: "test.md", kind: "file", size: 69 },
          { path: ".cache", kind: "dir", size: 0 },
          { path: "reports", kind: "dir", size: 0 },
        ]
      : [{ path: "reports/q1.py", kind: "file", size: 9 }],
  );
  computer.downloadFile.mockResolvedValue({ contentBase64: btoa("print(1)") });
  await open("/app/artifacts?folder=bot-bot-2");
  expect(list()).not.toContain(".cache");
  expect(list().indexOf("reports")).toBeLessThan(list().indexOf("test.md"));

  await press("ArrowDown", {}, document.body);
  expect(document.activeElement).toBe(row("reports"));
  await press("ArrowRight", {}, row("reports")!);
  expect(heading()).toBe("reports");
  expect(back()).toBe("/app/artifacts?folder=bot-bot-2");
  expect(document.activeElement).toBe(row("q1.py"));

  // A script has no listed type but reads as text.
  await click(row("q1.py"));
  expect(find("section[aria-label='q1.py']")?.textContent).toContain("print(1)");
  expect(back()).toBe("/app/artifacts?folder=bot-bot-2&path=reports");

  await press("ArrowLeft", {}, row("q1.py")!);
  expect(heading()).toBe("Scout");
  expect(document.activeElement).toBe(row("reports"));
});

it("reads a huge file only when asked to", async () => {
  sendFile(artifact("huge.md", "artifact-1", { size: 60 * 1024 * 1024 }), "# Huge");
  await open("/app/artifacts/artifact-1?folder=bot-bot-1");
  expect(api.getById).not.toHaveBeenCalled();
  await click(
    [...container.querySelectorAll("button")].find((item) => item.textContent === "Show preview"),
  );
  expect(preview()?.textContent).toContain("Huge");
});

it("still lists sent files when the bot's computer cannot be read", async () => {
  api.listSpace.mockResolvedValue({
    items: [artifact("plan.md", "artifact-1")],
    nextCursor: null,
  });
  computer.files.mockRejectedValue({ code: "INTERNAL_SERVER_ERROR" });
  await open("/app/artifacts?folder=bot-bot-2");
  expect(list()).toContain("Could not load the files on this bot's computer.");
  expect(list()).toContain("plan.md");
});
