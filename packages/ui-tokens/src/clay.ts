/**
 * The clay design language (see `.agents/skills/ui-design/references/clay.md`): what a bot makes
 * is paper, what a bot is, is clay. Both look the same in light and dark.
 */
export const clay = {
  paper: "#FAF6EF",
  paperRaised: "#FFFFFF",
  paperInk: "#211B16",
  paperInkMuted: "#655C52",
  paperLine: "#211B161F",
  /** Text on a surface filled with a bot's color. */
  onBot: "#19120C",
  eye: "#17110C",
} as const;

/** One bot color as light falling on clay: the lit side, the body and the shaded side. */
export type ClayRamp = { readonly light: string; readonly main: string; readonly deep: string };

/** Hand-tuned ramps for the palette colors they suit; every other color is derived. */
export const clayRamps = {
  mint: { light: "#9BEBD3", main: "#45C9AC", deep: "#1F9A8C" },
  gold: { light: "#FFD071", main: "#F7A93B", deep: "#E9761F" },
  blue: { light: "#A5CBFF", main: "#609CF7", deep: "#4F85F0" },
  red: { light: "#FFAE86", main: "#F4713D", deep: "#E55A2A" },
  pink: { light: "#FFBBD3", main: "#EA7BA7", deep: "#D85C8A" },
  plum: { light: "#D8BDFF", main: "#B085F5", deep: "#9D6DEC" },
} as const satisfies Record<string, ClayRamp>;

/** A pocket with nothing new in it, for places CSS does not reach. */
export const clayPocketQuiet = {
  light: { back: "#DDD6CA", frontTop: "#FFFEFB", frontBottom: "#F3EFE8" },
  dark: { back: "#2B2826", frontTop: "#3A3632", frontBottom: "#2C2926" },
} as const;

/** The dark inside of a fresh pocket, under the bot's shaded color. */
export const clayPocketInside = "#17120E";
