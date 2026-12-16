import type { ClayRamp } from "@rakazo/ui-tokens/clay";
import type { ViewStyle } from "react-native";
import { View } from "react-native";

/** A hand over an edge the bot holds. */
export function ClayHand({
  ramp,
  width,
  style,
}: {
  ramp: ClayRamp;
  width: number;
  style: ViewStyle;
}) {
  return (
    <View
      style={[
        {
          position: "absolute",
          width,
          height: width * 0.7,
          borderRadius: width * 0.35,
          backgroundColor: ramp.main,
          boxShadow: `inset 0 ${width * 0.1}px ${width * 0.2}px ${ramp.light}, 0 2px 5px rgba(0, 0, 0, 0.28)`,
        },
        style,
      ]}
    />
  );
}
