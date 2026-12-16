import { clay } from "@rakazo/ui-tokens/clay";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { MobileArtifactTarget } from "../../lib/artifacts/artifact-open";
import type { MobileArtifactSummary } from "../../lib/artifacts/artifacts";
import { artifactThreadTarget } from "../../lib/artifacts/artifacts";
import { madeToday } from "../../lib/artifacts/bot-files";
import { dateLocaleForUi } from "../../lib/i18n/i18n";
import { isInlineImageMimeType } from "../../lib/messages/inline-image";
import { useImagePreview } from "../media/use-image-preview";

/** One file a bot made, as a sheet of paper standing in its pocket. */
export function FileSheet({
  file,
  lean,
  onPress,
}: {
  file: MobileArtifactSummary;
  lean: number;
  onPress: () => void;
}) {
  const target = artifactThreadTarget(file);
  const made = new Date(file.createdAt);
  const when = new Intl.DateTimeFormat(
    dateLocaleForUi(),
    madeToday(file) ? { timeStyle: "short" } : { month: "short", day: "numeric" },
  ).format(made);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${file.name}, ${when}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.sheet,
        { transform: [{ rotate: `${lean}deg` }, { translateY: pressed ? -6 : 0 }] },
      ]}
    >
      <View style={styles.head}>
        <Text numberOfLines={2} maxFontSizeMultiplier={1.4} style={styles.name}>
          {file.name}
        </Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={styles.when}>
          {when}
        </Text>
        {file.description ? (
          <Text maxFontSizeMultiplier={1.4} style={styles.description}>
            {file.description}
          </Text>
        ) : null}
      </View>
      {target && isInlineImageMimeType(file.mimeType) ? (
        <SheetPicture target={target} file={file} />
      ) : null}
    </Pressable>
  );
}

function SheetPicture({
  target,
  file,
}: {
  target: MobileArtifactTarget;
  file: MobileArtifactSummary;
}) {
  const { preview } = useImagePreview(target, file.id, file.mimeType);
  return preview.status === "ready" ? (
    <Image source={{ uri: preview.uri }} resizeMode="cover" style={styles.picture} />
  ) : null;
}

const styles = StyleSheet.create({
  sheet: {
    flex: 1,
    maxWidth: 124,
    overflow: "hidden",
    borderRadius: 10,
    backgroundColor: clay.paper,
    boxShadow: "0 8px 22px -6px rgba(0, 0, 0, 0.5)",
  },
  head: { padding: 10, gap: 2 },
  name: { color: clay.paperInk, fontSize: 12.5, lineHeight: 15, fontWeight: "600" },
  when: { color: clay.paperInkMuted, fontSize: 11.5, lineHeight: 15 },
  description: { color: clay.paperInkMuted, fontSize: 11.5, lineHeight: 15, marginTop: 4 },
  picture: { flex: 1, minHeight: 40 },
});
