import { StyleSheet, View } from "react-native";
import { StillClay } from "./still-clay";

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
          <StillClay color={color} identity={id} awake={awake} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", marginTop: 16 },
});
