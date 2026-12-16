import { Trans } from "@lingui/react/macro";
import type { Bot } from "@rakazo/contracts";
import { isIllustratedSet, parseBotAvatarValue } from "@rakazo/contracts";
import { isRunWorking } from "@rakazo/core";
import { BotAvatar, ClayAvatar, ClayHeld, useBotAvatarActivity } from "@rakazo/ui-web";
import type { ReactNode } from "react";

const SIZE = 126;
const PEEK = 0.78;
const RIGHT = 26;

/** The top of a bot's profile: its name, then the bot itself looking over its own screen. */
export function BotProfileHeader({
  bot,
  name,
  asleep,
  editLook,
  computer,
}: {
  bot: Pick<Bot, "id" | "color" | "avatarSet" | "description" | "status">;
  name: ReactNode;
  /** Its computer is known to rest; work on its way wakes it. */
  asleep: boolean;
  /** Fills the character and opens its look. */
  editLook: ReactNode;
  computer?: ReactNode;
}) {
  const activity = useBotAvatarActivity(bot.id, bot.status);
  const resting = asleep && !isRunWorking(bot.status);
  const look = {
    identity: bot.id,
    color: bot.color,
    avatarSet: bot.avatarSet,
    size: SIZE,
  };
  const state = resting ? "asleep" : activity;
  const picture =
    isIllustratedSet(bot.avatarSet) || parseBotAvatarValue(bot.color).kind === "image" ? (
      <BotAvatar {...look} status={bot.status} />
    ) : undefined;
  return (
    <div className="@container">
      {/* off-scale: the name keeps its size while it is edited. */}
      <div className="text-stage break-words [&_input]:text-[length:inherit]! [&_input]:leading-none!">
        {name}
      </div>
      {bot.description ? (
        <p className="mt-3 line-clamp-3 text-body break-words text-muted-foreground">
          {bot.description}
        </p>
      ) : null}
      {resting ? (
        <p className="mt-3 text-body text-muted-foreground">
          <Trans>Asleep</Trans>
        </p>
      ) : null}
      <div className="relative isolate mt-6">
        {computer ? (
          <ClayHeld
            {...look}
            left={`calc(100% - ${SIZE + RIGHT}px)`}
            peek={PEEK}
            state={state}
            face={picture}
          >
            {computer}
          </ClayHeld>
        ) : (
          (picture ?? <ClayAvatar {...look} state={state} />)
        )}
        <div
          className="absolute top-0 z-5"
          style={{
            width: SIZE,
            height: computer ? SIZE * PEEK : SIZE,
            ...(computer ? { right: RIGHT } : { left: 0 }),
          }}
        >
          {editLook}
        </div>
      </div>
    </div>
  );
}
