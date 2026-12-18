import { randomUUID } from "node:crypto";
import type { BackgroundJob, JobPublisher } from "@rakazo/adapter-kit";
import type { RoutineStep } from "@rakazo/contracts";
import type { PrismaClient, ThreadEvents } from "@rakazo/db";
import { asSystem, createDb, provisionMessagingIdentity, runAsSystem } from "@rakazo/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RoutineChainDeps } from "./chain-runs.js";
import {
  answerChainRun,
  routineToolStepCall,
  settleChainStep,
  startChainRun,
} from "./chain-runs.js";

const url = process.env.DATABASE_URL;
const describePostgres = process.env.VERIFY_DATABASE === "1" && url ? describe : describe.skip;

describePostgres("routine chains (PostgreSQL)", () => {
  let db: ReturnType<typeof createDb>;
  let system: PrismaClient;
  let identity: { userId: string; spaceId: string; botId: string; threadId: string };
  let deps: RoutineChainDeps;
  const enqueued: BackgroundJob[] = [];
  const address = `routine-chain-${randomUUID()}@rakazo.test`;

  beforeAll(async () => {
    db = createDb(url!);
    system = asSystem(db.prisma);
    const provisioned = await runAsSystem("routine chain fixture", () =>
      provisionMessagingIdentity(db.prisma, { provider: "email", address }),
    );
    const { userId, spaceId, botId, threadId } = provisioned;
    identity = { userId, spaceId, botId, threadId };
    const jobs = {
      enqueue: async (job: BackgroundJob) => void enqueued.push(job),
      enqueueIn: async (_tx: unknown, job: BackgroundJob) => void enqueued.push(job),
      cancelIn: async () => undefined,
      cancel: async () => undefined,
    } as unknown as JobPublisher;
    const events = {
      notify: async () => undefined,
      publishSpaceChange: async () => undefined,
    } as unknown as ThreadEvents;
    deps = { prisma: system, jobs, events };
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

  async function routine(steps: RoutineStep[]) {
    return system.routine.create({
      data: {
        ...identity,
        name: `chain ${randomUUID()}`,
        prompt: "Sort the mail",
        crons: [],
        steps,
        liveVersion: 1,
      },
    });
  }

  /** The step's run ends the way the executor ends it, then its result is handed back. */
  async function finishStep(chainRunId: string, stepId: string, text: string) {
    const run = await system.run.findFirstOrThrow({
      where: { routineChainRunId: chainRunId, routineStepId: stepId },
    });
    expect(run.trigger).toBe("routine_step");
    await system.run.update({ where: { id: run.id }, data: { status: "completed" } });
    await settleChainStep(deps, run, { status: "completed", text });
    return run;
  }

  const chain = (id: string) => system.routineChainRun.findUniqueOrThrow({ where: { id } });

  it("runs bot, condition, ask and send in order, and resumes once on the owner's answer", async () => {
    const steps: RoutineStep[] = [
      {
        id: "draft",
        kind: "bot",
        botId: identity.botId,
        instruction: "Draft a reply",
        modelProvider: null,
        modelId: null,
        thinkingLevel: null,
      },
      {
        id: "urgent",
        kind: "condition",
        question: "Is it urgent?",
        yes: [{ id: "check", kind: "ask", question: "Send this reply?" }],
        no: [],
        yesEnds: false,
        noEnds: true,
      },
      { id: "post", kind: "send", to: "chat" },
    ];
    const row = await routine(steps);
    const id = await startChainRun(deps, {
      routine: row,
      steps,
      version: 1,
      event: { kind: "email", text: "The server is down" },
      startKey: "mail-1",
    });
    // A retried delivery finds the run it already started.
    await expect(
      startChainRun(deps, {
        routine: row,
        steps,
        version: 1,
        event: { kind: "email", text: "The server is down" },
        startKey: "mail-1",
      }),
    ).resolves.toBe(id);

    const draft = await finishStep(id, "draft", "We are on it.");
    // A second hand-back of the same run changes nothing.
    await settleChainStep(deps, draft, { status: "completed", text: "Something else" });
    const condition = await system.run.findFirstOrThrow({
      where: { routineChainRunId: id, routineStepId: "urgent" },
      include: { task: true },
    });
    expect(condition.task?.prompt).toContain("We are on it.");
    await finishStep(id, "urgent", "Yes. The server is down.");

    const waiting = await chain(id);
    expect(waiting.status).toBe("waiting");
    expect(waiting.waitingStepId).toBe("check");

    const [first, second] = await Promise.all([
      answerChainRun(deps, {
        chainRunId: id,
        userId: identity.userId,
        yes: true,
        result: "We are on it, back in an hour.",
      }),
      answerChainRun(deps, { chainRunId: id, userId: identity.userId, yes: false }),
    ]);
    expect([first.alreadyAnswered, second.alreadyAnswered].sort()).toEqual([false, true]);

    const done = await chain(id);
    const state = done.state as Record<string, { status: string; result?: string }>;
    if (first.alreadyAnswered === false) {
      expect(done.status).toBe("completed");
      expect(state.post?.status).toBe("done");
      const posted = await system.message.findFirst({
        where: { threadId: identity.threadId, role: "bot" },
        orderBy: { createdAt: "desc" },
      });
      expect(JSON.stringify(posted?.blocks)).toContain("back in an hour");
    } else {
      expect(done.status).toBe("declined");
    }
  });

  it("a test run records what a send would do and delivers nothing", async () => {
    const steps: RoutineStep[] = [
      {
        id: "read",
        kind: "bot",
        botId: identity.botId,
        instruction: "Read it",
        modelProvider: null,
        modelId: null,
        thinkingLevel: null,
      },
      { id: "post", kind: "send", to: "chat" },
    ];
    const row = await routine(steps);
    const before = await system.message.count({ where: { threadId: identity.threadId } });
    const id = await startChainRun(deps, {
      routine: row,
      steps,
      version: 1,
      test: true,
      event: { kind: "test", text: "A sample" },
    });
    await finishStep(id, "read", "Read.");
    const done = await chain(id);
    expect(done.status).toBe("completed");
    expect((done.state as Record<string, { result?: string }>).post?.result).toBe(
      "Would post in your chat",
    );
    expect(await system.message.count({ where: { threadId: identity.threadId } })).toBe(before);
  });

  it("stops at a failed step, and only the owner may answer", async () => {
    const steps: RoutineStep[] = [
      {
        id: "read",
        kind: "bot",
        botId: identity.botId,
        instruction: "Read it",
        modelProvider: null,
        modelId: null,
        thinkingLevel: null,
      },
      { id: "post", kind: "send", to: "chat" },
    ];
    const row = await routine(steps);
    const id = await startChainRun(deps, {
      routine: row,
      steps,
      version: 1,
      event: { kind: "manual", text: "By hand" },
    });
    const run = await system.run.findFirstOrThrow({ where: { routineChainRunId: id } });
    await system.run.update({ where: { id: run.id }, data: { status: "failed" } });
    await settleChainStep(deps, run, { status: "failed", text: "The model refused" });
    const done = await chain(id);
    const state = done.state as Record<string, { status: string; reason?: string }>;
    expect(done.status).toBe("failed");
    expect(state.read?.reason).toBe("The model refused");
    expect(state.post).toBeUndefined();
    await expect(
      answerChainRun(deps, { chainRunId: id, userId: randomUUID(), yes: true }),
    ).rejects.toThrow("No such run");
  });

  it("gives a tool step's run its call, filled from the result before it", async () => {
    const steps: RoutineStep[] = [
      {
        id: "find",
        kind: "bot",
        botId: identity.botId,
        instruction: "Find the ticket",
        modelProvider: null,
        modelId: null,
        thinkingLevel: null,
      },
      {
        id: "file",
        kind: "tool",
        botId: identity.botId,
        tool: "ticket_create",
        args: {
          title: "{{previous.title}}",
          body: "From {{start}}",
          priority: "{{previous.rank}}",
        },
      },
    ];
    const row = await routine(steps);
    const id = await startChainRun(deps, {
      routine: row,
      steps,
      version: 1,
      event: { kind: "test", text: "a sample" },
      test: true,
    });
    await finishStep(id, "find", '{"title":"Login fails","rank":2}');
    const run = await system.run.findFirstOrThrow({
      where: { routineChainRunId: id, routineStepId: "file" },
    });
    await expect(routineToolStepCall(system, run)).resolves.toEqual({
      tool: "ticket_create",
      args: { title: "Login fails", body: "From a sample", priority: 2 },
      test: true,
    });
    const botRun = await system.run.findFirstOrThrow({
      where: { routineChainRunId: id, routineStepId: "find" },
    });
    await expect(routineToolStepCall(system, botRun)).resolves.toBeNull();
  });
});
