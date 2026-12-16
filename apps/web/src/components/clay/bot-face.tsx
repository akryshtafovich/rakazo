import type { BotAvatarSet } from "@rakazo/contracts";
import { drawsActivity } from "@rakazo/core";
import { BotAvatar } from "@rakazo/ui-web";

export type BotLook = { id: string; color: string; avatarSet?: BotAvatarSet };

/** A big bot over an edge it holds. One with its own picture keeps it, and has no hands. */
export function BotFace({ bot, size }: { bot: BotLook; size: number }) {
  return (
    <>
      <BotAvatar
        className="clay-avatar"
        avatarSet={bot.avatarSet}
        color={bot.color}
        identity={bot.id}
        size={size}
        activity="idle"
      />
      {drawsActivity(bot) ? (
        <>
          <i className="clay-hand" aria-hidden="true" />
          <i className="clay-hand" aria-hidden="true" />
        </>
      ) : null}
    </>
  );
}
