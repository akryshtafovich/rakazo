// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import type { Routine, RoutineChainRun, RoutineGraph, RoutineGraphIssue } from "@rakazo/contracts";
import { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { spaceQueries } from "../../../../lib/query/query";
import { createQueryRoot } from "../../../../lib/query/query-root.test-support";
import { RoutineBuilder } from "../routine-builder";
import { RunPanel } from "../runs/run-panel";
import { AddStepMenu } from "./add-step-menu";
import { blankNode } from "./canvas-edit";
import type { StepTool } from "./step-tools";

const answer = vi.fn(async (_input: unknown) => ({ alreadyAnswered: false, run: null }));
vi.mock("../../../../lib/query/rpc", () => {
  const call = (space: string | symbol, name: string | symbol) =>
    space === "routines" && name === "answer"
      ? (input: unknown) => answer(input)
      : vi.fn(async () => null);
  const rpc = new Proxy(
    {},
    { get: (_, space) => new Proxy({}, { get: (_, name) => call(space, name) }) },
  );
  return { rpc, rpcForSpace: () => rpc, createSpaceRpc: () => rpc, selectedSpaceId: () => null };
});

let host: HTMLDivElement;
let root: ReturnType<typeof createQueryRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = () => {};
  i18n.load("en", {});
  i18n.activate("en");
  host = document.body.appendChild(document.createElement("div"));
  // Tests seed what they read; a refetch would replace it with the stubbed rpc's null.
  root = createQueryRoot(
    host,
    new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } }),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const render = (node: ReactNode) =>
  act(async () =>
    root.render(
      <I18nProvider i18n={i18n}>
        <MemoryRouter>{node}</MemoryRouter>
      </I18nProvider>,
    ),
  );
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((item) => item.textContent === label);
const options = () =>
  [...document.querySelectorAll('[cmdk-item=""]')].map((item) => item.textContent);

const tool = (name: string, label: string, group: string, more: Partial<StepTool> = {}) =>
  ({ name, label, group, description: "", app: false, inputSchema: {}, ...more }) as StepTool;
const typeInto = async (input: HTMLInputElement | HTMLTextAreaElement, text: string) =>
  act(async () => {
    const proto = Object.getPrototypeOf(input) as object;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

it("starts with what to have done, finds actions by search, and never offers Start", async () => {
  const tools = [
    tool("board_tickets", "Find tickets", "Tickets"),
    tool("ticket_create", "Create a ticket", "Tickets"),
    tool("web_search", "Search the web", "Web"),
  ];
  await render(<AddStepMenu tools={tools} botId="bot-1" onPick={vi.fn()} />);
  expect(options().slice(0, 4)).toEqual([
    "Ask a bot to do something",
    "Ask me to approve",
    "Branch on a condition",
    "Send a message",
  ]);
  expect(options()).not.toContain("Start");
  await typeInto(document.querySelector("input") as HTMLInputElement, "ticket");
  expect(options()).toEqual(["Find tickets", "Create a ticket"]);
});

it("lists a tool that is not connected with where to connect it, and does not add it", async () => {
  const pick = vi.fn();
  const tools = [
    tool("web_search", "Search the web", "Web"),
    tool("read_email", "Read email", "Mail", { available: false, missing: "connection" }),
  ];
  await render(<AddStepMenu tools={tools} botId="bot-1" onPick={pick} />);
  expect(options()).not.toContain("Read email");
  const row = [...document.querySelectorAll("div")].find(
    (item) => item.textContent === "Read emailConnect",
  );
  expect(row?.querySelector("a")?.getAttribute("href")).toBe("/app/bot-1");
  await act(async () => (row as HTMLElement).click());
  expect(pick).not.toHaveBeenCalled();
});

const waitingRun = { id: "run-1", status: "waiting", test: false } as RoutineChainRun;

it("answers a waiting Ask me for its own node, with the text as edited", async () => {
  const ask = { ...blankNode("ask", { botId: "bot-1" }, "ask_1"), name: "Send this brief?" };
  await render(
    <RunPanel
      run={waitingRun}
      node={ask}
      startTitle=""
      state={{ status: "waiting", output: { text: "Brief" } }}
      declared={null}
      onClose={vi.fn()}
    />,
  );
  await act(async () => button("Edit")?.click());
  await typeInto(document.querySelector("textarea") as HTMLTextAreaElement, "Brief, edited");
  await act(async () => button("Yes")?.click());
  expect(answer).toHaveBeenCalledWith({
    chainRunId: "run-1",
    nodeId: "ask_1",
    yes: true,
    text: "Brief, edited",
  });
});

it("allows an action held for approval through its own node", async () => {
  const page = { ...blankNode("action", { botId: "bot-1", tool: "save_page" }, "page") };
  await render(
    <RunPanel
      run={waitingRun}
      node={{ ...page, name: "Save a page" }}
      startTitle=""
      state={{ status: "waiting", approval: { id: "message-1" } }}
      declared={null}
      onClose={vi.fn()}
    />,
  );
  await act(async () => button("Allow")?.click());
  expect(answer).toHaveBeenCalledWith({ chainRunId: "run-1", nodeId: "page", yes: true });
});

const routine = {
  id: "routine-1",
  botId: "bot-1",
  name: "Morning brief",
  crons: ["0 9 * * 1-5"],
  timezone: "UTC",
  active: true,
  live: true,
  nextRunAt: null,
  webhookEnabled: false,
  githubEnabled: false,
  messageProvider: null,
  emailSenders: null,
  watch: null,
  editable: true,
} as unknown as Routine;
const live: RoutineGraph = { nodes: [{ id: "start", name: "Start", kind: "start" }], edges: [] };
const writer = {
  ...blankNode("bot", { botId: "bot-1" }, "writer"),
  name: "Writer",
  instruction: "Write the brief",
};

async function openBuilder(draft: RoutineGraph, issues: RoutineGraphIssue[] = []) {
  const queries = spaceQueries(null, null);
  root.queryClient.setQueryData(queries.routines.space.queryKey({ input: {} }), [routine]);
  root.queryClient.setQueryData(queries.bootstrap.queryKey({ input: {} }), {
    bots: [{ id: "bot-1", name: "Atlas", color: "blue" }],
  } as never);
  root.queryClient.setQueryData(
    queries.routines.graph.queryKey({ input: { routineId: routine.id } }),
    { graph: live, draftGraph: draft, layout: {}, issues } as never,
  );
  await render(<RoutineBuilder routineId={routine.id} />);
  await vi.waitFor(() => expect(button("Test")).toBeDefined());
}

it("disables Publish and Test while a step has an issue, and counts it", async () => {
  // A bot step nothing leads to: its one issue is that it is not connected.
  await openBuilder({ nodes: [...live.nodes, writer], edges: [] });
  expect(document.body.textContent).toContain("Edited, not published");
  expect(button("1 to fix")).toBeDefined();
  expect(button("Publish")?.disabled).toBe(true);
  expect(button("Test")?.disabled).toBe(true);
});

it("lets a routine whose only issue is a warning be tested and published", async () => {
  const joined = {
    nodes: [...live.nodes, writer],
    edges: [{ id: "e1", from: "start", port: "out" as const, to: "writer" }],
  };
  await openBuilder(joined, [
    { nodeId: "writer", code: "tool", message: "This bot is in no group", warning: true },
  ]);
  expect(document.body.textContent).not.toContain("to fix");
  expect(button("Test")?.disabled).toBe(false);
  expect(button("Publish")?.disabled).toBe(false);
});
