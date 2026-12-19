import { I18nProvider } from "@lingui/react";
import type {
  RoutineChainRun,
  RoutineGraph,
  RoutineNode,
  RoutineNodeState,
  RoutineNodeStates,
} from "@rakazo/contracts";
import { routineGraphLayout, routineNodeOutputs } from "@rakazo/core";
import { TooltipProvider } from "@rakazo/ui-web";
import { QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { bootstrapI18n, i18n } from "../../src/lib/locale/i18n";
import { applyResolvedAppearance } from "../../src/lib/preferences/ui-appearance";
import { queryClient } from "../../src/lib/query/query";
import { RoutinesPage } from "../../src/pages/routines/space/routines-page";
import { AppRailLayout } from "../../src/pages/shell/app-rail";
import "../../src/styles.css";

// The routine builder over an invented routine and its runs, so it can be looked at without a
// backend. `&theme=light` turns the light on.

const params = new URLSearchParams(location.search);
const DAY = 86_400_000;

const bots = [
  {
    id: "bot-1",
    name: "Atlas",
    color: "#1CC3B0::shape_0",
    status: "idle",
    sectionId: null,
    archivedAt: null,
  },
];

const nextMonday = new Date();
nextMonday.setDate(nextMonday.getDate() + ((8 - nextMonday.getDay()) % 7 || 7));
nextMonday.setHours(8, 30, 0, 0);
const at = (daysAgo: number, hour: number, minute: number, seconds = 0) => {
  const day = new Date(Date.now() - daysAgo * DAY);
  day.setHours(hour, minute, seconds, 0);
  return day.toISOString();
};

const routine = {
  id: "routine-1",
  botId: "bot-1",
  name: "Morning brief",
  prompt: "",
  crons: ["30 8 * * 1-5"],
  timezone: "UTC",
  active: true,
  notify: true,
  inChat: false,
  webhookEnabled: false,
  githubEnabled: false,
  messageProvider: null,
  emailSenders: null,
  eventFilters: {},
  modelProvider: null,
  modelId: null,
  thinkingLevel: null,
  watch: null,
  watchState: null,
  lastRunAt: at(1, 8, 30),
  nextRunAt: nextMonday.toISOString(),
  endsAt: null,
  createdAt: at(30, 9, 0),
  editable: true,
  live: true,
  steps: [],
  draftSteps: null,
};

const nodes: RoutineNode[] = [
  { id: "start", name: "Start", kind: "start" },
  {
    id: "tickets",
    name: "Find tickets",
    kind: "action",
    botId: "bot-1",
    tool: "board_tickets",
    args: { status: "open" },
    askFirst: false,
  },
  {
    id: "web",
    name: "Search the web",
    kind: "action",
    botId: "bot-1",
    tool: "web_search",
    args: { query: "Container freight rates" },
    askFirst: false,
  },
  {
    id: "brief",
    name: "Write the brief",
    kind: "bot",
    botId: "bot-1",
    instruction:
      "Write a short morning brief from {{tickets.tickets}} and {{web.results}}. Lead with anything blocked, then the three updates that matter most. Keep it under 150 words.",
    modelProvider: null,
    modelId: null,
    thinkingLevel: null,
  },
  {
    id: "ask",
    name: "Send this brief?",
    kind: "ask",
    show: "{{brief.result}}",
    question: "Send this brief?",
  },
  {
    id: "send",
    name: "Post in my chat",
    kind: "send",
    to: "chat",
    title: "",
    text: "{{ask.text}}",
  },
];
const page: RoutineNode = {
  id: "page",
  name: "Save a page",
  kind: "action",
  botId: "bot-1",
  tool: "save_page",
  args: { title: "Morning brief", source: "{{ask.text}}" },
  askFirst: true,
};
const edges: RoutineGraph["edges"] = [
  { id: "e1", from: "start", port: "out", to: "tickets" },
  { id: "e2", from: "start", port: "out", to: "web" },
  { id: "e3", from: "tickets", port: "out", to: "brief" },
  { id: "e4", from: "web", port: "out", to: "brief" },
  { id: "e5", from: "brief", port: "out", to: "ask" },
  { id: "e6", from: "ask", port: "out", to: "send" },
];
const graph: RoutineGraph = { nodes, edges };
const draftGraph: RoutineGraph = {
  nodes: [...nodes, page],
  edges: [...edges, { id: "e7", from: "send", port: "out", to: "page" }],
};

const BRIEF = `Morning brief, Friday

Blocked. OPS-214: label printing fails with the carrier API, waiting on the vendor since Tuesday.

- OPS-198: warehouse B pick-list rework is in review.
- OPS-221: holiday cut-off dates are confirmed for all regions.
- OPS-205: the invoice export fix shipped yesterday.

Outside: spot container rates from Asia fell about 4% this week, and two carriers announced January surcharges.`;

const tickets = ["OPS-214", "OPS-198", "OPS-221", "OPS-205", "OPS-230", "OPS-231"].map((ref) => ({
  ref,
  title: `${ref}: an open ticket`,
}));
const results = ["Freightos", "Drewry", "Xeneta", "Reuters", "Lloyd's List"].map((title) => ({
  title,
}));
const done = (from: string, seconds: number, output: RoutineNodeState["output"]) => ({
  status: "done" as const,
  startedAt: from,
  endedAt: new Date(Date.parse(from) + seconds * 1000).toISOString(),
  output,
});

const chainRun = (
  id: string,
  createdAt: string,
  rest: Partial<RoutineChainRun> & { nodes: RoutineNodeStates },
): RoutineChainRun => ({
  id,
  routineId: routine.id,
  version: 3,
  status: "completed",
  test: false,
  steps: [],
  state: {},
  event: { kind: "schedule", text: "" },
  trigger: "schedule",
  waiting: null,
  graph,
  createdAt,
  finishedAt: new Date(Date.parse(createdAt) + 41_000).toISOString(),
  ...rest,
});

const friday = at(1, 8, 30);
const thursday = at(2, 8, 30);
const testDay = at(3, 16, 12);
const runs: RoutineChainRun[] = [
  chainRun("run-waiting", friday, {
    status: "waiting",
    finishedAt: null,
    nodes: {
      start: done(friday, 0, {}),
      tickets: done(friday, 2, { tickets }),
      web: done(friday, 4, { results }),
      brief: done(friday, 11, { result: BRIEF }),
      ask: {
        status: "waiting",
        startedAt: at(1, 8, 31),
        output: { text: BRIEF },
        notifiedAt: at(1, 8, 31),
        expiresAt: new Date(Date.parse(friday) + 7 * DAY).toISOString(),
      },
    },
  }),
  chainRun("run-failed", thursday, {
    status: "failed",
    failedNodeId: "web",
    finishedAt: new Date(Date.parse(thursday) + 32_000).toISOString(),
    nodes: {
      start: done(thursday, 0, {}),
      tickets: done(thursday, 2, { tickets: [...tickets, ...tickets.slice(0, 2)] }),
      web: {
        status: "failed",
        startedAt: thursday,
        endedAt: new Date(Date.parse(thursday) + 30_000).toISOString(),
        reason: "The web search provider did not answer within 30 seconds.",
      },
      brief: { status: "blocked" },
      ask: { status: "blocked" },
      send: { status: "blocked" },
    },
  }),
  chainRun("run-test", testDay, {
    test: true,
    trigger: "test",
    event: { kind: "test", text: "" },
    finishedAt: new Date(Date.parse(testDay) + 38_000).toISOString(),
    nodes: {
      start: done(testDay, 0, {}),
      tickets: done(testDay, 2, { tickets: tickets.slice(0, 7) }),
      web: done(testDay, 4, { results }),
      brief: done(testDay, 9, { result: BRIEF }),
      ask: done(testDay, 20, { answer: "yes", text: BRIEF }),
      send: {
        ...done(testDay, 0, { sent: "Would post in your chat" }),
        stub: true,
        preview: { text: BRIEF, to: "your chat" },
      },
    },
  }),
  ...[3, 4, 7].map((daysAgo) =>
    chainRun(`run-${daysAgo}`, at(daysAgo, 8, 30), {
      nodes: Object.fromEntries(nodes.map((node) => [node.id, done(at(daysAgo, 8, 30), 5, {})])),
    }),
  ),
];

const text = (description: string) => ({ type: "string", description });
const tool = (
  name: string,
  label: string,
  group: string,
  effect: "reads" | "changes",
  properties: Record<string, unknown> = {},
  available = true,
) => ({
  name,
  label,
  group,
  description: "",
  app: false,
  effect,
  readOnly: effect === "reads",
  available,
  ...(available ? {} : { missing: "connection" }),
  inputSchema: { type: "object", properties },
  fields: Object.keys(properties).map((field) => ({ name: field, label: field })),
});
const stepTools = [
  tool("board_tickets", "Find tickets", "Tickets", "reads", {
    status: { type: "string", enum: ["open", "in_progress", "done"] },
  }),
  tool("ticket_create", "Create a ticket", "Tickets", "changes", { title: text("Title") }),
  tool("ticket_update", "Update a ticket", "Tickets", "changes"),
  tool("ticket_comment", "Comment on a ticket", "Tickets", "changes"),
  tool("collections", "Read a collection", "Collections", "reads"),
  tool("save_collection", "Save to a collection", "Collections", "changes"),
  tool("web_search", "Search the web", "Web", "reads", {
    query: text("Search for"),
    maxResults: { type: "integer" },
  }),
  tool("web_fetch", "Read a web page", "Web", "reads"),
  tool("save_page", "Save a page", "Pages", "changes", {
    title: text("Title"),
    source: text("Content"),
  }),
  tool("read_email", "Read email", "Mail", "reads", {}, false),
  tool("workspace_calendar", "Calendar", "Calendar", "changes", {}, false),
  tool("place_call", "Place a call", "Phone", "changes", {}, false),
  tool("post_to_group", "Post to a group", "Groups", "changes", {}, false),
].map((item) => ({
  ...item,
  fields: item.fields.map((field) => ({
    ...field,
    label:
      (item.inputSchema.properties as Record<string, { description?: string }>)[field.name]
        ?.description ?? field.name,
  })),
}));

const outputs = Object.fromEntries(
  draftGraph.nodes.map((node) => [node.id, routineNodeOutputs(node, ["schedule", "manual"])]),
);
const editor = {
  routineId: routine.id,
  graph,
  draftGraph,
  layout: routineGraphLayout(draftGraph),
  issues: [],
  outputs,
  live: true,
  version: 3,
};

type Input = Record<string, string | undefined>;
const answers: Record<string, (input: Input) => unknown> = {
  bootstrap: () => ({
    bots,
    groups: [],
    me: { labs: [], timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
  }),
  "routines/space": () => [routine],
  "routines/graph": () => editor,
  "routines/saveGraph": () => editor,
  "routines/saveLayout": () => ({ ok: true }),
  "routines/stepTools": () => stepTools,
  "routines/chainRuns": () => ({ runs, next: null }),
  "routines/chainRun": ({ chainRunId }) => runs.find((run) => run.id === chainRunId),
  "routines/test": () => runs[2],
};
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const request = new Request(input, init);
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith("/rpc/")) return realFetch(input, init);
  const answer = answers[pathname.slice("/rpc/".length)];
  if (!answer)
    return Response.json({ json: { message: "Not available in the fixture" } }, { status: 503 });
  const body = request.method === "POST" ? await request.text() : "";
  return Response.json({ json: answer(body ? JSON.parse(body).json : {}) });
};

await bootstrapI18n("en");
applyResolvedAppearance(params.get("theme") === "light" ? "light" : "dark");
createRoot(document.getElementById("root")!).render(
  <I18nProvider i18n={i18n}>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <MemoryRouter initialEntries={["/app/routines/routine-1"]}>
          <div className="h-dvh">
            <Routes>
              <Route element={<AppRailLayout apps={[]} />}>
                <Route path="/app/routines/:routineId?" element={<RoutinesPage />} />
              </Route>
              <Route path="*" element={null} />
            </Routes>
          </div>
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </I18nProvider>,
);
