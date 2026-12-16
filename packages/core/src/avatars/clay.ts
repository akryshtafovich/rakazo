import type { BotAvatarSet } from "@rakazo/contracts";
import { isIllustratedSet, parseBotAvatarValue } from "@rakazo/contracts";
import type { ClayRamp } from "@rakazo/ui-tokens/clay";
import { clay, clayRamps } from "@rakazo/ui-tokens/clay";
import { avatarIdentitySeed } from "./avatar-shape.js";
import {
  contrastRatio,
  hexToOklch,
  oklchToHex,
  resolvePersonaColorDef,
} from "./bot-avatar-colors.js";
import { SHIPPED_BOT_AVATAR_SHAPE_KEYS, shippedBotAvatarShapePath } from "./bot-avatar-shapes.js";

/** Below this a character is drawn flat: the clay light and the hands would only blur it. */
export const CLAY_STAGE_SIZE = 64;

const RAMP_BY_PALETTE: Partial<Record<string, ClayRamp>> = {
  violet: clayRamps.plum,
  cyan: clayRamps.mint,
  orange: clayRamps.red,
  blue: clayRamps.blue,
  yellow: clayRamps.gold,
  magenta: clayRamps.pink,
};

/** Text on a bot's color sits on the body and the shaded side, so both must carry it. */
const TEXT_CONTRAST = 4.5;

function lifted(lightness: number, chroma: number, hue: number): string {
  for (let l = lightness; l < 1; l += 0.01) {
    const hex = oklchToHex(l, chroma, hue);
    if (contrastRatio(hex, clay.onBot) >= TEXT_CONTRAST) return hex;
  }
  return oklchToHex(1, 0, hue);
}

function derivedRamp(hex: string): ClayRamp {
  const [lightness, chroma, hue] = hexToOklch(hex);
  // Pure white would lose its light and its edge on the light theme, so clay stops short of it.
  const body = Math.min(0.9, Math.max(0.68, lightness));
  const tone = Math.min(chroma, 0.17);
  return {
    light: oklchToHex(Math.min(0.98, body + 0.12), tone * 0.6, hue),
    main: lifted(body, tone, hue),
    deep: lifted(body - 0.1, tone, hue),
  };
}

/** The lit, body and shaded colors of a bot, from the color it is saved with. */
export function clayRamp(avatarValue: string | undefined, identity: string): ClayRamp {
  const parsed = avatarValue ? parseBotAvatarValue(avatarValue) : undefined;
  const color = parsed?.kind === "shape" || parsed?.kind === "color" ? parsed.color : undefined;
  const def = resolvePersonaColorDef(identity, color);
  return RAMP_BY_PALETTE[def.id] ?? derivedRamp(def.hex);
}

/** Which of the shipped shapes a bot wears: the one it was given, or a lasting one picked by its id. */
export function clayShapeIndex(avatarValue: string | undefined, identity: string): number {
  const parsed = avatarValue ? parseBotAvatarValue(avatarValue) : undefined;
  return parsed?.kind === "shape"
    ? parsed.shapeIndex
    : avatarIdentitySeed(identity) % SHIPPED_BOT_AVATAR_SHAPE_KEYS.length;
}

export function clayBody(avatarValue: string | undefined, identity: string): string {
  return shippedBotAvatarShapePath(clayShapeIndex(avatarValue, identity));
}

/**
 * The set as people see it. "organic" and "rakazo" are both drawn in clay, so both count as
 * "organic" in pickers; either stays a valid stored value.
 */
export function shownAvatarSet(set: BotAvatarSet | null | undefined): BotAvatarSet {
  return set && isIllustratedSet(set) ? set : "organic";
}
