import type { ColorTokens, ResolvedAppearance } from "@rakazo/ui-tokens";
import { lightTokens } from "@rakazo/ui-tokens";
import { clay } from "@rakazo/ui-tokens/clay";
import { createContext, useContext } from "react";

/** Whether what is drawn here lies on a sheet of paper, which is light in both themes. */
export const PaperSurface = createContext(false);

/** The palette for anything drawn on paper. */
export const paperTokens: ColorTokens = {
  ...lightTokens,
  background: clay.paperRaised,
  foreground: clay.paperInk,
  card: clay.paper,
  cardForeground: clay.paperInk,
  primary: clay.paperInk,
  primaryForeground: clay.paper,
  muted: "#211B160F",
  mutedForeground: clay.paperInkMuted,
  faintForeground: clay.paperInkMuted,
  accent: "#211B1614",
  border: clay.paperLine,
};

/** The theme native controls draw in: light on paper, the app's own elsewhere. */
export function useSurfaceAppearance(appearance: ResolvedAppearance): ResolvedAppearance {
  return useContext(PaperSurface) ? "light" : appearance;
}
