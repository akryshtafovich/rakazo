import { useLingui } from "@lingui/react/macro";
import type { ComputerStatus } from "@rakazo/contracts";
import { botAvatarPhoto, isIllustratedSet } from "@rakazo/contracts";
import { isRunWorking } from "@rakazo/core";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { native, useMobileTokens, useThemedStyles } from "../../lib/native/native";
import { LeaningBot } from "../clay/leaning-bot";
import type { ClayBot } from "../clay/paper-card";
import { StageHeadline } from "../clay/stage-headline";
import { StillClay } from "../clay/still-clay";
import { NativeSymbol } from "../native/native-symbol";

const SIZE = 126;
const PEEK = 0.78;

/** The top of a bot's profile: its name, then the bot itself looking over its own screen. */
export function BotAtComputer({
  bot,
  name,
  computer,
  onOpen,
}: {
  /** Missing until it is read; its place is kept. */
  bot?: ClayBot & { status?: string; description?: string | null };
  name: string;
  computer?: ComputerStatus["state"];
  onOpen: () => void;
}) {
  const { t } = useLingui();
  const tokens = useMobileTokens();
  const styles = useThemedStyles(createStyles);
  const asleep = computer === "suspended";
  // A bot with its own picture keeps it; the words say that it rests.
  const picture = bot && (isIllustratedSet(bot.avatarSet) || botAvatarPhoto(bot.color));
  return (
    <View>
      <View style={styles.words}>
        <StageHeadline>{name}</StageHeadline>
        {bot?.description ? (
          <Text numberOfLines={3} style={styles.line}>
            {bot.description}
          </Text>
        ) : null}
        {asleep || computer === "running" ? (
          <Text style={styles.line}>{asleep ? t`Asleep` : t`Running`}</Text>
        ) : null}
      </View>
      <View style={styles.holder} pointerEvents="none">
        {bot ? (
          <LeaningBot
            bot={{ id: bot.id, color: bot.color, avatarSet: bot.avatarSet }}
            size={SIZE}
            peek={PEEK}
            face={
              asleep && !picture && !isRunWorking(bot.status) ? (
                <View style={{ width: SIZE, height: SIZE }}>
                  <StillClay color={bot.color} identity={bot.id} avatarSet={bot.avatarSet} />
                </View>
              ) : undefined
            }
          />
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onOpen}
        style={({ pressed }) => [styles.screen, pressed && styles.pressed]}
      >
        <NativeSymbol
          ios="desktopcomputer"
          android="desktop-outline"
          color={tokens.mutedForeground}
        />
        <Text style={styles.open}>{t`Open computer`}</Text>
      </Pressable>
    </View>
  );
}

function createStyles() {
  return StyleSheet.create({
    words: { gap: 8 },
    line: {
      color: native.secondaryLabel,
      fontSize: 16,
      lineHeight: 22,
      writingDirection: "auto",
    },
    // Over the screen, so the hands lie on its edge.
    holder: {
      alignSelf: "flex-end",
      marginRight: 26,
      marginTop: 20,
      height: Math.round(SIZE * PEEK),
      zIndex: 1,
    },
    screen: {
      aspectRatio: 1.8,
      alignItems: "center",
      justifyContent: "center",
      gap: 10,
      borderRadius: 18,
      backgroundColor: native.groupedCell,
    },
    pressed: { backgroundColor: native.fillPressed },
    open: { color: native.label, fontSize: 16, fontWeight: "600" },
  });
}
