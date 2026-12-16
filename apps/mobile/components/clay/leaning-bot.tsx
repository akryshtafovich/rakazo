import { clayRamp } from "@rakazo/core";
import type { ReactNode } from "react";
import { View } from "react-native";
import { BotAvatar } from "../bots/bot-avatar";
import { ClayHand } from "./clay-hand";
import type { ClayBot } from "./paper-card";

/**
 * A bot looking over the edge under it, its hands on that edge: a request it holds up, the
 * composer of its first chat.
 */
export function LeaningBot({
  bot,
  size,
  peek,
  behind = false,
  face,
}: {
  bot: ClayBot;
  size: number;
  /** How much of the bot shows above the edge, from 0 to 1. */
  peek: number;
  /** The edge is drawn over the bot, so its hands stop at it. */
  behind?: boolean;
  /** Drawn in place of its usual look, such as the bot asleep. */
  face?: ReactNode;
}) {
  const height = Math.round(size * peek);
  const width = size * 0.22;
  const ramp = clayRamp(bot.color, bot.id);
  const top = height - width * (behind ? 0.66 : 0.36);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height }}
    >
      <View style={{ height, overflow: "hidden" }}>
        {face ?? <BotAvatar {...bot} identity={bot.id} size={size} activity="idle" />}
      </View>
      <ClayHand ramp={ramp} width={width} style={{ top, left: size * 0.05 }} />
      <ClayHand ramp={ramp} width={width} style={{ top, left: size * 0.73 }} />
    </View>
  );
}
