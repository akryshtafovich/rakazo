import { CLAY_HAND_BODY, clayMaterial, clayRamp, SHIPPED_BOT_AVATAR_VIEWBOX } from "@rakazo/core";
import { useId } from "react";
import type { ViewStyle } from "react-native";
import { View } from "react-native";
import Svg from "react-native-svg";
import { ClayHand } from "./clay-hand";
import { ClaySkin } from "./clay-skin";
import type { ClayBot } from "./paper-card";

/** A hand over an edge the bot holds, made of what the bot is made of. */
export function BotHand({ bot, width, style }: { bot: ClayBot; width: number; style: ViewStyle }) {
  const id = `hand-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  if (clayMaterial(bot.avatarSet) === "clay")
    return <ClayHand ramp={clayRamp(bot.color, bot.id)} width={width} style={style} />;
  const size = width * 1.5;
  return (
    <View style={[{ position: "absolute", width, height: width * 0.7 }, style]}>
      <Svg
        width={size}
        height={size}
        viewBox={SHIPPED_BOT_AVATAR_VIEWBOX}
        style={{ position: "absolute", left: -width * 0.25, top: -width * 0.4 }}
      >
        <ClaySkin
          id={id}
          color={bot.color}
          identity={bot.id}
          avatarSet={bot.avatarSet}
          body={CLAY_HAND_BODY}
          coat="hand"
        />
      </Svg>
    </View>
  );
}
