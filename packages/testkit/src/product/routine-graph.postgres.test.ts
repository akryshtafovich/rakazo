import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { createApp } from "@rakazo/api/app";
import type { Routine, RoutineChainRun, RoutineGraph, RoutineGraphIssue } from "@rakazo/contracts";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { sessionCookieHeader } from "../index.js";
import { asSystem } from "../system-db.js";

type App = { request: (input: string, init?: RequestInit) => Response | Promise<Response> };
type Editor = {
  graph: RoutineGraph;
  draftGraph: RoutineGraph | null;
  layout: Record<string, { x: number; y: number }>;
  issues: RoutineGraphIssue[];
  outputs: Record<string, { path: string; label: string }[] | null>;
};

process.env.WAKEUP_DRIVER = "memory";
process.env.SANDBOX_PROVIDER = "fake";
process.env.AGENT_RUNTIME = "scripted";

const hasDb = process.env.VERIFY_DATABASE === "1" && Boolean(process.env.DATABASE_URL);
const describeGraphs = hasDb ? describe : describe.skip;

describeGraphs("routine graphs through the API", () => {
  let app: App;
  let stop: () => Promise<void>;
  let prisma: Awaited<ReturnType<typeof createApp>>["prisma"];
  const db = () => asSystem(prisma);
  let cookie = "";
  let botId = "";
  let dataDir = "";

  beforeAll(async () => {
    dataDir = mkdtempSync(path.join(tmpdir(), "rakazo-routine-graph-"));
    const { createApp } = await import("@rakazo/api/app");
    const handles = await createApp({
      databaseUrl: process.env.DATABASE_URL!,
      dataDir,
      sandboxProvider: "fake",
      agentRuntime: "scripted",
    });
    app = handles.app;
    stop = handles.stop;
    prisma = handles.prisma;
    cookie = await signup(app, `routine-graph-${Date.now()}@rakazo.test`, "Graph User");
    const bot = await rpc<{ id: string }>(app, cookie, "bots/create", {
      name: "Atlas",
      title: "Atlas",
      description: "",
      instructions: "",
      notifyOnFinish: false,
    });
    botId = bot.id;
  });

  afterAll(async () => {
    try {
      await stop?.();
    } finally {
      if (dataDir) rmSync(dataDir, { recursive: true, force: true });
    }
  });

  const ask = (id: string) => ({ id, name: "", kind: "ask", show: "Draft", question: "Go?" });
  const graphOf = (nodes: object[], edges: [string, string][]) => ({
    nodes: [{ id: "start", name: "Start", kind: "start" }, ...nodes],
    edges: edges.map(([from, to]) => ({ id: `${from}-${to}`, from, port: "out", to })),
  });

  it("refuses to publish a draft with issues, and saves positions without making a draft", async () => {
    const routine = await rpc<Routine>(app, cookie, "routines/createDraft", {
      botId,
      crons: ["0 8 * * *"],
      name: "Graph",
      graph: graphOf([ask("a")], [["start", "a"]]),
    });
    await rpc(app, cookie, "routines/publish", { routineId: routine.id });
    const live = await rpc<Editor>(app, cookie, "routines/graph", { routineId: routine.id });
    expect(live.draftGraph).toBeNull();
    expect(live.graph.nodes.map((node) => node.name)).toEqual(["Start", "Ask me"]);

    await rpc(app, cookie, "routines/saveLayout", {
      routineId: routine.id,
      layout: { start: { x: 0, y: 0 }, a: { x: 500, y: 40 } },
    });
    const moved = await rpc<Editor>(app, cookie, "routines/graph", { routineId: routine.id });
    expect(moved.draftGraph).toBeNull();
    expect(moved.layout.a).toEqual({ x: 500, y: 40 });

    // A blank question is an issue: the draft saves, Update is refused.
    const saved = await rpc<Editor>(app, cookie, "routines/saveGraph", {
      routineId: routine.id,
      graph: graphOf([{ ...ask("a"), question: " " }], [["start", "a"]]),
    });
    expect(saved.issues).toEqual([{ nodeId: "a", code: "blank", message: "Say what to ask" }]);
    await expect(rpc(app, cookie, "routines/publish", { routineId: routine.id })).rejects.toThrow(
      "Ask me: Say what to ask",
    );
    const after = await rpc<Editor>(app, cookie, "routines/graph", { routineId: routine.id });
    expect(after.graph).toEqual(live.graph);
  });

  it("reads a tree routine as a graph and lists a graph routine's nodes as steps", async () => {
    const tree = await rpc<Routine>(app, cookie, "routines/createDraft", {
      botId,
      crons: ["0 8 * * *"],
      name: "Tree",
      steps: [{ id: "s1", kind: "bot", botId, instruction: "Write a brief" }],
    });
    const read = await rpc<Editor>(app, cookie, "routines/graph", { routineId: tree.id });
    expect(read.graph.edges).toEqual([{ id: "e1", from: "start", port: "out", to: "s1" }]);
    expect(read.outputs.s1).toEqual([{ path: "result", label: "Result" }]);
    expect(read.layout.s1).toEqual({ x: 320, y: 0 });

    const graph = await rpc<Routine>(app, cookie, "routines/createDraft", {
      botId,
      crons: ["0 8 * * *"],
      name: "Two asks",
      graph: graphOf(
        [ask("x"), ask("y")],
        [
          ["start", "x"],
          ["start", "y"],
        ],
      ),
    });
    expect(graph.steps).toEqual([
      { id: "x", kind: "ask", question: "Go?" },
      { id: "y", kind: "ask", question: "Go?" },
    ]);
  });

  it("lists each waiting Ask me of a graph run and answers it by node", async () => {
    const routine = await rpc<Routine>(app, cookie, "routines/createDraft", {
      botId,
      crons: ["0 8 * * *"],
      name: "Waits",
      graph: graphOf(
        [ask("x"), ask("y")],
        [
          ["start", "x"],
          ["start", "y"],
        ],
      ),
    });
    const run = await rpc<RoutineChainRun>(app, cookie, "routines/test", {
      routineId: routine.id,
      version: "draft",
    });
    // Never run yet: the test starts from a sample of its schedule.
    expect(run.nodes?.start?.output).toMatchObject({ text: "A test of the scheduled run." });
    type Waiting = { routineId: string; run: RoutineChainRun }[];
    const mine = async () =>
      (await rpc<Waiting>(app, cookie, "routines/waiting")).filter(
        (item) => item.routineId === routine.id,
      );
    expect((await mine()).map((item) => item.run.waiting?.stepId).sort()).toEqual(["x", "y"]);
    const answered = await rpc<{ run: RoutineChainRun }>(app, cookie, "routines/answer", {
      chainRunId: run.id,
      nodeId: "x",
      yes: false,
    });
    expect(answered.run.nodes?.x?.status).toBe("declined");
    expect((await mine()).map((item) => item.run.waiting?.stepId)).toEqual(["y"]);
    // Older clients answer without a node while only one waits.
    await rpc(app, cookie, "routines/answer", { chainRunId: run.id, yes: true });
    const ended = await rpc<RoutineChainRun>(app, cookie, "routines/chainRun", {
      chainRunId: run.id,
    });
    expect(ended.status).toBe("stopped");
    expect(ended.state.y).toMatchObject({ status: "done", result: "Draft" });
  });

  const botNode = (id: string, nodeBotId: string, instruction: string) => ({
    id,
    name: "",
    kind: "bot",
    botId: nodeBotId,
    instruction,
    modelProvider: null,
    modelId: null,
    thinkingLevel: null,
  });

  it("stops a running graph run and its node's run, and Stop again changes nothing", async () => {
    const routine = await rpc<Routine>(app, cookie, "routines/createDraft", {
      botId,
      crons: ["0 8 * * *"],
      name: "Stop me",
      graph: graphOf([botNode("a", botId, "Keep working")], [["start", "a"]]),
    });
    const run = await rpc<RoutineChainRun>(app, cookie, "routines/test", {
      routineId: routine.id,
      version: "draft",
    });
    const nodeRun = () =>
      db().run.findFirstOrThrow({ where: { routineChainRunId: run.id, routineStepId: "a" } });
    await vi.waitUntil(async () => (await nodeRun()).status === "running", { timeout: 15_000 });
    const stopped = await rpc<RoutineChainRun>(app, cookie, "routines/stopChainRun", {
      chainRunId: run.id,
    });
    expect(stopped.status).toBe("stopped");
    expect(stopped.nodes?.a).toMatchObject({ status: "cancelled", reason: "Stopped" });
    expect((await nodeRun()).status).toBe("cancelled");
    await expect(
      rpc<RoutineChainRun>(app, cookie, "routines/stopChainRun", { chainRunId: run.id }),
    ).resolves.toMatchObject({ status: "stopped" });
  });

  it("runs now a graph that starts with Ask me, giving its run and no bot run", async () => {
    const routine = await rpc<Routine>(app, cookie, "routines/createDraft", {
      botId,
      crons: ["0 8 * * *"],
      name: "Ask first",
      graph: graphOf([ask("x")], [["start", "x"]]),
    });
    const started = await rpc<{ runId: string | null; chainRunId?: string }>(
      app,
      cookie,
      "routines/testRun",
      { routineId: routine.id },
    );
    expect(started.runId).toBeNull();
    const run = await rpc<RoutineChainRun>(app, cookie, "routines/chainRun", {
      chainRunId: started.chainRunId,
    });
    expect(run.nodes?.x?.status).toBe("waiting");
  });

  it("says which step tools can run here, and warns of one that cannot without blocking", async () => {
    type StepTool = { name: string; available?: boolean; missing?: string; effect?: string };
    const tools = await rpc<StepTool[]>(app, cookie, "routines/stepTools", { botId });
    const byName = new Map(tools.map((tool) => [tool.name, tool]));
    // The bot is in no group and has no email address.
    expect(byName.get("post_to_group")).toMatchObject({
      available: false,
      missing: "connection",
      effect: "changes",
    });
    expect(byName.get("read_email")).toMatchObject({ available: false, missing: "connection" });
    expect(byName.get("web_search")).toMatchObject({ available: true, effect: "reads" });
    expect(byName.get("web_search")?.missing).toBeUndefined();

    const routine = await rpc<Routine>(app, cookie, "routines/createDraft", {
      botId,
      crons: ["0 8 * * *"],
      name: "Post it",
      graph: graphOf(
        [
          {
            id: "p",
            name: "",
            kind: "action",
            botId,
            tool: "post_to_group",
            args: { group_name: "Team", message: "Hi" },
            askFirst: false,
          },
        ],
        [["start", "p"]],
      ),
    });
    const editor = await rpc<Editor>(app, cookie, "routines/graph", { routineId: routine.id });
    expect(editor.issues).toEqual([
      { nodeId: "p", code: "tool", message: "This bot is in no group", warning: true },
    ]);
    const run = await rpc<RoutineChainRun>(app, cookie, "routines/test", {
      routineId: routine.id,
      version: "draft",
    });
    expect(run.trigger).toBe("test");
  });

  it("runs a member's graph only with bots they may use", async () => {
    const { spaceId } = await db().bot.findUniqueOrThrow({
      where: { id: botId },
      select: { spaceId: true },
    });
    const { organizationId } = await db().space.findUniqueOrThrow({
      where: { id: spaceId },
      select: { organizationId: true },
    });
    const email = `routine-graph-member-${Date.now()}@rakazo.test`;
    const memberCookie = await signup(app, email, "Member");
    const { id: memberId } = await db().user.findUniqueOrThrow({ where: { email } });
    await db().member.create({
      data: {
        id: `member-${memberId}`,
        organizationId,
        userId: memberId,
        role: "member",
        createdAt: new Date(),
      },
    });
    // Joining the organization makes them a member of its Space.
    await expect(
      db().spaceMember.findUniqueOrThrow({
        where: { spaceId_userId: { spaceId, userId: memberId } },
      }),
    ).resolves.toMatchObject({ role: "member" });
    const asMember = <T>(proc: string, body: unknown) =>
      rpc<T>(app, memberCookie, proc, body, spaceId);
    const shared = await rpc<{ id: string }>(app, cookie, "bots/create", {
      name: "Shared",
      title: "Shared",
      description: "",
      instructions: "",
      notifyOnFinish: false,
    });
    const graph = graphOf([botNode("a", botId, "Say hi")], [["start", "a"]]);
    const routine = await asMember<Routine>("routines/createDraft", {
      botId: shared.id,
      crons: ["0 8 * * *"],
      name: "Borrowed",
      graph,
    });
    // The owner then keeps the bot to the people they pick; the member is not one of them.
    await db().bot.update({ where: { id: botId }, data: { access: "selected" } });
    try {
      await expect(asMember("routines/testRun", { routineId: routine.id })).rejects.toThrow(
        "This bot is not one you can use",
      );
      await expect(
        asMember("routines/createDraft", {
          botId: shared.id,
          crons: ["0 8 * * *"],
          name: "Borrowed again",
          graph,
        }),
      ).rejects.toThrow("This bot is not one you can use");
      expect(await db().run.count({ where: { botId, routineId: routine.id } })).toBe(0);
    } finally {
      await db().bot.update({ where: { id: botId }, data: { access: "space" } });
    }
  });
});

async function signup(app: App, email: string, name: string) {
  const response = await app.request("/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://127.0.0.1:5173" },
    body: JSON.stringify({ email, password: "test-password-123", name }),
  });
  expect(response.status).toBeLessThan(400);
  return sessionCookieHeader(response);
}

async function rpc<T>(
  app: App,
  cookie: string,
  proc: string,
  body: unknown = {},
  spaceId?: string,
): Promise<T> {
  const res = await app.request(`/rpc/${proc}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie,
      origin: "http://127.0.0.1:5173",
      ...(spaceId ? { "x-rakazo-space-id": spaceId } : {}),
    },
    body: JSON.stringify({ json: body }),
  });
  const text = await res.text();
  const parsed = JSON.parse(text) as { json?: T; error?: { message?: string } };
  if (res.status >= 400 || parsed.error) {
    throw new Error(`${proc} ${res.status}: ${parsed.error?.message ?? text}`);
  }
  return parsed.json as T;
}
