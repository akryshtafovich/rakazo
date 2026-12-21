import type { AbilityLevel, Actor, BotAbilities, BotAbilityChange } from "@rakazo/contracts";
import { AbilityLevelSchema, disabledBuiltinToolSet } from "@rakazo/contracts";
import type { ActionApprovalRule } from "@rakazo/core";
import {
  ABILITY_CATALOG,
  abilityAction,
  abilityApprovalRules,
  abilityLevel,
  ClientError,
  isBuiltinAbility,
  loosensAbility,
  resolveActionApprovalDetail,
} from "@rakazo/core";
import type { Prisma, PrismaClient } from "../database/client.js";
import { IsolationError } from "../database/scope.js";
import { connectionListIn } from "../spaces/organization-items.js";
import { isSpaceOwner } from "../spaces/space-members.js";
import { listApprovalRules } from "./approval-settings.js";
import { visibleBotWhere } from "./bot-access.js";
import { assertCanChangeBot } from "./member-threads.js";

type Db = Prisma.TransactionClient | PrismaClient;
type Scope = Pick<Actor, "spaceId" | "userId">;

const editSelect = {
  id: true,
  userId: true,
  spaceId: true,
  conversationMode: true,
  access: true,
  spaceRole: true,
  disabledBuiltinTools: true,
} as const;

/** The levels chosen for a bot and who chose each. Unknown actions and levels are skipped. */
async function chosenAbilities(
  db: Pick<PrismaClient, "botAbilityRule">,
  botId: string,
): Promise<Map<string, { level: AbilityLevel; by: string | null }>> {
  const rows = await db.botAbilityRule.findMany({ where: { botId } });
  const chosen = new Map<string, { level: AbilityLevel; by: string | null }>();
  for (const row of rows) {
    const level = AbilityLevelSchema.safeParse(row.level);
    if (level.success && abilityAction(row.action))
      chosen.set(row.action, { level: level.data, by: row.updatedByUserId });
  }
  return chosen;
}

/** The levels chosen for a bot, by action id. */
async function chosenAbilityLevels(
  db: Pick<PrismaClient, "botAbilityRule">,
  botId: string,
): Promise<Map<string, AbilityLevel>> {
  const chosen = await chosenAbilities(db, botId);
  return new Map([...chosen].map(([action, { level }]) => [action, level]));
}

/** Every catalog action's current level for a bot, chosen or default. */
export async function botAbilityLevels(
  db: Pick<PrismaClient, "bot" | "botAbilityRule">,
  botId: string,
): Promise<Map<string, AbilityLevel>> {
  const [bot, chosen] = await Promise.all([
    db.bot.findUniqueOrThrow({ where: { id: botId }, select: { disabledBuiltinTools: true } }),
    chosenAbilityLevels(db, botId),
  ]);
  const disabled = disabledBuiltinToolSet(bot.disabledBuiltinTools);
  return new Map(
    ABILITY_CATALOG.flatMap((app) => app.actions).map((action) => [
      action.id,
      abilityLevel(action, chosen.get(action.id), disabled).level,
    ]),
  );
}

/** Whether `actor` may change this bot's settings, as Settings checks it. */
export async function mayEditBot(
  db: Db,
  actor: Scope,
  bot: Parameters<typeof assertCanChangeBot>[2],
): Promise<boolean> {
  try {
    await assertCanChangeBot(db, actor, bot);
    return true;
  } catch (error) {
    if (error instanceof ClientError || error instanceof IsolationError) return false;
    throw error;
  }
}

/**
 * The approval rules a bot's abilities add to a run of `userId`. A chosen Allow joins only when
 * that user chose it and may still edit the bot: another member's runs keep their own rules.
 */
export async function botAbilityApprovalRules(
  db: Db,
  run: { botId: string; userId: string; spaceId: string },
): Promise<ActionApprovalRule[]> {
  const chosen = await chosenAbilities(db, run.botId);
  const own = [...chosen]
    .filter(([, choice]) => choice.level === "allow" && choice.by === run.userId)
    .map(([action]) => action);
  // The bot is read only to check an Allow this user chose; most runs have none.
  const bot = own.length
    ? await db.bot.findFirst({
        where: { id: run.botId, spaceId: run.spaceId },
        select: editSelect,
      })
    : null;
  const allowChosen = new Set(bot && (await mayEditBot(db, run, bot)) ? own : []);
  const levels = new Map([...chosen].map(([action, { level }]) => [action, level]));
  return abilityApprovalRules(levels, { allowChosen });
}

