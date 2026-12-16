import { useLingui } from "@lingui/react/macro";
import { StyleSheet, View } from "react-native";
import { LeaningBot } from "./leaning-bot";
import type { ClayBot } from "./paper-card";
import { StageHeadline } from "./stage-headline";

/** The end of a chat nobody wrote in yet: what to say, and the bot leaning over the composer. */
export function FirstChat({
  bot: { id, color, avatarSet },
  asks,
}: {
  bot: ClayBot;
  /** The bot opened with its own question, which already stands above. */
  asks: boolean;
}) {
  const { t } = useLingui();
  return (
    <View style={styles.stage}>
      {asks ? null : <StageHeadline>{t`What do you want me on first?`}</StageHeadline>}
      <View style={styles.bot}>
        <LeaningBot bot={{ id, color, avatarSet }} size={144} peek={0.74} behind />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Reaches past the list's own padding, so the bot stands on the composer's edge.
  stage: { gap: 24, marginTop: 24, marginBottom: -28 },
  bot: { alignSelf: "flex-end", marginEnd: 24 },
});
