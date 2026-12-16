import type { Bot, BotAvatarSet } from "@rakazo/contracts";
import { isIllustratedSet } from "@rakazo/contracts";
import type { ClayState } from "@rakazo/ui-web";
import { BotAvatar, ClayHands, clayVars, parseBotAvatar } from "@rakazo/ui-web";
import type { CSSProperties, ReactNode } from "react";

/** What a pocket draws of a bot: its clay character, or the picture it has of its own. */
export function pocketFace(
  bot: Bot | undefined,
  asleep: boolean,
  size: number,
): { state?: ClayState; face?: ReactNode; avatarSet?: BotAvatarSet } {
  const pictured = bot && (parseBotAvatar(bot.color).isImage || isIllustratedSet(bot.avatarSet));
  return pictured
    ? { face: <DriveAvatar bot={bot} asleep={asleep} size={size} /> }
    : { state: asleep ? "asleep" : "idle", avatarSet: bot?.avatarSet };
}

export function DriveAvatar({ bot, asleep, size }: { bot: Bot; asleep: boolean; size: number }) {
  return (
    <BotAvatar
      color={bot.color}
      avatarSet={bot.avatarSet}
      identity={bot.id}
      status={bot.status}
      asleep={asleep}
      size={size}
    />
  );
}

/** The bot over the top edge of an open file, with what it wrote about it. */
export function Holder({
  bot,
  asleep,
  note,
  saidByBot,
}: {
  bot: Bot | undefined;
  asleep: boolean;
  note: string | null;
  saidByBot: boolean;
}) {
  if (!bot && !note) return null;
  const pictured = bot && pocketFace(bot, asleep, 0).face !== undefined;
  return (
    <div
      className="drive-holder"
      data-bot={bot ? "" : undefined}
      style={bot ? (clayVars(bot.color, bot.id) as CSSProperties) : undefined}
    >
      {note ? (
        <p className={saidByBot ? "drive-said" : "drive-note"} title={note}>
          <span className="line-clamp-2">{note}</span>
        </p>
      ) : null}
      {bot ? (
        <>
          <span className="drive-holder-face" data-pictured={pictured || undefined}>
            <DriveAvatar bot={bot} asleep={asleep} size={96} />
          </span>
          {pictured ? null : (
            <ClayHands color={bot.color} identity={bot.id} avatarSet={bot.avatarSet} />
          )}
        </>
      ) : null}
    </div>
  );
}
