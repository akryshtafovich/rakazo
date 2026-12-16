import { isIllustratedSet } from "@rakazo/contracts";
import { SHIPPED_BOT_AVATAR_SHAPE_KEYS } from "../avatars/bot-avatar-shapes.js";
import { clayShapeIndex } from "../avatars/clay.js";
import type { ExistingBotLook, NewBotLook } from "./bot-look.js";
import { botLookState, botLookWithShape, newBotLook, pickLeastUsed } from "./bot-look.js";

const SHAPES = SHIPPED_BOT_AVATAR_SHAPE_KEYS.map((_, index) => index);

/**
 * A new bot's first look with its clay shape already chosen, the one the other bots wear least.
 * The shape is saved with the color, so the bot keeps the body its preview had.
 */
export function newClayBotLook(
  existing: readonly ExistingBotLook[] = [],
  random: () => number = Math.random,
): NewBotLook {
  const look = newBotLook(existing, random);
  const worn = existing.flatMap((bot) => {
    const value = bot.color ?? "";
    if (isIllustratedSet(bot.avatarSet) || botLookState(value).photo) return [];
    return [clayShapeIndex(value, bot.id ?? "")];
  });
  return { ...look, color: botLookWithShape(look.color, pickLeastUsed(SHAPES, worn, random)) };
}
