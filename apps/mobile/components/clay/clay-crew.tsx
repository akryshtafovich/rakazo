import {
  avatarEyeRects,
  clayBody,
  clayRamp,
  SHIPPED_BOT_AVATAR_EYES,
  SHIPPED_BOT_AVATAR_VIEWBOX,
} from "@rakazo/core";
import { clay } from "@rakazo/ui-tokens/clay";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, Path, Rect } from "react-native-svg";
import { ClayLight } from "./clay-light";

const CREW = [
  { id: "mint", color: "cyan::shape_0", flex: 28.5 },
  { id: "gold", color: "yellow::shape_4", flex: 22, awake: true },
  { id: "blue", color: "blue::shape_2", flex: 25 },
  { id: "red", color: "orange::shape_3", flex: 19.5 },
  { id: "pink", color: "magenta::shape_6", flex: 22 },
];

/** The bots at the sign-in door: asleep until you come in, with one on watch. */
export function ClayCrew() {
  return (
    <View
      style={styles.row}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {CREW.map(({ id, color, flex, awake }) => (
        <View key={id} style={{ flex, aspectRatio: 1 }}>
          <Svg width="100%" height="100%" viewBox={SHIPPED_BOT_AVATAR_VIEWBOX}>
            <Defs>
              <ClayLight id={`crew-${id}`} ramp={clayRamp(color, id)} />
            </Defs>
            <Path d={clayBody(color, id)} fill={`url(#crew-${id})`} />
            {awake ? (
              avatarEyeRects(SHIPPED_BOT_AVATAR_EYES).map((eye) => (
                <Rect key={eye.x} {...eye} fill={clay.eye} />
              ))
            ) : (
              <Path
                d="M72 108q16 15 32 0M124 108q16 15 32 0"
                stroke={clay.eye}
                strokeWidth={9}
                strokeLinecap="round"
                fill="none"
              />
            )}
          </Svg>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", marginTop: 16 },
});
