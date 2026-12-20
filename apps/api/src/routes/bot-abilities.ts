import { commitBotUpdate, readBotAbilities, recordAbilityChange, setBotAbility } from "@rakazo/db";
import type { RouterContext } from "./context.js";

/** "What <bot> can do": reading each ability's level and setting one. */
export function botAbilityRoutes({ authed, deps, repos }: RouterContext) {
  return {
    abilities: authed.bots.abilities.handler(({ context, input }) =>
      readBotAbilities(deps.prisma, context.actor, input.botId),
    ),
    setAbility: authed.bots.setAbility.handler(async ({ context, input }) => {
      const change = await deps.prisma.$transaction((tx) =>
        setBotAbility(tx, context.actor, input),
      );
      // Signals the bot's change after the commit, as every settings save does.
      const bot = await repos.getBot(context.actor, input.botId);
      if (bot.thread)
        await commitBotUpdate({
          actor: context.actor,
          prisma: deps.prisma,
          notify: (threadId, seq) => deps.events.notify(threadId, seq),
          spaceId: context.actor.spaceId,
          threadId: bot.thread.id,
          botId: bot.id,
          data: {},
          emitBotUpdated: true,
        });
      await recordAbilityChange(context.actor, change, "settings");
      return change;
    }),
  };
}