/** "What <bot> can do" for `actor`: the apps the bot can use with each action's level. */
export async function readBotAbilities(
  prisma: PrismaClient,
  actor: Scope,
  botId: string,
): Promise<BotAbilities> {
  const owner = await isSpaceOwner(prisma, actor);
  const bot = await prisma.bot.findFirst({
    where: { id: botId, spaceId: actor.spaceId, AND: [visibleBotWhere(actor.userId, owner)] },
    select: editSelect,
  });
  if (!bot) throw new IsolationError();
  const [chosen, canEdit, mailbox, connections, rules] = await Promise.all([
    chosenAbilityLevels(prisma, bot.id),
    mayEditBot(prisma, actor, bot),
    prisma.botEmailAddress.findUnique({ where: { botId: bot.id }, select: { botId: true } }),
    connectionListIn(prisma, actor).then((where) =>
      prisma.connection.findMany({
        where: { AND: [where, { status: "connected" }] },
        select: { provider: true },
      }),
    ),
    listApprovalRules(prisma, actor),
  ]);
  const providers = new Set(connections.map((row) => row.provider.trim().toLowerCase()));
  const denies = (rules as ActionApprovalRule[]).filter((rule) => rule.effect === "deny");
  const disabled = disabledBuiltinToolSet(bot.disabledBuiltinTools);
  const apps = ABILITY_CATALOG.filter((app) =>
    app.shownWhen === "always"
      ? true
      : app.shownWhen === "mailbox"
        ? Boolean(mailbox)
        : app.shownWhen.providers.some((provider) => providers.has(provider)),
  ).map((app) => ({
    id: app.id,
    name: app.name,
    actions: app.actions.map((action) => {
      const blocked = action.tools.some(
        (tool) =>
          resolveActionApprovalDetail({ toolName: tool, rules: denies }).decision === "deny",
      );
      return {
        id: action.id,
        label: action.label,
        effect: action.effect,
        defaultLevel: action.defaultLevel,
        ...abilityLevel(action, chosen.get(action.id), disabled),
        ...(blocked ? { blockedByRule: true } : {}),
      };
    }),
  }));
  return { botId: bot.id, canEdit, apps };
}

/**
 * Sets one action's level for a bot, for someone who may edit it, recording who chose it. A
 * built-in action's Off is the bot's disabled built-ins, which older releases and the tool list
 * read; only a loosening from Off turns them back on. A level back at a built-in's default, or a
 * default Allow, removes the choice, so the action behaves as it did before anyone chose. The row
 * lock makes the check against the current level and the write one step. Runs in the caller's
 * transaction when given one; the caller records the change with `recordAbilityChange` after it
 * commits.
 */
export async function setBotAbility(
  db: Db,
  actor: Scope,
  input: { botId: string; actionId: string; level: AbilityLevel },
  /** False for a bot changing itself without a person's approval: only stricter applies. */
  mayLoosen = true,
): Promise<BotAbilityChange> {
  const found = abilityAction(input.actionId);
  if (!found) throw new ClientError("BAD_REQUEST", "Unknown ability.");
  const { action } = found;
  await db.$queryRaw`SELECT id FROM bots WHERE id = ${input.botId} AND "spaceId" = ${actor.spaceId} FOR UPDATE`;
  const bot = await db.bot.findFirst({
    where: { id: input.botId, spaceId: actor.spaceId },
    select: editSelect,
  });
  if (!bot) throw new IsolationError();
  await assertCanChangeBot(db, actor, bot);
  const row = await db.botAbilityRule.findUnique({
    where: { botId_action: { botId: bot.id, action: action.id } },
  });
  const disabled = disabledBuiltinToolSet(bot.disabledBuiltinTools);
  const chosen = AbilityLevelSchema.safeParse(row?.level).data;
  const previousLevel = abilityLevel(action, chosen, disabled).level;
  if (!mayLoosen && loosensAbility(previousLevel, input.level))
    throw new ClientError(
      "FORBIDDEN",
      "Letting you do more needs the owner's approval. Ask with update_bot and abilities only.",
    );
  const builtin = isBuiltinAbility(action);
  if (builtin) {
    const next = new Set(disabled);
    for (const tool of action.tools) {
      if (input.level === "off") next.add(tool);
      else next.delete(tool);
    }
    // Turning a disabled tool back on is always a loosening; a bot alone never does it.
    if (!mayLoosen && next.size < disabled.size)
      throw new ClientError("FORBIDDEN", "Turning tools back on needs the owner's approval.");
    await db.bot.update({ where: { id: bot.id }, data: { disabledBuiltinTools: [...next] } });
  }
  const noChoice =
    (builtin && input.level === "off") ||
    (input.level === action.defaultLevel && (builtin || input.level === "allow"));
  if (noChoice) {
    await db.botAbilityRule.deleteMany({ where: { botId: bot.id, action: action.id } });
  } else {
    await db.botAbilityRule.upsert({
      where: { botId_action: { botId: bot.id, action: action.id } },
      create: {
        botId: bot.id,
        action: action.id,
        level: input.level,
        updatedByUserId: actor.userId,
      },
      update: { level: input.level, updatedByUserId: actor.userId },
    });
  }
  return { botId: bot.id, actionId: action.id, level: input.level, previousLevel };
}
