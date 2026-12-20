import type { AbilityLevel, BotAbilityChange } from "@rakazo/contracts";
import { AbilityActionId, AbilityLevelSchema } from "@rakazo/contracts";
import { ABILITY_CATALOG, abilityAction, ClientError, loosensAbility } from "@rakazo/core";
import type { PrismaClient } from "@rakazo/db";
import {
  botAbilityLevels,
  IsolationError,
  mayEditBot,
  recordAbilityChange,
  setBotAbility,
} from "@rakazo/db";
import * as z from "zod";
import type { FleetCardSummary } from "../approvals/approval-ask.js";
import type { RunContext } from "../runs/assembly/run-context.js";
import { isSubagentToolExecution } from "../runs/lifecycle/run-effects.js";
import type { ToolRequest } from "../runs/tools/run-tool-request.js";
import { refusal } from "../runs/turn/tool-refusal.js";
import { argumentGiven } from "./update-bot-patch.js";

/** Set on a held request for more abilities, which the gate makes a person answer. */
export const ABILITIES_HELD_FOR_PERSON = "abilitiesHeldForPerson";

export const AbilityChangesSchema = z
  .array(z.object({ action: AbilityActionId, level: AbilityLevelSchema }).strict())
  .min(1)
  .max(ABILITY_CATALOG.flatMap((app) => app.actions).length);

type AbilityChange = { action: string; level: AbilityLevel; from: AbilityLevel };

const LEVEL_WORDS: Record<AbilityLevel, string> = { off: "Off", ask: "Ask", allow: "Allow" };

/**
 * The `abilities` an `update_bot` call asks for, against the bot's levels now: the changes that
 * make it stricter, and those that let it do more, which only a person may approve.
 */
async function planAbilityChanges(
  prisma: Pick<PrismaClient, "bot" | "botAbilityRule">,
  botId: string,
  value: unknown,
): Promise<{ error: string } | { stricter: AbilityChange[]; looser: AbilityChange[] }> {
  const parsed = AbilityChangesSchema.safeParse(value);
  if (!parsed.success)
    return { error: "abilities must be a list of { action, level } with level off, ask or allow." };
  const unknown = parsed.data.filter((change) => !abilityAction(change.action));
  if (unknown.length)
    return {
      error: `Unknown abilities: ${unknown.map((change) => change.action).join(", ")}. Read your settings for their ids.`,
    };
  const current = await botAbilityLevels(prisma, botId);
  const changes = [...new Map(parsed.data.map((change) => [change.action, change])).values()]
    .map((change) => ({ ...change, from: current.get(change.action)! }))
    .filter((change) => change.from !== change.level);
  return {
    stricter: changes.filter((change) => !loosensAbility(change.from, change.level)),
    looser: changes.filter((change) => loosensAbility(change.from, change.level)),
  };
}

/**
 * The `abilities` of a bot's own `update_bot` call. Stricter changes stay in `request.args` and
 * apply at once. Any looser change must come alone, from someone who can edit the bot, and then
 * waits on a card a person approves in every approval mode: text the bot read cannot give it more
 * than the owner chose. "done" when nothing else in the call needs checking.
 */
export async function prepareOwnAbilityChanges(
  ctx: RunContext,
  request: ToolRequest,
): Promise<{ error: string } | "done" | undefined> {
  const { run } = ctx;
  const args = request.args;
  const plan = await planAbilityChanges(ctx.deps.prisma, run.botId, args.abilities);
  if ("error" in plan) return refusal("abilities_invalid", plan.error);
  const { abilities: _abilities, ...rest } = args;
  const levels = (changes: AbilityChange[]) =>
    changes.map(({ action, level }) => ({ action, level }));
  if (!plan.looser.length) {
    request.args = plan.stricter.length ? { ...rest, abilities: levels(plan.stricter) } : rest;
    return Object.values(request.args).some(argumentGiven) ? undefined : "done";
  }
  if (isSubagentToolExecution(request.executionId))
    return refusal("helper_abilities", "Helpers cannot change abilities.");
  if (plan.stricter.length || Object.values(rest).some(argumentGiven))
    return refusal(
      "abilities_need_own_call",
      "Ask for more abilities in their own update_bot call, with only the abilities that let you do more.",
    );
  const bot = await ctx.deps.prisma.bot.findUniqueOrThrow({
    where: { id: run.botId },
    select: { id: true, userId: true, conversationMode: true, access: true, spaceRole: true },
  });
  if (!(await mayEditBot(ctx.deps.prisma, run, bot)))
    return refusal(
      "abilities_owner_only",
      "Only someone who can edit this bot can give it more abilities, in Settings.",
    );
  // Marks the stored request as one only a person's answer releases; the model cannot send it,
  // since a first call with any field outside update_bot's own is refused.
  request.args = { abilities: levels(plan.looser), [ABILITIES_HELD_FOR_PERSON]: true };
  request.fleetSummary = abilityRequestSummary(ctx.bot.name, plan.looser);
  request.heldForApproval = true;
  request.ignoresAllowRules = true;
  request.personAnswers = true;
  return "done";
}

/** The card a bot's request for more abilities waits on. */
function abilityRequestSummary(botName: string, changes: AbilityChange[]): FleetCardSummary {
  return {
    title: `Let ${botName} do more?`,
    lines: changes.map((change) => {
      const found = abilityAction(change.action)!;
      return `${found.app.name}, ${found.action.label}: from ${LEVEL_WORDS[change.from]} to ${LEVEL_WORDS[change.level]}`;
    }),
    // Approving it once is the owner's click; it never becomes a standing rule.
    onceOnly: true,
  };
}

/**
 * Applies a bot's own ability changes as the run's user, who must be able to edit the bot. A
 * change that lets the bot do more applies only from the card a person approved (`approved`);
 * each is checked against the level at the time of writing, so one that became looser meanwhile
 * is refused too.
 */
export async function applyOwnAbilityChanges(
  prisma: PrismaClient,
  scope: { userId: string; spaceId: string },
  botId: string,
  changes: ReadonlyArray<{ action: string; level: AbilityLevel }>,
  approved: boolean,
): Promise<{ error: string } | { abilities: Record<string, AbilityLevel> }> {
  try {
    const made = await prisma.$transaction(async (tx) => {
      const done: BotAbilityChange[] = [];
      for (const change of changes)
        done.push(
          await setBotAbility(
            tx,
            scope,
            { botId, actionId: change.action, level: change.level },
            approved,
          ),
        );
      return done;
    });
    for (const change of made) await recordAbilityChange(scope, change, "bot");
    return { abilities: Object.fromEntries(made.map((change) => [change.actionId, change.level])) };
  } catch (error) {
    if (error instanceof ClientError || error instanceof IsolationError)
      return { error: error.message };
    throw error;
  }
}

/** Every ability with its level now, for the bot's own settings read. */
export async function ownAbilitiesReadout(
  prisma: Pick<PrismaClient, "bot" | "botAbilityRule">,
  botId: string,
) {
  const levels = await botAbilityLevels(prisma, botId);
  return ABILITY_CATALOG.flatMap((app) =>
    app.actions.map((action) => ({
      action: action.id,
      name: `${app.name}: ${action.label}`,
      level: levels.get(action.id)!,
    })),
  );
}
