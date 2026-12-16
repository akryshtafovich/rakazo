import { botAvatarPhoto } from "@rakazo/contracts";
import { clay } from "@rakazo/ui-tokens/clay";
import { avatarEyeRects } from "./avatar-shape.js";
import { SHIPPED_BOT_AVATAR_EYES, SHIPPED_BOT_AVATAR_VIEWBOX } from "./bot-avatar-shapes.js";
import { clayBody, clayRamp } from "./clay.js";
import { illustratedAvatar } from "./illustrated-avatar.js";

/** A static notification portrait, with the same identity, saved photo and clay body as chat. */
export function notificationAvatarSource(bot: {
  id: string;
  color: string;
  avatarSet?: string | null;
}): string {
  const photo = botAvatarPhoto(bot.color);
  if (photo) return photo;
  const portrait = illustratedAvatar(bot.avatarSet ?? undefined, bot.color, bot.id);
  if (portrait) return `data:image/svg+xml,${encodeURIComponent(portrait)}`;
  const { light, main, deep } = clayRamp(bot.color, bot.id);
  const eyes = avatarEyeRects(SHIPPED_BOT_AVATAR_EYES)
    .map(
      ({ x, y, width, height, rx }) =>
        `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}"/>`,
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="${SHIPPED_BOT_AVATAR_VIEWBOX}"><defs><radialGradient id="clay" cx="34%" cy="22%" r="95%"><stop offset="0" stop-color="${light}"/><stop offset="0.5" stop-color="${main}"/><stop offset="1" stop-color="${deep}"/></radialGradient></defs><path d="${clayBody(bot.color, bot.id)}" fill="url(#clay)"/><g fill="${clay.eye}">${eyes}</g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
