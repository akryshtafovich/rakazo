import { randomBytes } from "node:crypto";
import { createRouterClient } from "@orpc/server";
import type { MessagingInboundMessage } from "@rakazo/adapter-kit";
import { MessagingDelivery } from "@rakazo/adapters";
import type { PrismaClient } from "@rakazo/db";
import { asSystem, createDb, createThreadEvents, runAsSystem } from "@rakazo/db";
import { MarkdownMemoryStore } from "@rakazo/memory";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { RouterDeps } from "../router.js";
import { createRouter } from "../router.js";
import { createMessagingInboundHandler } from "./messaging-inbound.js";

// The runtime login applies row-level security as a deployment does; the owner login seeds.
const runtimeUrl = process.env.DATABASE_URL;
const migrationUrl = process.env.DATABASE_MIGRATION_URL;
const enabled =
  process.env.VERIFY_DATABASE && runtimeUrl && migrationUrl && runtimeUrl !== migrationUrl;

describe.skipIf(!enabled)("whom a bot listens to in a group (API, PostgreSQL)", () => {
  const suffix = randomBytes(4).toString("hex");
  const organizationId = `listen-org-${suffix}`;
  const spaceId = `listen-space-${suffix}`;
  const alice = `listen-alice-${suffix}`;
  const mallory = `listen-mallory-${suffix}`;
  const botId = `listen-bot-${suffix}`;
  const otherBotId = `listen-other-${suffix}`;
  const guest = `guest-${suffix}`;
  const stranger = `stranger-${suffix}`;
  const admin = `admin-${suffix}`;
  const group = `telegram:listen-${suffix}`;
  let owner: ReturnType<typeof createDb>;
  let app: ReturnType<typeof createDb>;
  let system: PrismaClient;
  let inbound: (event: MessagingInboundMessage) => Promise<void>;
  const jobs = {
    cancel: vi.fn(async () => undefined),
    enqueue: vi.fn(async () => undefined),
    enqueueIn: vi.fn(async () => undefined),
    enqueueManyIn: vi.fn(async () => undefined),
    cancelIn: vi.fn(async () => undefined),
    pendingUntil: vi.fn(async () => ({ until: null, own: false })),
    lockQueueIn: vi.fn(async () => undefined),
    releaseFollowersIn: vi.fn(async () => undefined),
    close: vi.fn(),
  };

  const as = (userId: string) =>
    createRouterClient(
      createRouter({
        prisma: app.prisma,
        env: {},
        events: createThreadEvents(app.prisma),
        memory: new MarkdownMemoryStore(app.prisma),
        jobs,
        artifacts: { put: vi.fn(), remove: vi.fn() },
        memoryProviders: { resolve: vi.fn(async () => null) },
      } as unknown as RouterDeps),
      {
        context: {
          actor: {
            spaceId,
            userId,
            email: `${userId}@rakazo.test`,
            isDeploymentOwner: false,
          },
        },
      },
    );
  const say = (from: string, content: string, details: Partial<MessagingInboundMessage> = {}) =>
    inbound({
      type: "message",
      provider: "telegram",
      handle: `in-${randomBytes(6).toString("hex")}`,
      threadId: group,
      isDirect: false,
      from,
      fromLabel: null,
      channelName: "Family",
      participants: [],
      content,
      mediaUrl: null,
      ...details,
    } as MessagingInboundMessage);
  /** Who each message holding `text` came from, once per bot chat it reached. */
  const heard = async (text: string) =>
    (
      await system.message.findMany({
        where: { thread: { spaceId }, role: "user" },
        select: { blocks: true, threadId: true },
      })
    )
      .flatMap((message) => message.blocks as Array<Record<string, unknown>>)
      .filter((block) => block.text === text)
      .map((block) => block.fromLabel);
  const joinedGroup = async () => {
    const [membership] = await as(alice).messaging.channels.list();
    return membership!;
  };

  beforeAll(async () => {
    owner = createDb(migrationUrl!);
    app = createDb(runtimeUrl!, { poolMax: 4 });
    system = asSystem(owner.prisma);
    const createdAt = new Date();
    await system.organization.create({
      data: { id: organizationId, name: "Home", slug: organizationId, createdAt },
    });
    await system.space.create({ data: { id: spaceId, organizationId, name: "Home" } });
    for (const [userId, role] of [
      [alice, "owner"],
      [mallory, "member"],
    ] as const) {
      await system.user.create({
        data: { id: userId, name: "Alice", email: `${userId}@rakazo.test`, emailVerified: true },
      });
      await system.member.create({
        data: { id: `${userId}-member`, organizationId, userId, role, createdAt },
      });
      await system.spaceMember.upsert({
        where: { spaceId_userId: { spaceId, userId } },
        create: { id: `${userId}-space`, spaceId, organizationId, userId, role, createdAt },
        update: { role },
      });
    }
    for (const id of [botId, otherBotId]) {
      await system.bot.create({
        data: { id, spaceId, userId: alice, name: "Scout", color: "#000" },
      });
      await system.thread.create({ data: { spaceId, botId: id, userId: alice } });
    }
    await system.messagingIdentity.create({
      data: { provider: "telegram", address: alice, userId: alice, spaceId, botId },
    });
    const events = createThreadEvents(app.prisma);
    const delivery = new MessagingDelivery({
      prisma: app.prisma,
      messaging: { platforms: () => [] } as never,
      events,
      jobs,
      artifacts: { get: vi.fn() },
    });
    vi.spyOn(delivery, "send").mockResolvedValue(undefined);
    const handler = createMessagingInboundHandler({
      prisma: app.prisma,
      events,
      jobs,
      delivery,
      sandbox: {} as never,
      provision: vi.fn(),
      openSignup: false,
    });
    inbound = (event) => runAsSystem("test inbound", () => handler(event));

    await say(alice, "hello");
    const invited = await joinedGroup();
    expect(invited.people).toBeUndefined();
    await as(alice).messaging.channels.respond({ membershipId: invited.id, accept: true });
  });

  afterAll(async () => {
    if (!owner) return;
    await system.messagingChannel.deleteMany({ where: { threadId: group } });
    await system.messagingIdentity.deleteMany({ where: { spaceId } });
    await system.space.deleteMany({ where: { id: spaceId } });
    await system.user.deleteMany({ where: { id: { in: [alice, mallory] } } });
    await system.organization.deleteMany({ where: { id: organizationId } });
    await owner.prisma.$disconnect();
    await owner.pool.end();
    await app.prisma.$disconnect();
    await app.pool.end();
  });

  it("hears a person only after the owner turns them on, and until turned off", async () => {
    await say(guest, "too early", { fromLabel: "Guest", fromHandle: "guest_example" });
    await say(stranger, "me too", { fromLabel: "Guest" });
    expect(await heard("too early")).toEqual([]);

    const group = await joinedGroup();
    expect(group.people).toEqual([
      { id: expect.any(String), name: "Guest", handle: "guest_example", listening: false },
      { id: expect.any(String), name: "Guest", handle: null, listening: false },
    ]);
    const person = { membershipId: group.id, personId: group.people![0]!.id };
    const on = await as(alice).messaging.channels.setListening({ ...person, listening: true });
    expect(on.people?.map(({ listening }) => listening)).toEqual([true, false]);

    await say(guest, "add dinner", { fromLabel: "Guest" });
    // The same name does not let another account in.
    await say(stranger, "add mine", { fromLabel: "Guest" });
    expect(await heard("add dinner")).toEqual(["Guest"]);
    expect(await heard("add mine")).toEqual([]);

    await as(alice).messaging.channels.setListening({ ...person, listening: false });
    await say(guest, "no longer", { fromLabel: "Guest" });
    expect(await heard("no longer")).toEqual([]);
  });

  it("keeps both choices made at the same time", async () => {
    const { id: membershipId, people } = await joinedGroup();
    const setAll = (listening: boolean) =>
      Promise.all(
        people!.map(({ id }) =>
          as(alice).messaging.channels.setListening({ membershipId, personId: id, listening }),
        ),
      );
    await setAll(true);
    expect((await joinedGroup()).people?.map(({ listening }) => listening)).toEqual([true, true]);
    await setAll(false);
  });

  it("lets nobody but the owner choose", async () => {
    const { id: membershipId, people } = await joinedGroup();
    await expect(
      as(mallory).messaging.channels.setListening({
        membershipId,
        personId: people![0]!.id,
        listening: true,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await joinedGroup()).people?.some(({ listening }) => listening)).toBe(false);
  });

  it("never offers or hears an address several people share", async () => {
    await say(admin, "as an admin", { fromLabel: "Group", fromShared: true });
    expect((await joinedGroup()).people?.map(({ name }) => name)).toEqual(["Guest", "Guest"]);
    expect(await heard("as an admin")).toEqual([]);
  });

  it("forgets the choice when the chat app moves to another bot, and stops when the bot leaves", async () => {
    const turnOn = async () => {
      const { id: membershipId, people } = await joinedGroup();
      await as(alice).messaging.channels.setListening({
        membershipId,
        personId: people![0]!.id,
        listening: true,
      });
      return membershipId;
    };
    await turnOn();
    const { identityId } = await joinedGroup();
    await as(alice).messaging.identities.setBot({ identityId, botId: otherBotId });
    await say(guest, "to the new bot", { fromLabel: "Guest" });
    expect(await heard("to the new bot")).toEqual([]);

    const membershipId = await turnOn();
    await as(alice).messaging.channels.leave({ membershipId });
    await say(guest, "after leaving", { fromLabel: "Guest" });
    expect(await heard("after leaving")).toEqual([]);
  });
});
