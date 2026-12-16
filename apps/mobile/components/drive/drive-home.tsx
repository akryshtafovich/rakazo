import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useNow } from "@rakazo/chat-ui/hooks";
import { displayName } from "@rakazo/core";
import { useIsFocused, useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSpaceChanges } from "../../lib/api/roster-signals";
import { errorText } from "../../lib/api/user-error";
import type { MobileArtifactSummary } from "../../lib/artifacts/artifacts";
import { botsByNewestFile, countMadeToday, madeToday } from "../../lib/artifacts/bot-files";
import { useContentBottomInset } from "../../lib/layout/content-bottom-inset";
import { useSideInsets } from "../../lib/layout/side-insets";
import { native } from "../../lib/native/native";
import { rpcQuery } from "../../lib/query/query";
import { useScreenQuery } from "../../lib/query/screen-query";
import { useBackToSettings } from "../../lib/settings/back-to-settings";
import { ClayPocket } from "../clay/clay-pocket";
import { StageHeadline } from "../clay/stage-headline";
import { NativeActionButton } from "../native/native-action-button";
import { EmptyState } from "../ui/empty-state";
import { LoadingIndicator } from "../ui/loading-indicator";
import { FileSheet } from "./file-sheet";

/** Drive's first screen: what was made today in one line, and every bot with its newest files. */
export function DriveHome() {
  useBackToSettings();
  const { t } = useLingui();
  const router = useRouter();
  const focused = useIsFocused();
  const sideInsets = useSideInsets();
  const contentBottomInset = useContentBottomInset();
  // Turns yesterday's pockets quiet when the day changes under an open screen.
  const now = new Date(useNow(focused ? 60_000 : null));
  const bots = useScreenQuery(rpcQuery("bots/list"));
  const made = useScreenQuery(rpcQuery("artifacts/listSpace", { madeByBots: true, limit: 60 }));
  // Names the newest file of a bot whose last one is older than that page.
  const folders = useScreenQuery(rpcQuery("artifacts/folders")).data;
  const { refetch } = made;
  useSpaceChanges("artifacts", () => refetch(), focused);
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    await Promise.all([bots.refetch(), refetch()]);
    setRefreshing(false);
  }

  const openFile = (file: MobileArtifactSummary) =>
    router.push({ pathname: "/artifact", params: { artifactId: file.id } });
  const error = bots.data && made.data ? null : (bots.error ?? made.error);
  const pockets = bots.data && made.data ? botsByNewestFile(bots.data, made.data.items) : undefined;
  const today = countMadeToday(made.data, now);
  const pocket = ({ bot, files }: NonNullable<typeof pockets>[number], size: "lg" | "sm") => {
    const [newest] = files;
    return (
      <ClayPocket
        bot={{ id: bot.id, color: bot.color, avatarSet: bot.avatarSet }}
        name={displayName(bot.name, t`Bot`)}
        size={size}
        fresh={madeToday(newest, now)}
        line={
          newest
            ? (size === "lg" && bot.preview) || newest.name
            : (folders?.find((folder) => folder.botId === bot.id)?.latestName ??
              t`Nothing sent yet`)
        }
        sheets={
          newest
            ? files
                .slice(0, size === "lg" ? 2 : 1)
                .map((file, index) => (
                  <FileSheet
                    key={file.id}
                    file={file}
                    lean={size === "lg" && index === 0 ? -2.5 : 2}
                    onPress={() => openFile(file)}
                  />
                ))
            : undefined
        }
        onOpen={() => router.push({ pathname: "/artifacts", params: { botId: bot.id } })}
      />
    );
  };
  const [first, ...rest] = pockets ?? [];
  const lead = first?.files.length ? first : undefined;

  return (
    <ScrollView
      style={[styles.screen, sideInsets]}
      contentContainerStyle={[styles.content, { paddingBottom: contentBottomInset + 32 }]}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void refresh()}
          tintColor={native.secondaryLabel}
        />
      }
    >
      {pockets ? (
        <>
          <View style={styles.top}>
            {today > 0 ? (
              <StageHeadline>
                {t`${plural(today, {
                  1: "One thing made for you today",
                  2: "Two things made for you today",
                  3: "Three things made for you today",
                  4: "Four things made for you today",
                  5: "Five things made for you today",
                  6: "Six things made for you today",
                  7: "Seven things made for you today",
                  8: "Eight things made for you today",
                  9: "Nine things made for you today",
                  10: "Ten things made for you today",
                  one: "# thing made for you today",
                  other: "# things made for you today",
                })}`}
              </StageHeadline>
            ) : null}
            <NativeActionButton
              label={t`All files`}
              prominence="secondary"
              fill={false}
              style={styles.all}
              onPress={() => router.push({ pathname: "/artifacts", params: { all: "1" } })}
            />
          </View>
          {lead ? <View>{pocket(lead, "lg")}</View> : null}
          <View style={styles.wall}>
            {(lead ? rest : pockets).map((entry) => (
              <View key={entry.bot.id} style={styles.small}>
                {pocket(entry, "sm")}
              </View>
            ))}
          </View>
        </>
      ) : error ? (
        <EmptyState
          message={errorText(error, t`Could not load artifacts.`)}
          action={{ label: t`Try again`, onPress: () => void refresh() }}
        />
      ) : (
        <View style={styles.loading}>
          <LoadingIndicator />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: native.page },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 12, gap: 24 },
  top: { gap: 16 },
  all: { alignSelf: "flex-start" },
  wall: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 26 },
  // Two to a row, the last one alone keeping its width.
  small: { width: "48%", flexGrow: 1, maxWidth: "49%" },
  loading: { alignItems: "center", paddingTop: 40 },
});
