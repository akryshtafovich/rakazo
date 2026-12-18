// @vitest-environment jsdom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import type { Routine, RoutineGraph } from "@rakazo/contracts";
import { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { spaceQueries } from "../../../../lib/query/query";
import { createQueryRoot } from "../../../../lib/query/query-root.test-support";
import { RoutineBuilder } from "../routine-builder";
import type { StepTool } from "./action-fields";
import { AddStepMenu } from "./add-step-menu";
import { AskAnswer } from "./run-state";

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
  root = createQueryRoot(host, new QueryClient({ defaultOptions: { queries: { retry: false } } }));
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

const tool = (name: string, label: string, group: string): StepTool => ({
  name,
  label,
  group,
  description: "",
  app: false,
  inputSchema: {},
});

it("finds actions by search with their server labels, and never offers Start", async () => {
  const tools = [
    tool("board_tickets", "Find tickets", "Tickets"),
    tool("ticket_create", "Create a ticket", "Tickets"),
    tool("web_search", "Search the web", "Web"),
  ];
  await render(<AddStepMenu tools={tools} onPick={vi.fn()} />);
  expect(options()).not.toContain("Start");
  expect(options()).toEqual(
    expect.arrayContaining(["Bot", "Action", "Condition", "Ask me", "Send"]),
  );
  const input = document.querySelector("input") as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
      input,
      "ticket",
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(options()).toEqual(["Find tickets", "Create a ticket"]);
});

it("answers a waiting Ask me for its own node, with the text as edited", async () => {
  await render(
    <AskAnswer chainRunId="run-1" nodeId="ask_1" question="Send this brief?" shown="Brief" />,
  );
  const area = document.querySelector("textarea") as HTMLTextAreaElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
      area,
      "Brief, edited",
    );
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => button("Yes, go on")?.click());
  expect(answer).toHaveBeenCalledWith({
    chainRunId: "run-1",
    nodeId: "ask_1",
    yes: true,
    text: "Brief, edited",
  });
});

it("disables Update and Test while a step has an issue, and counts it", async () => {
  const routine = {
    id: "routine-1",
    botId: "bot-1",
    name: "Morning brief",
    crons: ["0 9 * * 1-5"],
    timezone: "UTC",
    active: true,
    live: true,
    webhookEnabled: false,
    githubEnabled: false,
    messageProvider: null,
    emailSenders: null,
    watch: null,
    editable: true,
  } as unknown as Routine;
  const live: RoutineGraph = { nodes: [{ id: "start", name: "Start", kind: "start" }], edges: [] };
  // A bot step nothing leads to: its one issue is that it is not connected.
  const draft: RoutineGraph = {
    nodes: [
      ...live.nodes,
      {
        id: "writer",
        name: "Writer",
        kind: "bot",
        botId: "bot-1",
        instruction: "Write the brief",
        modelProvider: null,
        modelId: null,
        thinkingLevel: null,
      },
    ],
    edges: [],
  };
  const queries = spaceQueries(null, null);
  root.queryClient.setQueryData(queries.routines.space.queryKey({ input: {} }), [routine]);
  root.queryClient.setQueryData(queries.bootstrap.queryKey({ input: {} }), {
    bots: [{ id: "bot-1", name: "Atlas", color: "blue" }],
  } as never);
  root.queryClient.setQueryData(
    queries.routines.graph.queryKey({ input: { routineId: routine.id } }),
    { graph: live, draftGraph: draft, layout: {} } as never,
  );
  await render(<RoutineBuilder routineId={routine.id} />);
  expect(button("1 to fix")).toBeDefined();
  expect(button("Update")?.disabled).toBe(true);
  expect(button("Test")?.disabled).toBe(true);
});
