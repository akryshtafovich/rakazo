import { Trans, useLingui } from "@lingui/react/macro";
import type { Bot } from "@rakazo/contracts";
import { isIllustratedSet, parseBotAvatarValue } from "@rakazo/contracts";
import { isRunWorking } from "@rakazo/core";
import { BotAvatar, ClayAvatar, ClayHands, useBotAvatarActivity } from "@rakazo/ui-web";
import type { CSSProperties, ReactNode } from "react";
import { botStatusWord } from "../../../components/clay/chat-words";

type ProfileTab = "settings" | "options";
type Look = Pick<Bot, "id" | "color" | "avatarSet" | "status" | "presence">;

/** The character is drawn once at this size and scaled, so it glides between the two tabs. */
const BODY = 330;
/** How much of it waits below the edge it holds. */
const SUNK = 0.05;

function hasPicture(bot: Look) {
  return isIllustratedSet(bot.avatarSet) || parseBotAvatarValue(bot.color).kind === "image";
}

function useStance(bot: Look, asleep: boolean) {
  const activity = useBotAvatarActivity(bot.id, bot.status);
  const resting = asleep && !isRunWorking(bot.status);
  return { resting, state: resting ? ("asleep" as const) : activity };
}

/**
 * The top of a bot's panel: its name and state, the two tabs, and the bot itself looking over the
 * edge of what the tab shows. Large while it rests, smaller beside its settings.
 */
export function BotProfileHeader({
  bot,
  tab,
  onTabChange,
  name,
  nameLength,
  asleep,
  editLook,
}: {
  bot: Look;
  tab: ProfileTab;
  onTabChange: (tab: ProfileTab) => void;
  name: ReactNode;
  nameLength: number;
  /** Its computer is known to rest; work on its way wakes it. */
  asleep: boolean;
  /** Fills the character and opens its look. */
  editLook: ReactNode;
}) {
  const { t } = useLingui();
  const { resting, state } = useStance(bot, asleep);
  const computerAsleep = asleep || bot.presence?.computerAsleep;
  const picture = hasPicture(bot);
  const inSettings = tab === "options";
  const calm = resting || !isRunWorking(bot.status);
  const scale = (inSettings ? 0.35 : calm ? 0.88 : 0.72) * (picture ? 0.72 : 1);
  const height = inSettings ? 160 : picture ? 292 : calm ? 372 : 292;
  const size = BODY * scale;
  // A character leans out of the panel on its own tab; a picture is never cut.
  const inset = inSettings || picture ? 18 : size * -0.14;
  return (
    <div
      data-testid="bot-profile-header"
      className="@container relative -mx-5 flex flex-col overflow-x-clip motion-safe:transition-[min-height] motion-safe:duration-300"
      style={{ minHeight: height }}
    >
      <div
        // Held by the bottom edge, so a name that wraps grows the header without lifting the bot.
        className="absolute end-0 bottom-0 origin-bottom-right [--toward:-1] motion-safe:transition-transform motion-safe:duration-[340ms] rtl:origin-bottom-left rtl:[--toward:1] [&_.clay-avatar-note]:hidden"
        style={{
          width: BODY,
          height: BODY,
          transform: `translate(calc(${inset}px * var(--toward)), ${size * SUNK}px) scale(${scale})`,
        }}
      >
        {picture ? (
          <BotAvatar
            identity={bot.id}
            color={bot.color}
            avatarSet={bot.avatarSet}
            size={BODY}
            status={bot.status}
          />
        ) : (
          <ClayAvatar
            identity={bot.id}
            color={bot.color}
            avatarSet={bot.avatarSet}
            size={BODY}
            state={state}
          />
        )}
        {editLook}
      </div>
      <div
        className={`pointer-events-none relative z-1 ps-5 ${inSettings ? "pt-5 pe-44" : "pt-11 pe-28"} *:pointer-events-auto`}
      >
        <div
          // off-scale: the name fills the room beside the bot, so a long one is set smaller.
          className="-mx-2 px-2 [&>:is(button,span)]:line-clamp-2 [&>:is(button,span)]:leading-[1.15] font-[560] leading-none tracking-[-0.046em] break-words [&_input]:text-[length:inherit]! [&_input]:leading-none!"
          style={
            {
              fontSize: inSettings
                ? `clamp(21px, calc((100cqw - 200px) / ${Math.max(1, nameLength) * 0.54}), 40px)`
                : `clamp(26px, calc((100cqw - 140px) / ${Math.max(1, nameLength) * 0.54}), 54px)`,
            } as CSSProperties
          }
        >
          {name}
        </div>
        <p
          data-testid="bot-profile-state"
          className="mt-1 flex flex-wrap gap-x-3 text-body text-muted-foreground"
        >
          <span>{botStatusWord(bot)}</span>
          {computerAsleep ? (
            <span className="text-faint-foreground">
              <Trans>Its computer is asleep</Trans>
            </span>
          ) : null}
        </p>
      </div>
      <nav aria-label={t`Bot panel`} className="relative z-4 mt-auto flex gap-1 ps-3 pt-3 pb-3">
        {(["settings", "options"] as const).map((value) => (
          <button
            key={value}
            type="button"
            data-testid={value === "options" ? "bot-settings-open" : "bot-profile-open"}
            aria-current={tab === value ? "page" : undefined}
            onClick={() => onTabChange(value)}
            className="h-9 rounded-xl px-3 text-body-lg font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-secondary aria-[current=page]:text-foreground"
          >
            {value === "options" ? <Trans>Settings</Trans> : <Trans>Now</Trans>}
          </button>
        ))}
      </nav>
      {picture ? null : (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-3 [&>.clay-hand]:top-[calc(var(--clay-hand)*-0.42)] [&>.clay-hand]:[inset-inline-end:var(--hand-far)] [&>.clay-hand+.clay-hand]:[inset-inline-end:var(--hand-near)] motion-safe:[&>.clay-hand]:transition-[right,left] motion-safe:[&>.clay-hand]:duration-[340ms]"
          style={
            {
              "--clay-hand": `${Math.max(24, size * 0.2)}px`,
              "--hand-near": `${inset + size * (inSettings ? 0.12 : 0.19)}px`,
              "--hand-far": `${inset + size * 0.68}px`,
            } as CSSProperties
          }
        >
          <ClayHands identity={bot.id} color={bot.color} avatarSet={bot.avatarSet} />
        </div>
      )}
    </div>
  );
}

/** The same bot in the bar of a setting's own page, sitting on the page's edge. */
export function BotOnEdge({ bot, asleep }: { bot: Look; asleep: boolean }) {
  const { state } = useStance(bot, asleep);
  const look = { identity: bot.id, color: bot.color, avatarSet: bot.avatarSet, size: 46 };
  return (
    <span aria-hidden className="-mb-3.5 self-end md:-mb-4.5">
      {hasPicture(bot) ? (
        <BotAvatar {...look} status={bot.status} />
      ) : (
        <ClayAvatar {...look} state={state} />
      )}
    </span>
  );
}
