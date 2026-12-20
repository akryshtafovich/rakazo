import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { installSecurityEventStore } from "../account/security-events.js";
import type { PrismaClient } from "../database/client.js";
import { createDb } from "../database/client.js";
import { runAsSystem, runAsTenant } from "../database/row-security.js";
import { answerRunInput } from "../threads/thread-ask.js";
import { botAbilityApprovalRules, readBotAbilities, setBotAbility } from "./bot-abilities.js";

const databaseUrl = process.env.DATABASE_URL;
const describePostgres = process.env.VERIFY_DATABASE && databaseUrl ? describe : describe.skip;

describePostgres("bot abilities (PostgreSQL)", () => {
  const suffix = `${process.pid}-${Date.now()}`;
  const ids = {
    organizationId: `abilities-org-${suffix}`,
    spaceId: `abilities-space-${suffix}`,
    ownerId: `abilities-owner-${suffix}`,
    memberId: `abilities-member-${suffix}`,
    botId: `abilities-bot-${suffix}`,
    sharedBotId: `abilities-shared-${suffix}`,
    threadId: `abilities-thread-${suffix}`,
  };
  const owner = { spaceId: ids.spaceId, userId: ids.ownerId };
  const member = { spaceId: ids.spaceId, userId: ids.memberId };
  let db: ReturnType<typeof createDb>;
  let prisma: PrismaClient;

  const transact = <T>(actor: typeof owner, work: (tx: PrismaClient) => Promise<T>) =>
    runAsTenant(actor, () => prisma.$transaction((tx) => work(tx as PrismaClient)));

  beforeAll(async () => {
    db = createDb(databaseUrl!);
    prisma = db.prisma;
    await runAsSystem("test fixture", async () => {
      await prisma.organization.create({
        data: {
          id: ids.organizationId,
          name: "Abilities",
          slug: ids.organizationId,
          createdAt: new Date(),
        },
      });
      await prisma.space.create({
        data: { id: ids.spaceId, organizationId: ids.organizationId, name: "General" },
      });
      for (const [userId, role] of [
        [ids.ownerId, "owner"],
        [ids.memberId, "member"],
      ] as const) {
        await prisma.user.create({
          data: { id: userId, name: userId, email: `${userId}@rakazo.test`, emailVerified: false },
        });
        await prisma.member.create({
          data: {
            id: `m-${userId}`,
            organizationId: ids.organizationId,
            userId,
            role,
            createdAt: new Date(),
          },
        });
        await prisma.spaceMember.create({
          data: {
            id: `sm-${userId}`,
            spaceId: ids.spaceId,
            organizationId: ids.organizationId,
            userId,
            role,
            createdAt: new Date(),
          },
        });
      }
      await prisma.bot.create({
        data: {
          id: ids.botId,
          spaceId: ids.spaceId,
          userId: ids.ownerId,
          name: "Juno",
          color: "#000",
          // Everyone in the Space may use it; only its owner may edit it.
          spaceRole: "user",
          disabledBuiltinTools: ["web_search", "web_fetch", "browser_navigate", "browser_snapshot"],
        },
      });
      // Members of the Space may edit this one, as new Space bots default to.
      await prisma.bot.create({
        data: {
          id: ids.sharedBotId,
          spaceId: ids.spaceId,
          userId: ids.ownerId,
          name: "Iris",
          color: "#000",
          disabledBuiltinTools: ["web_fetch"],
        },
      });
      await prisma.thread.create({
        data: { id: ids.threadId, spaceId: ids.spaceId, userId: ids.ownerId, botId: ids.botId },
      });
      await prisma.connection.create({
        data: {
          spaceId: ids.spaceId,
          userId: ids.ownerId,
          connectorId: "composio",
          provider: "gmail",
          displayName: "Gmail",
          status: "connected",
        },
      });
    });
  });

  afterAll(async () => {
    if (!db) return;
    await runAsSystem("test cleanup", async () => {
      await prisma.organization.deleteMany({ where: { id: ids.organizationId } });
      await prisma.user.deleteMany({ where: { id: { in: [ids.ownerId, ids.memberId] } } });
    });
    await prisma.$disconnect();
    await db.pool.end();
  });

  const levelOf = async (actor: typeof owner, actionId: string) => {
    const abilities = await runAsTenant(actor, () => readBotAbilities(prisma, actor, ids.botId));
    return abilities.apps.flatMap((app) => app.actions).find((action) => action.id === actionId);
  };

  it("lists connected apps and reads an older disabled list as Off", async () => {
    const abilities = await runAsTenant(owner, () => readBotAbilities(prisma, owner, ids.botId));
    expect(abilities.canEdit).toBe(true);
    expect(abilities.apps.map((app) => app.id)).toContain("gmail");
    expect(abilities.apps.map((app) => app.id)).not.toContain("google-calendar");
    expect(await levelOf(owner, "web.read")).toMatchObject({ level: "off", chosen: true });
    expect(await levelOf(owner, "gmail.send")).toMatchObject({ level: "ask", chosen: false });
  });

  it("refuses a member who may use but not edit the bot", async () => {
    await expect(
      transact(member, (tx) =>
        setBotAbility(tx, member, { botId: ids.botId, actionId: "gmail.send", level: "allow" }),
      ),
    ).rejects.toThrow();
    // Gmail is the owner's connection, so only the owner's listing shows it.
    expect((await levelOf(owner, "gmail.send"))?.level).toBe("ask");
    expect(
      (await runAsTenant(member, () => readBotAbilities(prisma, member, ids.botId))).canEdit,
    ).toBe(false);
  });

  it("sets a level for the owner and returns the one it replaced", async () => {
    const change = await transact(owner, (tx) =>
      setBotAbility(tx, owner, { botId: ids.botId, actionId: "gmail.send", level: "allow" }),
    );
    expect(change).toEqual({
      botId: ids.botId,
      actionId: "gmail.send",
      level: "allow",
      previousLevel: "ask",
    });
    expect(await levelOf(owner, "gmail.send")).toMatchObject({ level: "allow", chosen: true });
  });

  it("applies a chosen Allow only to runs of someone who may edit the bot", async () => {
    const run = { botId: ids.botId, spaceId: ids.spaceId };
    const allows = (rules: Awaited<ReturnType<typeof botAbilityApprovalRules>>) =>
      rules.some(
        (rule) => rule.matchValue === "GMAIL_SEND_EMAIL" && rule.effect === "always_allow",
      );
    expect(
      allows(
        await runAsTenant(owner, () =>
          botAbilityApprovalRules(prisma, { ...run, userId: ids.ownerId }),
        ),
      ),
    ).toBe(true);
    expect(
      allows(
        await runAsTenant(member, () =>
          botAbilityApprovalRules(prisma, { ...run, userId: ids.memberId }),
        ),
      ),
    ).toBe(false);
  });

  it("keeps a built-in action's Off in the disabled built-ins, both ways", async () => {
    await transact(owner, (tx) =>
      setBotAbility(tx, owner, { botId: ids.botId, actionId: "computer.commands", level: "off" }),
    );
    const off = await runAsSystem("read", () =>
      prisma.bot.findUniqueOrThrow({
        where: { id: ids.botId },
        select: { disabledBuiltinTools: true },
      }),
    );
    expect(off.disabledBuiltinTools).toEqual(expect.arrayContaining(["shell", "sandbox"]));
    const back = await transact(owner, (tx) =>
      setBotAbility(tx, owner, { botId: ids.botId, actionId: "web.read", level: "ask" }),
    );
    expect(back.previousLevel).toBe("off");
    const on = await runAsSystem("read", () =>
      prisma.bot.findUniqueOrThrow({
        where: { id: ids.botId },
        select: { disabledBuiltinTools: true },
      }),
    );
    expect(on.disabledBuiltinTools).not.toContain("web_fetch");
    expect(on.disabledBuiltinTools).toContain("shell");
  });

  it("never lets the bot itself turn back on a tool the owner disabled", async () => {
    // The owner disabled only web_fetch; Ask on "Search and read pages" would bring it back.
    await expect(
      transact(owner, (tx) =>
        setBotAbility(
          tx,
          owner,
          { botId: ids.sharedBotId, actionId: "web.read", level: "ask" },
          false,
        ),
      ),
    ).rejects.toThrow("needs the owner's approval");
    const bot = await runAsSystem("read", () =>
      prisma.bot.findUniqueOrThrow({
        where: { id: ids.sharedBotId },
        select: { disabledBuiltinTools: true },
      }),
    );
    expect(bot.disabledBuiltinTools).toEqual(["web_fetch"]);
  });

  it("applies one editor's Allow only to that editor's runs", async () => {
    await transact(member, (tx) =>
      setBotAbility(tx, member, { botId: ids.sharedBotId, actionId: "gmail.send", level: "allow" }),
    );
    const allows = async (actor: typeof owner) =>
      (
        await runAsTenant(actor, () =>
          botAbilityApprovalRules(prisma, { botId: ids.sharedBotId, ...actor }),
        )
      ).some((rule) => rule.matchValue === "GMAIL_SEND_EMAIL" && rule.effect === "always_allow");
    expect(await allows(member)).toBe(true);
    expect(await allows(owner)).toBe(false);
  });

  it("forgets the choice when a built-in goes back to its default", async () => {
    for (const level of ["off", "allow"] as const)
      await transact(owner, (tx) =>
        setBotAbility(tx, owner, { botId: ids.sharedBotId, actionId: "computer.files", level }),
      );
    const rows = await runAsSystem("read", () =>
      prisma.botAbilityRule.count({ where: { botId: ids.sharedBotId, action: "computer.files" } }),
    );
    expect(rows).toBe(0);
    const rules = await runAsTenant(owner, () =>
      botAbilityApprovalRules(prisma, { botId: ids.sharedBotId, ...owner }),
    );
    expect(rules.filter((rule) => rule.matchValue === "write_file")).toEqual([]);
  });

  it("lets a bot make itself stricter, never looser without a person's approval", async () => {
    const set = (level: "off" | "ask" | "allow", mayLoosen: boolean) =>
      transact(owner, (tx) =>
        setBotAbility(tx, owner, { botId: ids.botId, actionId: "gmail.delete", level }, mayLoosen),
      );
    await expect(set("off", false)).resolves.toMatchObject({ previousLevel: "ask" });
    await expect(set("ask", false)).rejects.toThrow("needs the owner's approval");
    expect((await levelOf(owner, "gmail.delete"))?.level).toBe("off");
    await expect(set("ask", true)).resolves.toMatchObject({ previousLevel: "off" });
  });

  describe("answering an approval card", () => {
    let count = 0;
    /** A run waiting on a Send email card, as the gate leaves it. */
    const draft = {
      source: "Gmail",
      keys: { to: "recipient_email", subject: "subject", body: "body" },
      values: { kind: "email", to: "lena@example.test", subject: "Friday", body: "Hi" },
    };
    async function waitingCard(actions: string[], withDraft = false) {
      count += 1;
      const runId = `abilities-run-${suffix}-${count}`;
      const effectId = `abilities-effect-${suffix}-${count}`;
      const messageId = `abilities-message-${suffix}-${count}`;
      await runAsSystem("test fixture", async () => {
        const task = await prisma.task.create({
          data: {
            spaceId: ids.spaceId,
            botId: ids.botId,
            threadId: ids.threadId,
            userId: ids.ownerId,
            prompt: "Reply to Lena",
            status: "running",
          },
        });
        await prisma.run.create({
          data: {
            id: runId,
            spaceId: ids.spaceId,
            botId: ids.botId,
            threadId: ids.threadId,
            taskId: task.id,
            userId: ids.ownerId,
            status: "waiting_input",
            trigger: "user",
          },
        });
        await prisma.externalEffect.create({
          data: {
            id: effectId,
            spaceId: ids.spaceId,
            runId,
            kind: "GMAIL_SEND_EMAIL",
            idempotencyKey: `abilities-key-${suffix}-${count}`,
            status: "intended",
            request: { recipient_email: "lena@example.test", subject: "Friday", body: "Hi" },
          },
        });
        await prisma.message.create({
          data: {
            id: messageId,
            threadId: ids.threadId,
            runId,
            seq: 1000 + count,
            role: "bot",
            blocks: [
              {
                kind: "ask",
                text: "Allow Gmail send email?",
                approvalEffectId: effectId,
                ability: {
                  botId: ids.botId,
                  actionId: "gmail.send",
                  label: "Send email",
                  appName: "Gmail",
                },
                ...(withDraft ? { outgoingDraft: draft } : {}),
                status: "pending",
                actions: actions.map((id) => ({ id, label: id })),
              },
            ],
          },
        });
      });
      const answer = (input: Partial<Parameters<typeof answerRunInput>[1]>) =>
        runAsTenant(owner, () =>
          answerRunInput(
            prisma,
            {
              spaceId: ids.spaceId,
              threadId: ids.threadId,
              runId,
              messageId,
              answeredByUserId: ids.ownerId,
              answer: "allow",
              ...input,
            },
            undefined,
            { abilityWriter: setBotAbility },
          ),
        );
      const effect = () =>
        runAsSystem("read", () =>
          prisma.externalEffect.findUniqueOrThrow({ where: { id: effectId } }),
        );
      return { answer, effect };
    }

    it("hands a refusal reason to the bot with the denial", async () => {
      const card = await waitingCard(["allow", "deny"]);
      await expect(card.answer({ answer: "allow", reason: "Not yet" })).resolves.toBe(false);
      await expect(card.answer({ answer: "deny", reason: "Wait until Monday" })).resolves.toBe(
        true,
      );
      const effect = await card.effect();
      expect(effect.status).toBe("denied");
      expect(effect.result).toMatchObject({ refusalReason: "Wait until Monday" });
    });

    it("allows the action for this bot on always, and returns what Undo needs", async () => {
      await transact(owner, (tx) =>
        setBotAbility(tx, owner, { botId: ids.botId, actionId: "gmail.send", level: "ask" }),
      );
      // A card that does not offer "always" never takes it.
      const onceOnly = await waitingCard(["allow", "deny"]);
      await expect(onceOnly.answer({ answer: "always", alwaysFor: "bot" })).resolves.toBe(false);
      expect((await onceOnly.effect()).status).toBe("intended");
      const card = await waitingCard(["allow", "always", "deny"]);
      installSecurityEventStore(prisma);
      try {
        await expect(card.answer({ answer: "always", alwaysFor: "bot" })).resolves.toEqual({
          ability: {
            botId: ids.botId,
            actionId: "gmail.send",
            level: "allow",
            previousLevel: "ask",
          },
        });
      } finally {
        installSecurityEventStore(undefined);
      }
      expect((await card.effect()).status).toBe("approved");
      const events = await runAsSystem("read", () =>
        prisma.securityEvent.findMany({
          where: { userId: ids.ownerId, type: "approval.policy.changed" },
        }),
      );
      expect(events.map((event) => event.metadata)).toContainEqual(
        expect.objectContaining({ kind: "bot_ability", via: "approval", ability: "gmail.send" }),
      );
      expect((await levelOf(owner, "gmail.send"))?.level).toBe("allow");
      const accountRules = await runAsSystem("read", () =>
        prisma.userActionApprovalRule.count({ where: { userId: ids.ownerId } }),
      );
      expect(accountRules).toBe(0);
    });

    it("sends the draft as the person edited it", async () => {
      const card = await waitingCard(["allow", "deny"], true);
      const edited = { ...draft.values, kind: "email" as const, body: "Hi Lena, 14:00 works." };
      await expect(card.answer({ answer: "allow", edited })).resolves.toBe(true);
      const effect = await card.effect();
      expect(effect.status).toBe("approved");
      expect(effect.request).toMatchObject({ body: "Hi Lena, 14:00 works.", subject: "Friday" });
    });

    it("keeps the account-wide always for older apps", async () => {
      const card = await waitingCard(["allow", "always", "deny"]);
      await expect(card.answer({ answer: "always" })).resolves.toBe(true);
      const rules = await runAsSystem("read", () =>
        prisma.userActionApprovalRule.findMany({ where: { userId: ids.ownerId } }),
      );
      expect(rules).toEqual([
        expect.objectContaining({
          effect: "always_allow",
          matchKind: "tool",
          matchValue: "GMAIL_SEND_EMAIL",
        }),
      ]);
    });
  });
});
