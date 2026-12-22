import type { Bot } from "@rakazo/contracts";
import { isIllustratedSet, parseBotAvatarValue } from "@rakazo/contracts";
import { isRunWorking } from "@rakazo/core";
import { BotAvatar, ClayAvatar, ClayHands, useBotAvatarActivity } from "@rakazo/ui-web";
import type { CSSProperties, ReactNode } from "react";
import { botStatusWord } from "../../../components/clay/chat-words";

/** The character's width, and how far it stands from the panel's edge. */
const SIZE = 152;
const INSET = 18;

/**
 * The top of a bot's panel: its name and state, and the bot itself holding the edge of the list
 * of what it has.
 */
export function BotProfileHeader({
  bot,
  name,
  nameLength,
  asleep,
  editLook,
}: {
  bot: Pick<Bot, "id" | "color" | "avatarSet" | "status" | "presence">;
  name: ReactNode;
  nameLength: number;
  /** Its computer is known to rest; work on its way wakes it. */
  asleep: boolean;
  /** Fills the character and opens its look. */
  editLook: ReactNode;
}) {
  const activity = useBotAvatarActivity(bot.id, bot.status);
  const resting = asleep && !isRunWorking(bot.status);
  const picture =
    isIllustratedSet(bot.avatarSet) || parseBotAvatarValue(bot.color).kind === "image";
  const size = picture ? 112 : SIZE;
  const look = { identity: bot.id, color: bot.color, avatarSet: bot.avatarSet, size };
  return (
    <div
      data-testid="bot-profile-header"
      className="@container relative -mx-5 flex min-h-46 flex-col overflow-x-clip"
    >
      <div
        // Held by the bottom edge, so a name that wraps grows the header without lifting the bot.
        className="absolute [&_.clay-avatar-note]:hidden"
        style={{
          width: size,
          height: size,
          insetInlineEnd: INSET,
          // Deep enough that a shape rounded underneath, like a cloud, still stands behind the edge.
          bottom: picture ? 16 : SIZE * -0.13,
        }}
      >
        {picture ? (
          <BotAvatar {...look} status={bot.status} />
        ) : (
          <ClayAvatar {...look} state={resting ? "asleep" : activity} />
        )}
        {editLook}
      </div>
      <div className="relative z-1 max-w-full self-start pt-5 pb-5 ps-5 pe-44">
        <div
          // off-scale: the name fills the room beside the bot, so a long one is set smaller.
          className="-ms-2 hyphens-auto [&>:is(button,span)]:leading-[1.15] font-[560] leading-none tracking-[-0.03em] wrap-anywhere [&_input]:text-[length:inherit]! [&_input]:px-2! [&_input]:leading-none!"
          style={{
            fontSize: `clamp(19px, calc((100cqw - 200px) / ${Math.max(1, nameLength) * 0.54}), 32px)`,
          }}
        >
          {name}
        </div>
        <p data-testid="bot-profile-state" className="mt-1 text-body text-muted-foreground">
          {botStatusWord(bot)}
        </p>
      </div>
      {picture ? null : (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-3 [&>.clay-hand]:top-[calc(var(--clay-hand)*-0.42)] [&>.clay-hand]:[inset-inline-end:var(--hand-far)] [&>.clay-hand+.clay-hand]:[inset-inline-end:var(--hand-near)]"
          style={
            {
              "--clay-hand": `${SIZE * 0.2}px`,
              "--hand-near": `${INSET + SIZE * 0.14}px`,
              "--hand-far": `${INSET + SIZE * 0.68}px`,
            } as CSSProperties
          }
        >
          <ClayHands identity={bot.id} color={bot.color} avatarSet={bot.avatarSet} />
        </div>
      )}
    </div>
  );
}
