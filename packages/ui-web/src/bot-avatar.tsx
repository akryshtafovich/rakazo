import type { BotAvatarSet, BotColorDef } from "@rakazo/contracts";
import {
  BOT_COLOR_LIST,
  BOT_COLORS,
  isIllustratedSet,
  parseBotAvatarValue,
} from "@rakazo/contracts";
import type { AvatarEyes, LogoAvatarActivity } from "@rakazo/core";
import {
  avatarEyeRects,
  botEyeTone,
  DEFAULT_BOT_AVATAR_COLOR,
  isRunWorking,
  resolvePersonaColorDef,
  SHIPPED_BOT_AVATAR_SHAPE_KEYS,
  SHIPPED_BOT_AVATAR_SHAPES,
  SHIPPED_BOT_AVATAR_VIEWBOX,
} from "@rakazo/core";
import type { ComponentProps } from "react";
import { lazy, memo, Suspense, useMemo, useState } from "react";
import { useBotAvatarActivity } from "./bot-avatar-activity.js";
import { ClayAvatar } from "./clay/clay-avatar.js";
import { useAvatarMotionVisibility } from "./hooks/use-avatar-motion-visibility.js";
import { cn } from "./lib/utils.js";
import "./styles.css";

const IllustratedAvatar = lazy(() =>
  import("./illustrated-avatar.js").catch(() => ({
    default: ({ color, identity, size }: BotAvatarProps) => (
      <BotAvatar color={color} identity={identity} size={size} activity="idle" />
    ),
  })),
);

export type { BotColorDef };
export { BOT_COLOR_LIST, BOT_COLORS, DEFAULT_BOT_AVATAR_COLOR, resolvePersonaColorDef };

export const BOT_SHAPES = SHIPPED_BOT_AVATAR_SHAPES;
export const SHIPPED_SHAPE_KEYS = SHIPPED_BOT_AVATAR_SHAPE_KEYS;
const _VIEWBOX = SHIPPED_BOT_AVATAR_VIEWBOX;

export const BOT_MASCOT_SHAPES = SHIPPED_SHAPE_KEYS.map(
  (k) => BOT_SHAPES[k] ?? FALLBACK_SHAPE_PATH,
);

const FALLBACK_SHAPE_PATH = BOT_SHAPES.hex ?? "";

export function parseBotAvatar(
  rawColor: string,
  _identity?: string,
): {
  color: string;
  shapeIndex?: number;
  isImage: boolean;
  imageUrl?: string;
} {
  const parsed = parseBotAvatarValue(rawColor);
  if (parsed.kind === "image") {
    return { color: "#F97316", isImage: true, imageUrl: parsed.imageUrl };
  }
  if (parsed.kind === "shape") {
    return { color: parsed.color, shapeIndex: parsed.shapeIndex, isImage: false };
  }
  return { color: parsed.kind === "color" ? parsed.color : rawColor || "#F97316", isImage: false };
}

const AVATAR_HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function defaultBotAvatarValue(rawColor: string): string {
  const parsed = parseBotAvatar(rawColor);
  if (rawColor && !parsed.isImage && AVATAR_HEX.test(parsed.color)) return parsed.color;
  return DEFAULT_BOT_AVATAR_COLOR;
}

export interface BotAvatarProps {
  color: string;
  avatarSet?: BotAvatarSet;
  activity?: LogoAvatarActivity;
  /** Its computer sleeps: the eyes close unless the bot is at work. */
  asleep?: boolean;
  size?: number;
  status?: string;
  identity?: string;
  className?: string;
}

export const BotAvatar = memo(function BotAvatar({
  color = "#F97316",
  avatarSet,
  activity,
  asleep = false,
  size = 36,
  status,
  identity = "",
  className,
}: BotAvatarProps) {
  const isWorking = isRunWorking(status);
  const [failedImage, setFailedImage] = useState<string>();

  const parsed = useMemo(() => parseBotAvatar(color, identity), [color, identity]);
  const { imageUrl } = parsed;
  const avatarColor = parsed.isImage ? DEFAULT_BOT_AVATAR_COLOR : parsed.color;
  const effectiveId = identity || avatarColor || "agent";

  const portrait = isIllustratedSet(avatarSet) && parseBotAvatarValue(color).kind === "color";
  const moving = portrait && size >= 32;
  const { ref, visible, reducedMotion } = useAvatarMotionVisibility<HTMLDivElement>(moving);
  if (portrait || (imageUrl && imageUrl !== failedImage)) {
    return (
      <div
        ref={ref}
        className={cn("rakazo-bot-avatar relative shrink-0 select-none", className)}
        data-working={isWorking}
        style={{ width: size, height: size }}
      >
        {portrait ? (
          <Suspense fallback={null}>
            <IllustratedAvatar
              animate={moving && visible && !reducedMotion}
              avatarSet={avatarSet}
              color={color}
              identity={effectiveId}
              size={size}
            />
          </Suspense>
        ) : (
          <div className="rakazo-bot-avatar-picture relative flex h-full w-full items-center justify-center overflow-hidden rounded-full border border-border bg-secondary">
            <img
              src={imageUrl}
              alt=""
              className="h-full w-full object-cover"
              onError={() => setFailedImage(imageUrl)}
            />
          </div>
        )}
        {isWorking ? (
          <svg
            className="rakazo-bot-avatar-ring rakazo-bot-avatar-ring-working absolute pointer-events-none"
            style={{
              inset: -4,
              width: size + 8,
              height: size + 8,
            }}
            viewBox="0 0 48 48"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="24"
              cy="24"
              r="22"
              className="stroke-status-working"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeDasharray="45 80"
            />
          </svg>
        ) : null}
      </div>
    );
  }

  // The key restarts the motion loops for another bot, so they join the shared clock.
  const clay = {
    color: color || undefined,
    identity: effectiveId,
    size,
    className: cn("rakazo-shape-avatar", className),
  };
  if (asleep && !isWorking) return <ClayAvatar key={effectiveId} {...clay} state="asleep" />;
  if (activity) return <ClayAvatar key={effectiveId} {...clay} state={activity} />;
  return <LiveClayAvatar key={effectiveId} {...clay} status={status} />;
});

/** Only bots without a given activity subscribe to the live one. */
function LiveClayAvatar({
  status,
  ...props
}: ComponentProps<typeof ClayAvatar> & { status?: string }) {
  const activity = useBotAvatarActivity(props.identity, status);
  return <ClayAvatar {...props} state={activity} />;
}

export function BarEyes({ eyes }: { eyes: AvatarEyes }) {
  return avatarEyeRects(eyes).map((rect) => <rect key={rect.x} {...rect} />);
}

/** Eyes are cut-outs in the page color unless the body is nearly white or black. */
export function eyeFill(bodyHex: string): string {
  const tone = botEyeTone(bodyHex);
  if (tone === "dark") return "fill-foreground dark:fill-background";
  if (tone === "light") return "fill-background dark:fill-foreground";
  return "fill-background";
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="flex h-11 w-11 items-center justify-center gap-1.5 rounded-full bg-card">
        <span className="h-4 w-[7px] rounded-full bg-primary" />
        <span className="h-4 w-[7px] rounded-full bg-primary" />
      </div>
      {/* off-scale: wordmark sized to the 44px logo mark */}
      <span className="font-[Aeonik,ui-sans-serif] text-[28px] tracking-tight text-foreground">
        Rakazo
      </span>
    </div>
  );
}
