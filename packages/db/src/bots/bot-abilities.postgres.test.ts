import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "../database/client.js";
import { createDb } from "../database/client.js";
import { runAsSystem, runAsTenant } from "../database/row-security.js";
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
});
