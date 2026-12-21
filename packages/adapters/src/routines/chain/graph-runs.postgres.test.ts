import { randomUUID } from "node:crypto";
import type { BackgroundJob, JobPublisher } from "@rakazo/adapter-kit";
import type { RoutineEdge, RoutineGraph, RoutineNode, RoutineNodeStates } from "@rakazo/contracts";
import { ROUTINE_GRAPH_STEPS_SENTINEL, RoutineGraphSchema } from "@rakazo/contracts";
import { routineActionTestOutput } from "@rakazo/core";
import { deferred } from "@rakazo/core/test-async";
import type { PrismaClient, ThreadEvents } from "@rakazo/db";
import {
  asSystem,
  createDb,
  createThreadMessageInTransaction,
  provisionMessagingIdentity,
  runAsSystem,
} from "@rakazo/db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { chainRunView } from "./chain-run-view.js";
import {
  advanceChainRun,
  resumeChainSend,
  routineToolStepCall,
  settleChainStep,
} from "./chain-runs.js";
import { runApprovalTrigger } from "./chain-step-trust.js";
import { holdRoutineActionForApproval, resumeHeldRoutineAction } from "./graph-run-approvals.js";
import { answerGraphNode, stopGraphRun } from "./graph-run-owner.js";
import {
  createGraphRun,
  keepRoutineActionOutput,
  resumeGraphNode,
  startGraphRun,
} from "./graph-runs.js";
import type { RoutineChainDeps } from "./routine-sends.js";
import { emailedText, emailFromRoutine } from "./routine-sends.js";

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
      // A backup job is only one when it commits with the change it covers.
      enqueueIn: async (tx: unknown, job: BackgroundJob) => {
        if (tx === system || tx === db.prisma)
          throw new Error(`${job.replaceKey} was enqueued outside a transaction`);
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

  /** A graph routine. */
  async function graphRoutine(nodes: RoutineNode[], edges: RoutineEdge[]) {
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
    return { row, graph };
  }

  /** Deps whose transactions after the first `commits` throw, as a process that died there. */
  function crashingAfter(commits: number): RoutineChainDeps {
    let transactions = 0;
    const prisma = new Proxy(system, {
      get: (target, key, receiver) =>
        key === "$transaction"
          ? (...args: unknown[]) => {
              transactions += 1;
              if (transactions > commits) throw new Error("crashed");
              return (target.$transaction as (...a: unknown[]) => unknown)(...args);
            }
          : Reflect.get(target, key, receiver),
    });
    return { ...deps, prisma };
  }

  /** A graph routine and a run of it started by hand, or a test run. */
  async function run(nodes: RoutineNode[], edges: RoutineEdge[], test = false) {
    const { row, graph } = await graphRoutine(nodes, edges);
    return startGraphRun(deps, {
      routine: row,
      graph,
      version: 1,
      test,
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
    const check = row.states.check!;
    expect(Date.parse(check.expiresAt!) - Date.parse(check.startedAt!)).toBe(7 * 24 * 3_600_000);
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

  it("does not post the bot's reply in its chat a second time, and posts a different text", async () => {
    const send = (text: string): RoutineNode => ({
      id: "post",
      name: "Send",
      kind: "send",
      to: "chat",
      title: "",
      text,
    });
    const botMessages = async (threadId: string) =>
      system.message.count({ where: { threadId, role: "bot" } });
    for (const [text, sends] of [
      ["{{atlas.result}}", 0],
      ["Digest: {{atlas.result}}", 1],
    ] as const) {
      const id = await run(
        [start, bot("atlas", "Atlas"), send(text)],
        [line("start", "atlas"), line("atlas", "post")],
      );
      const [atlasRun] = await nodeRuns(id, "atlas");
      // The step's run replies in the routine's chat, as a finished bot run does.
      await system.$transaction((tx) =>
        createThreadMessageInTransaction(tx, {
          threadId: atlasRun!.threadId,
          role: "bot",
          botId: identity.botId,
          runId: atlasRun!.id,
          blocks: [{ kind: "text", text: "No news today." }],
        }),
      );
      const before = await botMessages(atlasRun!.threadId);
      await finishNode(id, "atlas", { text: "No news today." });
      const row = await chain(id);
      expect(row.states.post).toMatchObject({
        status: "done",
        output: { sent: "Posted in your chat" },
      });
      expect(await botMessages(atlasRun!.threadId)).toBe(before + sends);
    }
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
    expect(chainRunView(row)).toMatchObject({ trigger: "manual", failedNodeId: "a" });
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
    // Hold the run's row while both settle: each must wait for it before it claims its node's
    // run, so the runs stay free to lock. Claiming first, as settles once did, deadlocks against
    // an advance that holds the run and starts the merge.
    const held = deferred();
    const lockTaken = deferred();
    const holder = system.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM routine_chain_runs WHERE id = ${id} FOR UPDATE`;
        lockTaken.resolve();
        await held.promise;
        const ids = ended.map((item) => item.id);
        return tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM runs WHERE id = ANY(${ids}) FOR UPDATE NOWAIT`;
      },
      { timeout: 20_000 },
    );
    await lockTaken.promise;
    const settles = ended.map((item) =>
      settleChainStep(deps, item, { status: "completed", text: `${item.routineStepId} done` }),
    );
    await vi.waitUntil(
      async () => {
        const [waiting] = await system.$queryRaw<{ n: number }[]>`
          SELECT count(*)::int AS n FROM pg_stat_activity
          WHERE wait_event_type = 'Lock' AND query LIKE '%routine_chain_runs%FOR UPDATE%'`;
        return (waiting?.n ?? 0) >= 2;
      },
      { interval: 20, timeout: 10_000 },
    );
    held.resolve();
    await expect(holder).resolves.toHaveLength(2);
    await Promise.all(settles);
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
    const created = await system.$transaction((tx) =>
      createGraphRun(tx, deps.jobs, {
        routine: routineRow,
        graph,
        version: 1,
        event: { kind: "schedule", text: "Scheduled." },
      }),
    );
    await advanceChainRun(deps, created.id);
    const row = await chain(created.id);
    expect(row.states.start?.output).toMatchObject({ text: "Scheduled." });
    expect(row.states.a?.status).toBe("running");
  });

  it("records a sixth start of a routine as skipped while five runs are running", async () => {
    const { row, graph } = await graphRoutine([start, bot("a", "A")], [line("start", "a")]);
    const event = { kind: "manual" as const, text: "Started by hand." };
    const starts = Array.from({ length: 6 }, () =>
      startGraphRun(deps, { routine: row, graph, version: 1, event }),
    );
    const ids = await Promise.all(starts);
    const runs = await Promise.all(ids.map(chain));
    expect(runs.filter((item) => item.status === "running")).toHaveLength(5);
    const [skipped] = runs.filter((item) => item.status === "skipped");
    expect(skipped?.states.start).toEqual({
      status: "skipped",
      reason: "5 runs of this routine are still running",
    });
    expect(skipped?.finishedAt).not.toBeNull();
    expect(await nodeRuns(skipped!.id, "a")).toHaveLength(0);
  });

  it("stops a run: running and pending nodes are cancelled and the run ends stopped", async () => {
    const id = await run(
      [start, bot("a", "A"), bot("b", "B"), bot("m", "M")],
      [line("start", "a"), line("start", "b"), line("a", "m"), line("b", "m")],
    );
    const running = await system.run.findMany({ where: { routineChainRunId: id } });
    const stopped = await stopGraphRun(deps, { chainRunId: id, userId: identity.userId });
    expect(stopped.runIds.sort()).toEqual(running.map((item) => item.id).sort());
    const row = await chain(id);
    expect(row.status).toBe("stopped");
    for (const nodeId of ["a", "b", "m"])
      expect(row.states[nodeId]).toMatchObject({ status: "cancelled", reason: "Stopped" });
    expect(jobs.has(`routine.chain:${id}`)).toBe(false);
    // Stop again hands back the same runs, so a Stop that died before cancelling them finishes.
    const again = await stopGraphRun(deps, { chainRunId: id, userId: identity.userId });
    expect(again.runIds.sort()).toEqual(stopped.runIds.sort());
    // A node's run that ends after Stop finds its node settled and changes nothing.
    await finishNode(id, "a", { text: "Late" });
    expect((await chain(id)).states.a?.status).toBe("cancelled");
    expect(await nodeRuns(id, "m")).toHaveLength(0);
  });

  it("answers one of two waiting Ask me nodes by its id, and clears only its expiry", async () => {
    const ask = (id: string): RoutineNode => ({
      id,
      name: `Ask ${id}`,
      kind: "ask",
      show: "Draft",
      question: "Go?",
    });
    const id = await run([start, ask("x"), ask("y")], [line("start", "x"), line("start", "y")]);
    expect(jobs.has(`routine.node:${id}:x`)).toBe(true);
    expect(jobs.has(`routine.node:${id}:y`)).toBe(true);
    const answer = { chainRunId: id, userId: identity.userId, yes: true };
    await expect(answerGraphNode(deps, answer)).rejects.toThrow("Pick which step to answer.");
    await answerGraphNode(deps, { ...answer, nodeId: "y", text: "Edited" });
    const row = await chain(id);
    expect(row.states.y?.output).toEqual({ answer: "yes", text: "Edited" });
    expect(row.states.x?.status).toBe("waiting");
    expect(jobs.has(`routine.node:${id}:y`)).toBe(false);
    expect(jobs.has(`routine.node:${id}:x`)).toBe(true);
  });

  it("declines an Ask me left unanswered for 7 days when its job fires", async () => {
    const id = await run(
      [start, { id: "ask", name: "Ask me", kind: "ask", show: "Draft", question: "Go?" }],
      [line("start", "ask")],
    );
    // A job that fires early (taken off the queue as it runs) leaves it waiting, and is set again
    // for the real expiry.
    const key = `routine.node:${id}:ask`;
    jobs.delete(key);
    await resumeGraphNode(deps, id, "ask");
    const row = await chain(id);
    expect(row.states.ask?.status).toBe("waiting");
    expect(jobs.get(key)?.availableAt).toEqual(
      new Date(Date.parse(row.states.ask!.startedAt!) + 7 * 24 * 60 * 60_000),
    );
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60_000).toISOString();
    await system.routineChainRun.update({
      where: { id },
      data: { state: { ...row.states, ask: { ...row.states.ask, startedAt: weekAgo } } },
    });
    await resumeGraphNode(deps, id, "ask");
    const expired = await chain(id);
    expect(expired.states.ask).toMatchObject({
      status: "declined",
      reason: "No answer in 7 days",
    });
    expect(expired.status).toBe("stopped");
  });

  it("gives a test's write action a stand-in output the steps after it can read", async () => {
    const id = await run(
      [
        start,
        {
          id: "create",
          name: "Create a ticket",
          kind: "action",
          botId: identity.botId,
          tool: "ticket_create",
          args: { title: "From a test" },
          askFirst: true,
        },
        {
          id: "app",
          name: "App",
          kind: "action",
          botId: identity.botId,
          tool: "crm_add",
          args: {},
          askFirst: true,
        },
        {
          id: "ask",
          name: "Ask me",
          kind: "ask",
          show: "Made {{create.ticket.title}}{{app.id}}",
          question: "Go?",
        },
      ],
      [line("start", "create"), line("start", "app"), line("create", "ask"), line("app", "ask")],
      true,
    );
    // What an action's run keeps when a test does not make its call.
    for (const [nodeId, tool] of [
      ["create", "ticket_create"],
      ["app", "crm_add"],
    ] as const) {
      const [nodeRun] = await nodeRuns(id, nodeId);
      await keepRoutineActionOutput(system, nodeRun!, routineActionTestOutput(tool), {
        summary: `Would run ${tool}`,
        preview: { text: "Title: From a test", to: tool },
      });
      await finishNode(id, nodeId, { text: `Would run ${tool}` });
    }
    const row = await chain(id);
    expect(row.states.create).toMatchObject({
      status: "done",
      stub: true,
      summary: "Would run ticket_create",
      preview: { text: "Title: From a test", to: "ticket_create" },
      output: { ticket: { ref: "[Ticket number]", title: "[Title]", status: "[Status]" } },
    });
    expect(row.states.app).toMatchObject({ status: "done", stub: true, output: {} });
    expect(row.states.ask).toMatchObject({ status: "waiting", output: { text: "Made [Title]" } });
  });

  it("advances from the backup job, or a repeated delivery, a run whose start crashed", async () => {
    const { row, graph } = await graphRoutine([start, bot("a", "A")], [line("start", "a")]);
    const input = {
      routine: row,
      graph,
      version: 1,
      event: { kind: "manual" as const, text: "Started by hand." },
    };
    // The run is created; the process dies before the advance's transaction.
    await expect(startGraphRun(crashingAfter(1), { ...input, startKey: "k1" })).rejects.toThrow(
      "crashed",
    );
    const started = await system.routineChainRun.findFirstOrThrow({
      where: { routineId: row.id, startKey: "k1" },
    });
    expect(jobs.get(`routine.chain:${started.id}`)).toMatchObject({ name: "routine.chain" });
    expect((await chain(started.id)).states.a).toBeUndefined();
    await advanceChainRun(deps, started.id);
    expect((await chain(started.id)).states.a?.status).toBe("running");

    await expect(startGraphRun(crashingAfter(1), { ...input, startKey: "k2" })).rejects.toThrow(
      "crashed",
    );
    const again = await startGraphRun(deps, { ...input, startKey: "k2" });
    expect((await chain(again)).states.a?.status).toBe("running");
  });

  it("finishes a notify node from its backup job after a crash before it was recorded", async () => {
    const send: RoutineNode = {
      id: "tell",
      name: "Send",
      kind: "send",
      to: "notify",
      title: "",
      text: "Done",
    };
    const { row, graph } = await graphRoutine([start, send], [line("start", "tell")]);
    const pushes: string[] = [];
    const notifying = {
      ...deps,
      notifications: {
        send: async (message: { body: string }) => void pushes.push(message.body),
      } as unknown as RoutineChainDeps["notifications"],
    };
    // Created and advanced; the notification's record never commits.
    await expect(
      startGraphRun(
        { ...crashingAfter(2), notifications: notifying.notifications },
        {
          routine: row,
          graph,
          version: 1,
          event: { kind: "manual", text: "Started by hand." },
        },
      ),
    ).rejects.toThrow("crashed");
    const [created] = await system.routineChainRun.findMany({ where: { routineId: row.id } });
    expect((await chain(created!.id)).states.tell?.status).toBe("running");
    expect(jobs.has(`routine.node:${created!.id}:tell`)).toBe(true);
    // It went out before the crash; the backup sends it again (at least once, never lost).
    expect(pushes).toEqual(["Done"]);
    await resumeGraphNode(notifying, created!.id, "tell");
    expect(pushes).toEqual(["Done", "Done"]);
    const ended = await chain(created!.id);
    expect(ended.states.tell).toMatchObject({ status: "done", output: { sent: "Notified you" } });
    expect(ended.status).toBe("completed");
    expect(jobs.has(`routine.node:${created!.id}:tell`)).toBe(false);
  });

  it("starts the work after commit even when the signal to clients fails", async () => {
    const failing = {
      ...deps,
      events: {
        ...deps.events,
        publishSpaceChange: async () => {
          throw new Error("signal down");
        },
      } as unknown as ThreadEvents,
    };
    const send: RoutineNode = {
      id: "post",
      name: "Send",
      kind: "send",
      to: "chat",
      title: "",
      text: "Hello",
    };
    const { row, graph } = await graphRoutine(
      [start, send, bot("a", "A")],
      [line("start", "post"), line("start", "a")],
    );
    const woken: string[] = [];
    const id = await startGraphRun(
      {
        ...failing,
        jobs: {
          ...deps.jobs,
          enqueue: async (job: BackgroundJob) => void woken.push(job.name),
        } as JobPublisher,
      },
      { routine: row, graph, version: 1, event: { kind: "manual", text: "Go" } },
    );
    expect((await chain(id)).states.post?.status).toBe("done");
    expect(woken.length).toBeGreaterThan(0);
  });

  it("fails a running node whose run was deleted, so the run ends", async () => {
    const id = await run([start, bot("a", "A")], [line("start", "a")]);
    const [nodeRun] = await nodeRuns(id, "a");
    await system.run.delete({ where: { id: nodeRun!.id } });
    await advanceChainRun(deps, id);
    const row = await chain(id);
    expect(row.states.a).toMatchObject({ status: "failed", reason: "This step's run was deleted" });
    expect(row.status).toBe("failed");
  });

  it("shows and closes, as failed, a run the previous release started on a graph routine", async () => {
    const { row, graph } = await graphRoutine([start, bot("a", "A")], [line("start", "a")]);
    // What the previous release's timer commits before its advance fails on the sentinel.
    const old = await system.routineChainRun.create({
      data: {
        spaceId: identity.spaceId,
        routineId: row.id,
        userId: identity.userId,
        botId: identity.botId,
        version: 1,
        steps: [...ROUTINE_GRAPH_STEPS_SENTINEL],
        state: {},
        status: "running",
        startEvent: { kind: "schedule", text: "Scheduled." },
      },
    });
    expect(chainRunView(old)).toMatchObject({ status: "failed", steps: [], state: {} });
    await startGraphRun(deps, {
      routine: row,
      graph,
      version: 1,
      event: { kind: "manual", text: "Go" },
    });
    const closed = await system.routineChainRun.findUniqueOrThrow({ where: { id: old.id } });
    expect(closed.status).toBe("failed");
    expect(closed.finishedAt).not.toBeNull();
  });

  it("does not send again an email an earlier attempt saved, and says it may not have gone", async () => {
    const id = await run([start, bot("a", "A")], [line("start", "a")]);
    const key = `routine-send:${id}:mail`;
    await system.botEmailAddress.upsert({
      where: { name: `graph-${identity.botId}` },
      create: { name: `graph-${identity.botId}`, botId: identity.botId },
      update: {},
    });
    // The first attempt saved the email, then died before or after handing it to the provider:
    // the row is the same either way, as the mailbox saves it before sending.
    await system.botEmailMessage.create({
      data: {
        spaceId: identity.spaceId,
        botId: identity.botId,
        key: `sent:${key}`,
        fromAddress: "bot@rakazo.test",
        fromName: "Bot",
        verified: true,
        sent: true,
        subject: "Graph",
        text: "Hello",
      },
    });
    const sent: unknown[] = [];
    const mailDeps = {
      ...deps,
      email: { send: async (mail: unknown) => void sent.push(mail) } as RoutineChainDeps["email"],
      inboundEmailDomain: "rakazo.test",
    };
    const outcome = await emailFromRoutine(mailDeps, id, { to: "email_owner", text: "Hello", key });
    expect(outcome).toMatchObject({ ok: true, unconfirmed: true });
    expect(sent).toEqual([]);
    expect(emailedText(outcome as { to: string; unconfirmed: true })).toMatch(/^Maybe emailed /);
  });

  it("never calls a stopped action's tool, and hands a requeued action the output it kept", async () => {
    const action: RoutineNode = {
      id: "find",
      name: "Find tickets",
      kind: "action",
      botId: identity.botId,
      tool: "board_tickets",
      args: { status: "open" },
      askFirst: false,
    };
    const first = await run([start, action], [line("start", "find")]);
    const [firstRun] = await nodeRuns(first, "find");
    // The call returned and was kept; the worker shut down before the run completed.
    await keepRoutineActionOutput(system, firstRun!, { tickets: [] });
    await expect(routineToolStepCall(system, firstRun!)).resolves.toMatchObject({
      kept: { output: { tickets: [] } },
    });

    const second = await run([start, action], [line("start", "find")]);
    const [secondRun] = await nodeRuns(second, "find");
    await stopGraphRun(deps, { chainRunId: second, userId: identity.userId });
    await expect(routineToolStepCall(system, secondRun!)).rejects.toThrow(
      "This step is no longer running",
    );

    // A worker of the previous release ran it as a model turn: no output was kept.
    const third = await run([start, action], [line("start", "find")]);
    await finishNode(third, "find", { text: "skipped" });
    expect((await chain(third)).states.find).toMatchObject({
      status: "failed",
      reason: "This step ran on a server that could not take it",
    });
  });

  it("keeps what a test's send would have sent, and tells the owner an Ask me waits", async () => {
    const notified = {
      ...deps,
      events: { ...deps.events, publishChatAlert: vi.fn(async () => undefined) },
    } as RoutineChainDeps;
    const { row: routine, graph } = await graphRoutine(
      [
        start,
        {
          id: "post",
          name: "Send",
          kind: "send",
          to: "chat",
          title: "Note",
          text: "{{start.text}}",
        },
        { id: "ask", name: "Ask me", kind: "ask", show: "Go?", question: "Go?" },
      ],
      [line("start", "post"), line("start", "ask")],
    );
    const id = await startGraphRun(notified, {
      routine,
      graph,
      version: 1,
      test: true,
      event: { kind: "manual", text: "Hello there" },
    });
    const row = await chain(id);
    expect(row.states.post).toMatchObject({
      status: "done",
      stub: true,
      preview: { title: "Note", text: "Hello there", to: "your chat" },
    });
    expect(row.states.ask?.notifiedAt).toBeDefined();
    expect(chainRunView(row).trigger).toBe("test");
    // Nothing was posted in the chat.
    const posted = await system.message.findMany({
      where: { threadId: identity.threadId, role: "bot", runId: null },
    });
    expect(JSON.stringify(posted.map((message) => message.blocks))).not.toContain("Hello there");
  });

  it("shows an action held for approval as waiting, answers it, and runs it on", async () => {
    const answerRunInput = vi.fn(async () => true);
    const owner = { ...deps, events: { ...deps.events, answerRunInput } } as RoutineChainDeps;
    const id = await run(
      [
        start,
        {
          id: "create",
          name: "Create a ticket",
          kind: "action",
          botId: identity.botId,
          tool: "ticket_create",
          args: { title: "Held" },
          askFirst: true,
        },
      ],
      [line("start", "create")],
    );
    const [nodeRun] = await nodeRuns(id, "create");
    // The pause wrote the approval card as the step run's newest message.
    const card = await system.$transaction((tx) =>
      createThreadMessageInTransaction(tx, {
        threadId: nodeRun!.threadId,
        role: "bot",
        botId: identity.botId,
        runId: nodeRun!.id,
        blocks: [{ kind: "text", text: "Create a ticket?" }],
      }),
    );
    await holdRoutineActionForApproval(deps, nodeRun!);
    let row = await chain(id);
    expect(row.states.create).toMatchObject({ status: "waiting", approval: { id: card.id } });
    expect(row.status).toBe("running");

    await expect(
      answerGraphNode(owner, {
        chainRunId: id,
        nodeId: "create",
        userId: identity.userId,
        yes: true,
      }),
    ).resolves.toEqual({ alreadyAnswered: false });
    expect(answerRunInput).toHaveBeenCalledWith(
      expect.objectContaining({ runId: nodeRun!.id, messageId: card.id, answer: "allow" }),
    );

    // The run resumes: the node runs again, then ends with the call's output.
    await expect(routineToolStepCall(system, nodeRun!)).resolves.toMatchObject({ held: true });
    await resumeHeldRoutineAction(deps, nodeRun!);
    row = await chain(id);
    expect(row.states.create?.status).toBe("running");
    expect(row.states.create?.approval).toBeUndefined();
    await finishNode(id, "create", { text: "Created", output: { ticket: { ref: 7 } } });
    row = await chain(id);
    expect(row.states.create).toMatchObject({ status: "done", output: { ticket: { ref: 7 } } });
    expect(row.status).toBe("completed");
  });

  it("judges a graph node's run of a chain started from outside as a webhook run", async () => {
    const { row, graph } = await graphRoutine(
      [start, bot("a", "A", "Summarize the issue")],
      [line("start", "a")],
    );
    const id = await startGraphRun(deps, {
      routine: row,
      graph,
      version: 1,
      event: { kind: "git", text: "An issue was opened" },
    });
    const [nodeRun] = await nodeRuns(id, "a");
    await expect(runApprovalTrigger(system, nodeRun!)).resolves.toEqual({
      trigger: "webhook",
      stepOwnerWords: "Summarize the issue",
    });
  });
});
