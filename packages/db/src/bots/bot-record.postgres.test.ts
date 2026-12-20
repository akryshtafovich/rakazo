import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "../database/client.js";
import { createDb } from "../database/client.js";
import { asSystem, runAsSystem, runAsTenant } from "../database/row-security.js";
import { provisionMessagingIdentity } from "../messaging/messaging.js";
import { createThreadMessageInTransaction } from "../threads/messages.js";
import { listBotChanges } from "./bot-changes.js";
import { createRepos } from "./bot-repository.js";
import { commitBotUpdate } from "./bot-update.js";

const databaseUrl = process.env.DATABASE_URL;
const describePostgres = process.env.VERIFY_DATABASE && databaseUrl ? describe : describe.skip;

describePostgres("a bot's record (PostgreSQL)", () => {
  let prisma: PrismaClient;
  let close: () => Promise<void>;
  let owner: { userId: string; spaceId: string };
  const address = `+1558${randomBytes(4).readUInt32BE() % 10_000_000}`;
  const actor = () => ({ ...owner, email: "record@example.com", isDeploymentOwner: false });
  const tenant = <T>(fn: () => Promise<T>) => runAsTenant(owner, fn);
  const update = (
    bot: { id: string; threadId: string },
    data: Parameters<typeof commitBotUpdate>[0]["data"],
    extra: Partial<Parameters<typeof commitBotUpdate>[0]> = {},
  ) =>
    tenant(() =>
      commitBotUpdate({
        prisma,
        notify: async () => undefined,
        actor: owner,
        spaceId: owner.spaceId,
        threadId: bot.threadId,
        botId: bot.id,
        emitBotUpdated: false,
        change: { source: "settings", userId: owner.userId },
        data,
        ...extra,
      }),
    );

  beforeAll(async () => {
    const db = createDb(databaseUrl!);
    prisma = db.prisma;
    close = async () => {
      await prisma.$disconnect();
      await db.pool.end();
    };
    owner = await runAsSystem("test fixture", () =>
      provisionMessagingIdentity(prisma, { provider: "sendblue", address }),
    );
  });
  afterAll(async () => {
    if (owner) {
      await asSystem(prisma).messagingIdentity.deleteMany({
        where: { provider: "sendblue", address },
      });
      await asSystem(prisma).organization.deleteMany({ where: { id: owner.spaceId } });
      await asSystem(prisma).user.deleteMany({ where: { id: owner.userId } });
    }
    await close?.();
  });

  it("creates a bot by its job", async () => {
    const job = "Keep the flat's papers in order and remind me of due dates.";
    const bot = await tenant(() =>
      createRepos(prisma).createBot(actor(), {
        name: "Moss",
        description: "",
        instructions: "",
        job: `  ${job} `,
        notifyOnFinish: true,
      }),
    );
    expect(bot.instructions).toBe(job);
    expect(bot.presence).toEqual(expect.objectContaining({ state: "ready" }));
    expect(bot.needsYou).toBeUndefined();
  });

  it("records a settings rename and a restore with their source", async () => {
    const bot = await tenant(() =>
      createRepos(prisma).createBot(actor(), {
        name: "Juno",
        description: "",
        instructions: "Sort email.",
        notifyOnFinish: true,
      }),
    );
    await update(bot, { name: "Juno" });
    await update(bot, { name: "June" });
    await update(bot, { instructions: "Sort email. Archive newsletters." });
    await update(bot, { autoSpeak: true }, { change: { source: "chat", messageId: "message-1" } });

    const changes = await tenant(() => listBotChanges(prisma, bot.id));
    expect(
      changes.map(({ changes, source, messageId }) => ({ changes, source, messageId })),
    ).toEqual([
      {
        changes: [{ field: "autoSpeak", before: false, after: true }],
        source: "chat",
        messageId: "message-1",
      },
      {
        changes: [
          {
            field: "instructions",
            before: "Sort email.",
            after: "Sort email. Archive newsletters.",
          },
        ],
        source: "settings",
        messageId: null,
      },
      {
        changes: [{ field: "name", before: "Juno", after: "June" }],
        source: "settings",
        messageId: null,
      },
    ]);

    const versionId = changes[1]!.versionId!;
    expect(versionId).toBeTruthy();
    await update(
      bot,
      {},
      {
        expectedInstructions: "Sort email. Archive newsletters.",
        instructionRestore: { versionId },
      },
    );
    const [restored] = await tenant(() => listBotChanges(prisma, bot.id, 1));
    expect(restored?.changes).toEqual([
      { field: "instructions", before: "Sort email. Archive newsletters.", after: "Sort email." },
    ]);
  });

  it("reports a waiting bot's ask and presence", async () => {
    const bot = await tenant(() =>
      createRepos(prisma).createBot(actor(), {
        name: "Waits",
        description: "",
        instructions: "Ask first.",
        notifyOnFinish: true,
      }),
    );
    const askedAt = await tenant(async () => {
      const task = await prisma.task.create({
        data: {
          spaceId: owner.spaceId,
          userId: owner.userId,
          botId: bot.id,
          threadId: bot.threadId,
          prompt: "test",
          status: "running",
        },
      });
      const run = await prisma.run.create({
        data: {
          spaceId: owner.spaceId,
          userId: owner.userId,
          botId: bot.id,
          threadId: bot.threadId,
          taskId: task.id,
          status: "running",
          trigger: "user_message",
          startedAt: new Date("2026-12-01T09:00:00Z"),
        },
      });
      const message = await prisma.$transaction((tx) =>
        createThreadMessageInTransaction(tx, {
          threadId: bot.threadId,
          botId: bot.id,
          role: "bot",
          runId: run.id,
          blocks: [{ kind: "ask", text: "Send this email to Lena?\nTo: Lena", status: "pending" }],
        }),
      );
      await prisma.run.update({ where: { id: run.id }, data: { status: "waiting_input" } });
      return message.createdAt.toISOString();
    });

    const listed = await tenant(() => createRepos(prisma).listBots(actor(), { botId: bot.id }));
    expect(listed[0]?.presence).toEqual(
      expect.objectContaining({ state: "waiting", since: askedAt }),
    );
    expect(listed[0]?.needsYou).toEqual({ ask: "Send this email to Lena?", since: askedAt });
    const spaceBots = await runAsSystem("roster", () =>
      createRepos(prisma).listSpaceBotsForSpaces([owner.spaceId], owner.userId),
    );
    expect(spaceBots.find((row) => row.id === bot.id)?.needsYou?.ask).toBe(
      "Send this email to Lena?",
    );
  });
});
