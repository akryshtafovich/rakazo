import { clayFur, clayMaterial, clayRamp, clayShade, GUMMY_SHINE, gummyStops } from "@rakazo/core";
import type { ComponentProps } from "react";
import { Circle, ClipPath, Defs, G, Path, RadialGradient, Stop } from "react-native-svg";
import type { BotAvatarProps } from "../bots/bot-avatar";
import { ClayLight } from "./clay-light";

/** A bot's body in what its set is made of, as parts of the caller's drawing. */
export function ClaySkin({
  id,
  color,
  identity,
  avatarSet,
  body,
  coat,
}: {
  /** Unique in the drawing. */
  id: string;
  color: string;
  identity: string;
  avatarSet?: BotAvatarProps["avatarSet"];
  body: string;
  coat: ComponentProps<typeof Fur>["coat"];
}) {
  const ramp = clayRamp(color, identity);
  const material = clayMaterial(avatarSet);
  if (material === "fuzz") return <Fur body={body} ramp={ramp} coat={coat} />;
  if (material === "clay")
    return (
      <>
        <Defs>
          <ClayLight id={id} ramp={ramp} />
        </Defs>
        <Path d={body} fill={`url(#${id})`} />
      </>
    );
  return (
    <>
      <Defs>
        <RadialGradient id={id} cx="70%" cy="88%" r="95%">
          {gummyStops(ramp).map((stop) => (
            <Stop
              key={stop.offset}
              offset={stop.offset}
              stopColor={stop.color}
              stopOpacity={stop.opacity}
            />
          ))}
        </RadialGradient>
        <ClipPath id={`${id}-clip`}>
          <Path d={body} />
        </ClipPath>
      </Defs>
      <Path d={body} fill={`url(#${id})`} />
      <G clipPath={`url(#${id}-clip)`} fill="none">
        <Path d={body} stroke={clayShade(ramp)} strokeOpacity={0.14} strokeWidth={22} />
        <Path d={body} stroke={GUMMY_SHINE.color} strokeOpacity={0.4} strokeWidth={5} />
        {coat === "fine"
          ? GUMMY_SHINE.bubbles.map((bubble) => (
              <Circle key={bubble.cx} {...bubble} fill={GUMMY_SHINE.color} fillOpacity={0.3} />
            ))
          : null}
        <Path
          d={coat === "hand" ? GUMMY_SHINE.handArc : GUMMY_SHINE.arc}
          stroke={GUMMY_SHINE.color}
          strokeOpacity={0.8}
          strokeWidth={12}
          strokeLinecap="round"
        />
        {coat === "fine" ? (
          <Circle {...GUMMY_SHINE.dot} fill={GUMMY_SHINE.color} fillOpacity={0.8} />
        ) : null}
      </G>
    </>
  );
}

function Fur({
  body,
  ramp,
  coat,
}: {
  body: string;
  ramp: ReturnType<typeof clayRamp>;
  coat: "fine" | "coarse" | "hand";
}) {
  const fur = clayFur(body, ramp, coat);
  return (
    <G fill="none" strokeLinecap="round" strokeWidth={fur.width}>
      <G transform="translate(114 114) scale(0.84) translate(-114 -114)">
        <Path d={body} fill={ramp.deep} />
      </G>
      {fur.strokes.map(({ d, color }, index) => (
        <Path key={index} d={d} stroke={color} />
      ))}
    </G>
  );
}
