import { useIsFocused, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useSpaceChanges } from "../../lib/api/roster-signals";
import { madeToday } from "../../lib/artifacts/bot-files";
import { rpcQuery } from "../../lib/query/query";
import { useScreenQuery } from "../../lib/query/screen-query";
import { ClayPocket } from "../clay/clay-pocket";
import type { ClayBot } from "../clay/paper-card";
import { FileSheet } from "./file-sheet";

/** The bot's place at the top of its profile: itself, holding the newest file it made. */
export function BotProfilePocket({
  bot,
  name,
}: {
  bot: ClayBot & { status: string; preview?: string };
  name: string;
}) {
  const router = useRouter();
  const read = useScreenQuery(
    rpcQuery("artifacts/listSpace", { botId: bot.id, madeByBots: true, limit: 1 }),
  );
  useSpaceChanges("artifacts", () => read.refetch(), useIsFocused());
  const newest = read.data?.items[0];
  return (
    <View style={styles.pocket}>
      <ClayPocket
        bot={{ id: bot.id, color: bot.color, avatarSet: bot.avatarSet, status: bot.status }}
        name={name}
        line={bot.preview}
        size="lg"
        fresh={madeToday(newest)}
        sheets={
          newest ? (
            <FileSheet
              file={newest}
              lean={3}
              onPress={() =>
                router.push({ pathname: "/artifact", params: { artifactId: newest.id } })
              }
            />
          ) : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({ pocket: { alignSelf: "stretch", marginBottom: 8 } });
