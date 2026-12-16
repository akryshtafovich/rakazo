import { clayRamp } from "@rakazo/core";
import { StyleSheet, View } from "react-native";
import { BotAvatar } from "../bots/bot-avatar";
import type { ClayBot } from "./paper-card";

/**
 * A bot looking over the edge under it, its hands on that edge: a request it holds up, the
 * composer of its first chat.
 */
export function LeaningBot({
  bot,
  size,
  peek,
}: {
  bot: ClayBot;
  size: number;
  /** How much of the bot shows above the edge, from 0 to 1. */
  peek: number;
}) {
  const height = Math.round(size * peek);
  const width = size * 0.22;
  const hand = {
    top: height - width * 0.36,
    width,
    height: width * 0.72,
    borderRadius: width / 2,
    backgroundColor: clayRamp(bot.color, bot.id).main,
  };
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height }}
    >
      <View style={{ height, overflow: "hidden" }}>
        <BotAvatar {...bot} identity={bot.id} size={size} activity="idle" />
      </View>
      <View style={[styles.hand, hand, { left: size * 0.05 }]} />
      <View style={[styles.hand, hand, { left: size * 0.73 }]} />
    </View>
  );
}

const styles = StyleSheet.create({ hand: { position: "absolute" } });
