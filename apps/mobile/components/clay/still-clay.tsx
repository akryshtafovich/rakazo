import {
  avatarEyeRects,
  clayBody,
  clayRamp,
  SHIPPED_BOT_AVATAR_EYES,
  SHIPPED_BOT_AVATAR_VIEWBOX,
} from "@rakazo/core";
import { clay } from "@rakazo/ui-tokens/clay";
import { useId } from "react";
import Svg, { Defs, Path, Rect } from "react-native-svg";
import { ClayLight } from "./clay-light";

/** A bot's clay as it rests, filling its box: asleep with closed eyes, or on watch. */
export function StillClay({
  color,
  identity,
  awake = false,
}: {
  color: string;
  identity: string;
  awake?: boolean;
}) {
  const light = `still-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <Svg width="100%" height="100%" viewBox={SHIPPED_BOT_AVATAR_VIEWBOX}>
      <Defs>
        <ClayLight id={light} ramp={clayRamp(color, identity)} />
      </Defs>
      <Path d={clayBody(color, identity)} fill={`url(#${light})`} />
      {awake ? (
        avatarEyeRects(SHIPPED_BOT_AVATAR_EYES).map((eye) => (
          <Rect key={eye.x} {...eye} fill={clay.eye} />
        ))
      ) : (
        <Path
          d="M72 108q16 15 32 0M124 108q16 15 32 0"
          stroke={clay.eye}
          strokeWidth={9}
          strokeLinecap="round"
          fill="none"
        />
      )}
    </Svg>
  );
}
