import { randomUUID } from "node:crypto";
import type { BackgroundJob, JobPublisher } from "@rakazo/adapter-kit";
import type { RoutineEdge, RoutineGraph, RoutineNode, RoutineNodeStates } from "@rakazo/contracts";
import { ROUTINE_GRAPH_STEPS_SENTINEL, RoutineGraphSchema } from "@rakazo/contracts";
import type { PrismaClient, ThreadEvents } from "@rakazo/db";
import { asSystem, createDb, provisionMessagingIdentity, runAsSystem } from "@rakazo/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  advanceChainRun,
  resumeChainSend,
  routineToolStepCall,
  settleChainStep,
} from "./chain-runs.js";
import {
  answerGraphNode,
  graphRunData,
  keepRoutineActionOutput,
  startGraphRun,
} from "./graph-runs.js";
import type { RoutineChainDeps } from "./routine-sends.js";

const url = process.env.DATABASE_URL;
const describePostgres = process.env.VERIFY_DATABASE === "1" && url ? describe : describe.skip;

describePostgres("routine graph runs (PostgreSQL)", () => {
  let db: ReturnType<typeof createDb>;
  let system: PrismaClient;
  let identity: { userId: string; spaceId: string; botId: string; threadId: string };
  let deps: RoutineChainDeps;
  /** Backup jobs by key, as Graphile keeps them: a later job with a key replaces the earlier. */
  const jobs = new Map<string, BackgroundJob>();
  const address = `routine-graph-${randomUUID()}@rakazo.test`;

  beforeAll(async () => {
    db = createDb(url!);
    system = asSystem(db.prisma);
    const provisioned = await runAsSystem("routine graph fixture", () =>
      provisionMessagingIdentity(db.prisma, { provider: "email", address }),
    );
    const { userId, spaceId, botId, threadId } = provisioned;
    identity = { userId, spaceId, botId, threadId };
    const publisher = {
      enqueue: async () => undefined,
      enqueueIn: async (_tx: unknown, job: BackgroundJob) => {
        if (job.replaceKey) jobs.set(job.replaceKey, job);
      },
      cancelIn: async (_tx: unknown, key: string) => void jobs.delete(key),
      cancel: async () => undefined,
    } as unknown as JobPublisher;
    const events = {
      notify: async () => undefined,
      publishSpaceChange: async () => undefined,
    } as unknown as ThreadEvents;
    deps = { prisma: system, jobs: publisher, events };
  });

  afterAll(async () => {
    if (identity) {
      await system.messagingIdentity.deleteMany({ where: { address } });
      await system.organization.deleteMany({ where: { id: identity.spaceId } });
      await system.user.deleteMany({ where: { id: identity.userId } });
    }
    if (db) {
      await db.prisma.$disconnect();
      await db.pool.end();
    }
  });

  const start: RoutineNode = { id: "start", name: "Start", kind: "start" };
  const bot = (id: string, name: string, instruction = "Do it"): RoutineNode => ({
    id,
    name,
    kind: "bot",
    botId: identity.botId,
    instruction,
    modelProvider: null,
    modelId: null,
    thinkingLevel: null,
  });
  const line = (from: string, to: string): RoutineEdge => ({
    id: `${from}-${to}`,
    from,
    port: "out",
    to,
  });

  /** A graph routine and a run of it started by hand. */
  async function run(nodes: RoutineNode[], edges: RoutineEdge[]) {
    const graph = RoutineGraphSchema.parse({ nodes, edges });
    const row = await system.routine.create({
      data: {
        ...identity,
        name: `graph ${randomUUID()}`,
        prompt: "",
        crons: [],
        steps: [...ROUTINE_GRAPH_STEPS_SENTINEL],
        graph,
        liveVersion: 1,
      },
    });
    return startGraphRun(deps, {
      routine: row,
      graph,
      version: 1,
      event: { kind: "manual", text: "Started by hand." },
    });
  }

  const chain = async (id: string) => {
    const row = await system.routineChainRun.findUniqueOrThrow({ where: { id } });
    return { ...row, states: row.state as RoutineNodeStates };
  };
  const nodeRuns = (chainRunId: string, nodeId: string) =>
    system.run.findMany({ where: { routineChainRunId: chainRunId, routineStepId: nodeId } });

  /**
   * A node's run ends as the executor ends it: an action's tool output kept first, then the run
   * completed and its result handed back.
   */
  async function finishNode(
    chainRunId: string,
    nodeId: string,
    outcome: { text: string; output?: unknown; failed?: boolean },
    settleDeps = deps,
  ) {
    const [nodeRun] = await nodeRuns(chainRunId, nodeId);
    if (!nodeRun) throw new Error(`${nodeId} has no run`);
    if (outcome.output !== undefined)
      await keepRoutineActionOutput(system, nodeRun, outcome.output);
    await system.run.update({
      where: { id: nodeRun.id },
      data: { status: outcome.failed ? "failed" : "completed" },
    });
    await settleChainStep(settleDeps, nodeRun, {
      status: outcome.failed ? "failed" : "completed",
      text: outcome.text,
    });
    return nodeRun;
  }

  it("runs two actions in parallel, merges them in a bot, asks the owner, and sends", async () => {
    const nodes: RoutineNode[] = [
      start,
      {
        id: "find",
        name: "Find tickets",
        kind: "action",
        botId: identity.botId,
        tool: "board_tickets",
        args: { status: "open" },
        askFirst: false,
      },
      {
        id: "search",
        name: "Search the web",
        kind: "action",
        botId: identity.botId,
        tool: "web_search",
        args: { query: "{{start.input}}" },
        askFirst: false,
      },
      bot("atlas", "Atlas", "Summarize {{find.tickets}} with {{search.results.0.title}}"),
      { id: "check", name: "Ask me", kind: "ask", show: "{{atlas.result}}", question: "Post?" },
      { id: "post", name: "Send", kind: "send", to: "chat", title: "", text: "{{check.text}}" },
    ];
    const id = await run(nodes, [
      line("start", "find"),
      line("start", "search"),
      line("find", "atlas"),
      line("search", "atlas"),
      line("atlas", "check"),
      line("check", "post"),
    ]);
    let row = await chain(id);
    expect(row.steps).toEqual(ROUTINE_GRAPH_STEPS_SENTINEL);
    expect(row.states.start?.output).toEqual({
      text: "Started by hand.",
      input: "Started by hand.",
    });
    expect(row.states.find?.status).toBe("running");
    expect(row.states.search?.status).toBe("running");

    // The run's call has its references filled, typed as the event gave them.
    const [searchRun] = await nodeRuns(id, "search");
    await expect(routineToolStepCall(system, searchRun!)).resolves.toMatchObject({
      tool: "web_search",
      args: { query: "Started by hand." },
      askFirst: false,
    });

    await finishNode(id, "find", {
      text: "2 tickets",
      output: {
        tickets: [
          { ref: 1, title: "Login fails" },
          { ref: 2, title: "Slow page" },
        ],
      },
    });
    // The merge waits for both of its lines.
    expect(await nodeRuns(id, "atlas")).toHaveLength(0);
    await finishNode(id, "search", {
      text: "1 result",
      output: { results: [{ title: "Status page", url: "https://example.test" }] },
    });
    row = await chain(id);
    expect(row.states.find?.output).toEqual({
      tickets: [
        { ref: 1, title: "Login fails" },
        { ref: 2, title: "Slow page" },
      ],
    });
    const [atlasRun] = await system.run.findMany({
      where: { routineChainRunId: id, routineStepId: "atlas" },
      include: { task: true },
    });
    // References reach the bot as named markers with the values as data.
    expect(atlasRun?.task?.prompt).toContain(
      "Summarize [Find tickets.tickets] with [Search the web.results.0.title]",
    );
    expect(atlasRun?.task?.prompt).toContain('<step_result from="Find tickets.tickets">');
    expect(atlasRun?.task?.prompt).toContain("Login fails");

    await finishNode(id, "atlas", { text: "Two open tickets; the status page is green." });
    row = await chain(id);
    expect(row.states.check).toMatchObject({
      status: "waiting",
      output: { text: "Two open tickets; the status page is green." },
    });
    expect(row.status).toBe("running");

    await expect(
      answerGraphNode(deps, {
        chainRunId: id,
        nodeId: "check",
        userId: identity.userId,
        yes: true,
        text: "Two open tickets.",
      }),
    ).resolves.toEqual({ alreadyAnswered: false });
    row = await chain(id);
    expect(row.states.check?.output).toEqual({ answer: "yes", text: "Two open tickets." });
    expect(row.states.post).toMatchObject({
      status: "done",
      output: { sent: "Posted in your chat" },
    });
    expect(row.status).toBe("completed");
    expect(row.finishedAt).not.toBeNull();
    expect(jobs.has(`routine.chain:${id}`)).toBe(false);
    const posted = await system.message.findFirst({
      where: { threadId: identity.threadId, role: "bot" },
      orderBy: { createdAt: "desc" },
    });
    expect(JSON.stringify(posted?.blocks)).toContain("Two open tickets.");
    await expect(
      answerGraphNode(deps, {
        chainRunId: id,
        nodeId: "check",
        userId: identity.userId,
        yes: false,
      }),
    ).resolves.toEqual({ alreadyAnswered: true });
  });

  it("records a sibling's result while another node waits for the owner", async () => {
    const id = await run(
      [
        start,
        { id: "ask", name: "Ask me", kind: "ask", show: "Go?", question: "Go?" },
        bot("b", "B"),
      ],
      [line("start", "ask"), line("start", "b")],
    );
    expect((await chain(id)).states.ask?.status).toBe("waiting");
    await finishNode(id, "b", { text: "B is done" });
    const row = await chain(id);
    expect(row.states.b).toMatchObject({ status: "done", output: { result: "B is done" } });
    expect(row.states.ask?.status).toBe("waiting");
    expect(row.status).toBe("running");
  });

  it("blocks a merge after a failed branch and fails the run once the sibling is done", async () => {
    const id = await run(
      [start, bot("a", "A"), bot("b", "B"), bot("m", "M")],
      [line("start", "a"), line("start", "b"), line("a", "m"), line("b", "m")],
    );
    await finishNode(id, "a", { text: "The model refused", failed: true });
    expect((await chain(id)).status).toBe("running");
    await finishNode(id, "b", { text: "B is done" });
    const row = await chain(id);
    expect(row.states.a).toMatchObject({ status: "failed", reason: "The model refused" });
    expect(row.states.b?.status).toBe("done");
    expect(row.states.m?.status).toBe("blocked");
    expect(await nodeRuns(id, "m")).toHaveLength(0);
    expect(row.status).toBe("failed");
  });

  it("starts the next node from the backup job after a crash between a settle and its advance", async () => {
    const id = await run(
      [start, bot("a", "A"), bot("b", "B")],
      [line("start", "a"), line("a", "b")],
    );
    // The settle commits; the process dies before the advance's transaction.
    let transactions = 0;
    const crashing = new Proxy(system, {
      get: (target, key, receiver) =>
        key === "$transaction"
          ? (...args: unknown[]) => {
              transactions += 1;
              if (transactions > 1) throw new Error("crashed");
              return (target.$transaction as (...a: unknown[]) => unknown)(...args);
            }
          : Reflect.get(target, key, receiver),
    });
    await expect(
      finishNode(id, "a", { text: "A is done" }, { ...deps, prisma: crashing }),
    ).rejects.toThrow("crashed");
    let row = await chain(id);
    expect(row.states.a?.status).toBe("done");
    expect(row.states.b).toBeUndefined();
    const backup = jobs.get(`routine.chain:${id}`);
    expect(backup).toMatchObject({ name: "routine.chain", payload: { chainRunId: id } });
    // What the routine.chain job runs when it fires.
    await advanceChainRun(deps, id);
    await resumeChainSend(deps, id);
    row = await chain(id);
    expect(row.states.b?.status).toBe("running");
    expect(await nodeRuns(id, "b")).toHaveLength(1);
  });

  it("records a result delivered twice once, and starts the next node once", async () => {
    const id = await run(
      [start, bot("a", "A"), bot("b", "B")],
      [line("start", "a"), line("a", "b")],
    );
    const first = await finishNode(id, "a", { text: "First" });
    await settleChainStep(deps, first, { status: "completed", text: "Second" });
    const row = await chain(id);
    expect(row.states.a?.output).toEqual({ result: "First" });
    expect(await nodeRuns(id, "b")).toHaveLength(1);
  });

  it("records two parallel nodes settling in concurrent transactions and starts the merge once", async () => {
    const id = await run(
      [start, bot("a", "A"), bot("b", "B"), bot("m", "M")],
      [line("start", "a"), line("start", "b"), line("a", "m"), line("b", "m")],
    );
    const ended = await system.run.findMany({
      where: { routineChainRunId: id, routineStepId: { in: ["a", "b"] } },
    });
    await system.run.updateMany({
      where: { id: { in: ended.map((item) => item.id) } },
      data: { status: "completed" },
    });
    await Promise.all(
      ended.map((item) =>
        settleChainStep(deps, item, { status: "completed", text: `${item.routineStepId} done` }),
      ),
    );
    const row = await chain(id);
    expect(row.states.a?.output).toEqual({ result: "a done" });
    expect(row.states.b?.output).toEqual({ result: "b done" });
    expect(row.states.m?.status).toBe("running");
    expect(await nodeRuns(id, "m")).toHaveLength(1);
  });

  it("advances a run written as the timer's claim writes it", async () => {
    const graph: RoutineGraph = RoutineGraphSchema.parse({
      nodes: [start, bot("a", "A")],
      edges: [line("start", "a")],
    });
    const routineRow = await system.routine.create({
      data: {
        ...identity,
        name: `graph ${randomUUID()}`,
        prompt: "",
        crons: [],
        steps: [...ROUTINE_GRAPH_STEPS_SENTINEL],
        graph,
        liveVersion: 1,
      },
    });
    const created = await system.routineChainRun.create({
      data: {
        spaceId: identity.spaceId,
        routineId: routineRow.id,
        userId: identity.userId,
        botId: identity.botId,
        version: 1,
        ...graphRunData(graph, { kind: "schedule", text: "Scheduled." }),
      },
    });
    await advanceChainRun(deps, created.id);
    const row = await chain(created.id);
    expect(row.states.start?.output).toMatchObject({ text: "Scheduled." });
    expect(row.states.a?.status).toBe("running");
  });
});
