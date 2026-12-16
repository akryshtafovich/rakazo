import {
  avatarEyeRects,
  clayBody,
  clayEyes,
  clayMaterial,
  clayRamp,
  SHIPPED_BOT_AVATAR_EYES,
  SHIPPED_BOT_AVATAR_VIEWBOX,
} from "@rakazo/core";
import { clay } from "@rakazo/ui-tokens/clay";
import { useId } from "react";
import Svg, { Path, Rect } from "react-native-svg";
import type { BotAvatarProps } from "../bots/bot-avatar";
import { ClaySkin } from "./clay-skin";

/** A bot's clay as it rests, filling its box: asleep with closed eyes, or on watch. */
export function StillClay({
  color,
  identity,
  avatarSet,
  awake = false,
}: {
  color: string;
  identity: string;
  avatarSet?: BotAvatarProps["avatarSet"];
  awake?: boolean;
}) {
  const light = `still-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const material = clayMaterial(avatarSet);
  const eye =
    material === "clay" ? clay.eye : clayEyes(material, clayRamp(color, identity), 64).fill;
  return (
    <Svg width="100%" height="100%" viewBox={SHIPPED_BOT_AVATAR_VIEWBOX}>
      <ClaySkin
        id={light}
        color={color}
        identity={identity}
        avatarSet={avatarSet}
        body={clayBody(color, identity)}
        coat="fine"
      />
      {awake ? (
        avatarEyeRects(SHIPPED_BOT_AVATAR_EYES).map((rect) => (
          <Rect key={rect.x} {...rect} fill={eye} />
        ))
      ) : (
        <Path
          d="M72 108q16 15 32 0M124 108q16 15 32 0"
          stroke={eye}
          strokeWidth={9}
          strokeLinecap="round"
          fill="none"
        />
      )}
    </Svg>
  );
}
