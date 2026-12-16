import { mobileRadius } from "@rakazo/ui-tokens";
import type { ComponentProps, ReactNode } from "react";
import type { StyleProp, ViewProps, ViewStyle } from "react-native";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { threadCardWidth } from "../../lib/messages/message-presentation";
import { native, useMobileTokens } from "../../lib/native/native";
import { PaperCard } from "../clay/paper-card";

type ThreadCardSizing = "thread" | "constrained" | "fill";
type ThreadCardSurface = "fill" | "card";

type ThreadCardProps = ViewProps & {
  /** `"thread"` uses `threadCardWidth(windowWidth)`, `"constrained"` caps at 576pt, `"fill"` stretches to container width. */
  sizing?: ThreadCardSizing;
  /** `"fill"` uses `native.fill`; `"card"` uses `tokens.card`. */
  surface?: ThreadCardSurface;
  /** Standard card padding (16 horizontal, 14 vertical). Set false for full-bleed sections like OutgoingDraftCard. */
  padded?: boolean;
  /** Adds a hairline border and clips overflowing children. */
  bordered?: boolean;
  gap?: number;
  style?: StyleProp<ViewStyle>;
  /** Drawn as a sheet of paper: the bot waits for an answer here. */
  paper?: boolean;
  children: ReactNode;
};

const styles = StyleSheet.create({
  card: {
    borderRadius: mobileRadius.card,
  },
  padded: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  constrained: {
    maxWidth: 576,
  },
  fill: {
    width: "100%",
  },
  bordered: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
  },
});

/** Canonical horizontal action row inside a `ThreadCard`. */
export function ThreadCardActions({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return <View style={[styles.actions, style]}>{children}</View>;
}

function ThreadSizedCard({ children, style, ...props }: ComponentProps<typeof PaperCard>) {
  const { width: windowWidth } = useWindowDimensions();
  return (
    <PaperCard {...props} style={[style, { width: threadCardWidth(windowWidth) }]}>
      {children}
    </PaperCard>
  );
}

/** Shared container for interactive and informational cards rendered inside a thread. */
export function ThreadCard({
  sizing = "constrained",
  surface = "fill",
  padded = true,
  bordered = false,
  gap,
  style,
  paper = false,
  children,
  ...props
}: ThreadCardProps) {
  const tokens = useMobileTokens();
  const baseStyle: StyleProp<ViewStyle> = [
    styles.card,
    padded && styles.padded,
    sizing === "constrained" && styles.constrained,
    sizing === "fill" && styles.fill,
    bordered && [styles.bordered, { borderColor: tokens.border }],
    { backgroundColor: surface === "card" ? tokens.card : native.fill },
    gap !== undefined && { gap },
    style,
  ];
  if (sizing === "thread") {
    return (
      <ThreadSizedCard {...props} on={paper} style={baseStyle}>
        {children}
      </ThreadSizedCard>
    );
  }
  return (
    <PaperCard {...props} on={paper} style={baseStyle}>
      {children}
    </PaperCard>
  );
}
