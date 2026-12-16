import type { ReactNode } from "react";
import { Text } from "react-native";
import { useMobileTokens } from "../../lib/native/native";

/** The one big line a screen opens on. */
export const stageHeadline = {
  fontSize: 40,
  lineHeight: 42,
  fontWeight: "600",
  letterSpacing: -1.8,
  writingDirection: "auto",
} as const;

export function StageHeadline({ children }: { children: ReactNode }) {
  const tokens = useMobileTokens();
  return (
    <Text
      accessibilityRole="header"
      maxFontSizeMultiplier={1.4}
      style={[stageHeadline, { color: tokens.foreground }]}
    >
      {children}
    </Text>
  );
}
