import type { ClayRamp } from "@rakazo/ui-tokens/clay";
import { RadialGradient, Stop } from "react-native-svg";

/** The light on a bot's body, from the top left as on the web. */
export function ClayLight({ id, ramp }: { id: string; ramp: ClayRamp }) {
  return (
    <RadialGradient id={id} cx="34%" cy="22%" r="95%">
      <Stop offset="0" stopColor={ramp.light} />
      <Stop offset="0.5" stopColor={ramp.main} />
      <Stop offset="1" stopColor={ramp.deep} />
    </RadialGradient>
  );
}
