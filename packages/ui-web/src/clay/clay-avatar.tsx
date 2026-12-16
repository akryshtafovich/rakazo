import type { BotAvatarSet } from "@rakazo/contracts";
import type { LogoAvatarActivity } from "@rakazo/core";
import {
  avatarIdentitySeed,
  avatarPhaseMs,
  CLAY_STAGE_SIZE,
  clayBody,
  clayEyes,
  clayMaterial,
  clayRamp,
  SHIPPED_BOT_AVATAR_VIEWBOX,
} from "@rakazo/core";
import { clay } from "@rakazo/ui-tokens/clay";
import type { CSSProperties } from "react";
import { memo, useId, useLayoutEffect, useMemo } from "react";
import { useAvatarGaze } from "../hooks/use-avatar-gaze.js";
import { useAvatarMotionVisibility } from "../hooks/use-avatar-motion-visibility.js";
import { syncAvatarAnimations } from "../lib/sync-avatar-animations.js";
import { cn } from "../lib/utils.js";
import { ClayMaterialEyes, ClayMaterialSkin } from "./clay-material-skin.js";
import "./clay.css";

/** What a character can show: the bot's live activity, or its computer being asleep. */
export type ClayState = LogoAvatarActivity | "asleep" | "done";

const VIEWBOX_WIDTH = Number(SHIPPED_BOT_AVATAR_VIEWBOX.split(" ")[2]);
const STILL = new Set<ClayState>(["idle", "asleep", "done", "error", "waiting"]);
/** Closed eyes are a line; everything else looks at you. */
const EYE_LINES: Partial<Record<ClayState, string>> = {
  asleep: "M72 108q16 15 32 0M124 108q16 15 32 0",
  done: "M72 114q16-22 32 0M124 114q16-22 32 0",
  error: "M74 106h30M124 106h30",
};

/** A bot's colors as CSS variables, for anything drawn in that bot's clay. */
export function clayVars(color: string | undefined, identity: string): CSSProperties {
  const ramp = clayRamp(color, identity);
  return {
    "--clay-light": ramp.light,
    "--clay-main": ramp.main,
    "--clay-deep": ramp.deep,
  } as CSSProperties;
}

export const ClayAvatar = memo(function ClayAvatar({
  color,
  identity,
  avatarSet,
  size,
  state = "idle",
  className,
}: {
  color?: string;
  identity: string;
  /** What the body is made of; a drawn set counts as clay. */
  avatarSet?: BotAvatarSet;
  size: number;
  state?: ClayState;
  className?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ramp = useMemo(() => clayRamp(color, identity), [color, identity]);
  const body = useMemo(() => clayBody(color, identity), [color, identity]);
  const material = clayMaterial(avatarSet);
  const seed = avatarIdentitySeed(identity);
  const lit = size >= CLAY_STAGE_SIZE;
  const canMove = size >= 24;
  const { ref, visible, reducedMotion } = useAvatarMotionVisibility(canMove);
  useAvatarGaze(
    ref,
    canMove && visible && !reducedMotion && (state === "idle" || state === "waiting"),
    VIEWBOX_WIDTH,
    `${material} ${state}`,
  );
  useLayoutEffect(() => {
    // Copies of one bot move together; different bots keep their own time.
    if (ref.current) syncAvatarAnimations(ref.current, avatarPhaseMs(seed));
  }, [ref, seed, state, visible, reducedMotion]);
  // Small eyes are drawn heavier, so a face still reads in a list.
  const extra = lit ? 0 : 8;
  const line = EYE_LINES[state];
  return (
    <span
      className={cn("clay-avatar", className)}
      data-state={state}
      data-working={!STILL.has(state)}
      data-paused={!visible || !canMove}
      aria-hidden="true"
      style={{ width: size, height: size }}
    >
      <svg ref={ref} viewBox={SHIPPED_BOT_AVATAR_VIEWBOX}>
        <defs>
          <radialGradient id={`clay-${id}`} cx=".34" cy=".22" r=".95">
            <stop offset="0" stopColor={ramp.light} />
            <stop offset=".5" stopColor={ramp.main} />
            <stop offset="1" stopColor={ramp.deep} />
          </radialGradient>
          {lit ? <ClayLight id={`clay-light-${id}`} /> : null}
        </defs>
        <g className="clay-avatar-body">
          {material === "clay" ? (
            <path
              data-avatar-gaze="head"
              className="clay-avatar-turn"
              d={body}
              fill={`url(#clay-${id})`}
              filter={lit ? `url(#clay-light-${id})` : undefined}
            />
          ) : (
            <g data-avatar-gaze="head" className="clay-avatar-turn">
              <ClayMaterialSkin
                material={material}
                body={body}
                ramp={ramp}
                id={id}
                coat={lit ? "fine" : "coarse"}
              />
            </g>
          )}
          <g data-avatar-gaze="eyes" className="clay-avatar-turn clay-avatar-face">
            <g className="clay-avatar-eyes">
              {line ? (
                <path
                  d={line}
                  fill="none"
                  stroke={material === "clay" ? clay.eye : clayEyes(material, ramp, size).fill}
                  strokeWidth={12 + extra}
                  strokeLinecap="round"
                />
              ) : (
                <g
                  // Blinking repaints every frame, so a list of small idle faces holds still.
                  className={lit ? "clay-avatar-lids" : undefined}
                  fill={clay.eye}
                  style={{ animationDelay: `-${seed % 7}s` }}
                >
                  {material === "clay" ? (
                    <>
                      <rect
                        x={81 - extra}
                        y="76"
                        width={18 + extra}
                        height="58"
                        rx={9 + extra / 2}
                      />
                      <rect x="129" y="76" width={18 + extra} height="58" rx={9 + extra / 2} />
                    </>
                  ) : (
                    <ClayMaterialEyes material={material} ramp={ramp} size={size} />
                  )}
                </g>
              )}
            </g>
          </g>
        </g>
      </svg>
      {state === "waiting" && canMove ? (
        <span className="clay-avatar-note">
          <i />
          <i />
          <i />
        </span>
      ) : null}
    </span>
  );
});

/** One lamp, top left, over a soft body with a fine grain. */
function ClayLight({ id }: { id: string }) {
  return (
    <filter id={id} x="-.1" y="-.1" width="1.2" height="1.2" colorInterpolationFilters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation="12" result="b" />
      <feDiffuseLighting
        in="b"
        surfaceScale="15"
        diffuseConstant="1.16"
        lightingColor="white"
        result="d"
      >
        <feDistantLight azimuth="238" elevation="58" />
      </feDiffuseLighting>
      <feComposite in="d" in2="SourceAlpha" operator="in" result="d2" />
      <feBlend mode="multiply" in="SourceGraphic" in2="d2" result="m" />
      <feSpecularLighting
        in="b"
        surfaceScale="18"
        specularConstant=".5"
        specularExponent="22"
        lightingColor="white"
        result="s"
      >
        <feDistantLight azimuth="238" elevation="48" />
      </feSpecularLighting>
      <feComposite in="s" in2="SourceAlpha" operator="in" result="s2" />
      <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="n" />
      <feColorMatrix in="n" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .5 -.2" result="n2" />
      <feComposite in="n2" in2="SourceAlpha" operator="in" result="n3" />
      <feMerge>
        <feMergeNode in="m" />
        <feMergeNode in="s2" />
        <feMergeNode in="n3" />
      </feMerge>
    </filter>
  );
}
