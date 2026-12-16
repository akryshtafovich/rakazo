import { clayRamp } from "@rakazo/core";
import { clay, clayPocketInside, clayPocketQuiet } from "@rakazo/ui-tokens/clay";
import type { ReactNode } from "react";
import { useId } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { useMobileTokens, useResolvedAppearance } from "../../lib/native/native";
import { BotAvatar } from "../bots/bot-avatar";
import { ClayHand } from "./clay-hand";
import type { ClayBot } from "./paper-card";

const SIZES = {
  lg: { inside: 206, front: 132, avatar: 124, left: 6, name: 38, sheets: 112 },
  sm: { inside: 71, front: 83, avatar: 74, left: 2, name: 17, sheets: 74 },
} as const;

const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

/** The inside of a fresh pocket: the bot's shaded color, in the dark. */
function insideColor(deep: string): string {
  const dark = channels(clayPocketInside);
  const mixed = channels(deep).map((value, i) => Math.round(value * 0.56 + (dark[i] ?? 0) * 0.44));
  return `rgb(${mixed.join(", ")})`;
}

const GLOW = { light: 0.28, dark: 0.4 } as const;

/**
 * A bot's place: its character behind the front of a folder, holding the newest things it made.
 * Filled with the bot's color only while something in it is new.
 */
export function ClayPocket({
  bot,
  name,
  line,
  size,
  fresh,
  sheets,
  onOpen,
}: {
  bot: ClayBot & { status?: string };
  name: string;
  line?: string;
  size: keyof typeof SIZES;
  fresh: boolean;
  /** One or two files, as paper standing in the pocket. */
  sheets?: ReactNode;
  onOpen?: () => void;
}) {
  const tokens = useMobileTokens();
  const appearance = useResolvedAppearance();
  const quiet = clayPocketQuiet[appearance];
  const gradient = `pocket-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const ramp = clayRamp(bot.color, bot.id);
  const metrics = SIZES[size];
  const ink = fresh ? clay.onBot : tokens.foreground;
  const back = { backgroundColor: fresh ? insideColor(ramp.deep) : quiet.back };
  const handWidth = metrics.avatar * 0.2;
  const front = (
    <>
      <View style={[StyleSheet.absoluteFill, styles.frontFill]}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id={`${gradient}-flap`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={fresh ? ramp.main : quiet.frontTop} />
              <Stop offset="0.75" stopColor={fresh ? ramp.main : quiet.frontBottom} />
            </LinearGradient>
            <RadialGradient id={`${gradient}-lit`} cx="12%" cy="-10%" r="75%">
              <Stop offset="0" stopColor={ramp.light} />
              <Stop offset="1" stopColor={ramp.light} stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id={`${gradient}-deep`} cx="100%" cy="110%" r="75%">
              <Stop offset="0" stopColor={ramp.deep} />
              <Stop offset="1" stopColor={ramp.deep} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${gradient}-flap)`} />
          {fresh ? (
            <>
              <Rect width="100%" height="100%" fill={`url(#${gradient}-deep)`} />
              <Rect width="100%" height="100%" fill={`url(#${gradient}-lit)`} />
            </>
          ) : null}
        </Svg>
      </View>
      <Text
        accessibilityRole={onOpen ? undefined : "header"}
        numberOfLines={size === "lg" ? 2 : 1}
        maxFontSizeMultiplier={1.6}
        style={[
          styles.name,
          {
            color: ink,
            fontSize: metrics.name,
            lineHeight: metrics.name * 1.1,
            letterSpacing: metrics.name * -0.04,
          },
        ]}
      >
        {name}
      </Text>
      {line ? (
        <Text
          numberOfLines={size === "lg" ? 2 : 1}
          ellipsizeMode={size === "lg" ? "tail" : "middle"}
          maxFontSizeMultiplier={1.6}
          style={[
            size === "lg" ? styles.line : styles.smallLine,
            { color: fresh ? ink : tokens.mutedForeground },
          ]}
        >
          {line}
        </Text>
      ) : null}
    </>
  );
  const frontStyle = [
    styles.front,
    size === "lg" ? styles.largeFront : styles.smallFront,
    { minHeight: metrics.front },
  ];
  return (
    <View style={styles.pocket}>
      {fresh && size === "lg" ? (
        <View pointerEvents="none" style={styles.glow}>
          <Svg width="100%" height="100%">
            <Defs>
              <RadialGradient id={`${gradient}-glow`}>
                <Stop offset="0" stopColor={ramp.main} stopOpacity={GLOW[appearance]} />
                <Stop offset="1" stopColor={ramp.main} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Ellipse cx="50%" cy="50%" rx="50%" ry="50%" fill={`url(#${gradient}-glow)`} />
          </Svg>
        </View>
      ) : null}
      <View style={[styles.tab, back]} />
      <View style={[styles.back, back]} />
      <View style={{ height: metrics.inside }}>
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            position: "absolute",
            left: metrics.left,
            bottom: -metrics.avatar * 0.27,
          }}
        >
          <BotAvatar {...bot} identity={bot.id} size={metrics.avatar} activity="idle" />
        </View>
        {sheets ? <View style={[styles.sheets, { left: metrics.sheets }]}>{sheets}</View> : null}
      </View>
      {onOpen ? (
        <Pressable accessibilityRole="button" onPress={onOpen} style={frontStyle}>
          {front}
        </Pressable>
      ) : (
        <View style={frontStyle}>{front}</View>
      )}
      <View pointerEvents="none" style={[styles.hands, { top: metrics.inside }]}>
        <ClayHand
          ramp={ramp}
          width={handWidth}
          style={{ left: metrics.left + metrics.avatar * 0.18, bottom: -handWidth * 0.45 }}
        />
        <ClayHand
          ramp={ramp}
          width={handWidth}
          style={{ left: metrics.left + metrics.avatar * 0.62, bottom: -handWidth * 0.45 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pocket: { flex: 1 },
  glow: { position: "absolute", top: -90, left: -60, right: -60, bottom: -60 },
  tab: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "38%",
    height: 40,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  back: {
    position: "absolute",
    top: 13,
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: 24,
    borderTopLeftRadius: 0,
  },
  sheets: {
    position: "absolute",
    top: -8,
    bottom: -20,
    right: 10,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
  },
  front: {
    flexGrow: 1,
    justifyContent: "flex-end",
    borderRadius: 24,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    boxShadow: "0 -7px 18px -4px rgba(0, 0, 0, 0.35)",
  },
  largeFront: { gap: 6, paddingHorizontal: 22, paddingTop: 22, paddingBottom: 18 },
  smallFront: { gap: 2, paddingHorizontal: 15, paddingTop: 16, paddingBottom: 12 },
  frontFill: {
    borderRadius: 24,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: "hidden",
  },
  name: { fontWeight: "600", writingDirection: "auto" },
  line: { fontSize: 15, lineHeight: 20, writingDirection: "auto" },
  smallLine: { fontSize: 13, lineHeight: 17, writingDirection: "auto" },
  hands: { position: "absolute", left: 0, right: 0, height: 0 },
});
