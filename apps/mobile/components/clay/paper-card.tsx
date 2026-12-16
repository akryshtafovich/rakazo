import { clay } from "@rakazo/ui-tokens/clay";
import type { ReactNode } from "react";
import { createContext, useContext } from "react";
import type { ViewProps } from "react-native";
import { StyleSheet, View } from "react-native";
import { PaperSurface } from "../../lib/appearance/paper";
import type { BotAvatarProps } from "../bots/bot-avatar";
import { LeaningBot } from "./leaning-bot";

export type ClayBot = { id: string; color: string; avatarSet?: BotAvatarProps["avatarSet"] };

/** What a message shows on the chat's stage. */
export const MessageStage = createContext<{
  /** The bot that holds this message's open request. */
  holder?: ClayBot;
  /** Its file is a sheet of paper. */
  sheet?: boolean;
  /** Its opening question fills the empty chat. */
  first?: boolean;
}>({});

const HELD_SIZE = 78;
/** How much of the bot shows above the sheet it holds. */
const HELD_PEEK = 0.64;

/**
 * A card that turns into a sheet of paper while the bot waits for its answer, held from behind
 * by the bot when it is the one to look at. One tree for every state, so a half-written answer
 * survives a newer request.
 */
export function PaperCard({
  on,
  style,
  children,
  ...props
}: ViewProps & { on: boolean; children: ReactNode }) {
  const { holder } = useContext(MessageStage);
  const bot = on ? holder : undefined;
  return (
    <View {...props} style={[style, on && paperStyles.sheet, bot && paperStyles.held]}>
      {bot ? (
        <View style={paperStyles.holder}>
          <LeaningBot bot={bot} size={HELD_SIZE} peek={HELD_PEEK} />
        </View>
      ) : null}
      <PaperSurface.Provider value={on}>{children}</PaperSurface.Provider>
    </View>
  );
}

export const paperStyles = StyleSheet.create({
  sheet: {
    backgroundColor: clay.paper,
    borderRadius: 18,
    boxShadow: "0 1px 2px rgba(30, 20, 10, 0.14), 0 10px 24px rgba(30, 20, 10, 0.16)",
  },
  held: { marginTop: Math.round(HELD_SIZE * HELD_PEEK) },
  holder: { position: "absolute", top: -Math.round(HELD_SIZE * HELD_PEEK), left: 22 },
});
