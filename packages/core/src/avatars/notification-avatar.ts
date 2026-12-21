import { botAvatarPhoto } from "@rakazo/contracts";
import { clay } from "@rakazo/ui-tokens/clay";
import { SHIPPED_BOT_AVATAR_VIEWBOX } from "./bot-avatar-shapes.js";
import { clayBody, clayRamp } from "./clay.js";
import { illustratedAvatar } from "./illustrated-avatar.js";

/**
 * A static notification portrait, with the same identity, saved photo and silhouette as chat. The
 * body is flat: a lit one would not fit the size a push allows at full resolution. Its eyes are
 * painted, not cut out, so the page behind it does not change it.
 */
export function notificationAvatarSource(
  bot: { id: string; color: string; avatarSet?: string | null },
  _page: "light" | "dark" = "light",
): string {
  const photo = botAvatarPhoto(bot.color);
  if (photo) return photo;
  const portrait = illustratedAvatar(bot.avatarSet ?? undefined, bot.color, bot.id);
  if (portrait) return `data:image/svg+xml,${encodeURIComponent(portrait)}`;
  const eyes = [81, 129]
    .map((x) => `<rect x="${x}" y="76" width="18" height="58" rx="9"/>`)
    .join("");
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="${SHIPPED_BOT_AVATAR_VIEWBOX}"><path d="${clayBody(bot.color, bot.id)}" fill="${clayRamp(bot.color, bot.id).main}"/><g fill="${clay.eye}">${eyes}</g></svg>`)}`;
}
