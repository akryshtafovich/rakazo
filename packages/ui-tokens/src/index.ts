export const APPEARANCE_PREFERENCES = ["system", "light", "dark"] as const;

export type AppearancePreference = (typeof APPEARANCE_PREFERENCES)[number];

export type ResolvedAppearance = "light" | "dark";

export const UI_APPEARANCE_STORAGE_KEY = "rakazo.uiAppearance";

/**
 * Semantic palette shared by web, Electron, and Expo. Names follow the shadcn
 * convention so the same slot means the same thing on every surface: a `border`
 * is always a border and never a fill.
 */
export type ColorTokens = {
  background: string;
  /** Modals: a step lighter than the page so they read as raised above it. */
  dialog: string;
  foreground: string;
  card: string;
  cardForeground: string;
  popover: string;
  popoverForeground: string;
  /** Fill and hairline where native Liquid Glass is unavailable (Android, iOS before 26). */
  glassFill: string;
  glassStroke: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  chatUser: string;
  /** White in both themes: the user bubble is a solid fill (light grey in dark, near-black in light). */
  chatUserForeground: string;
  muted: string;
  mutedForeground: string;
  /** Tertiary text: placeholders, list markers, quote bars, timestamps. */
  faintForeground: string;
  accent: string;
  accentForeground: string;
  /** Destructive text and outlines. */
  destructive: string;
  /** Solid destructive fill (Hang up, a filled Delete); its text is `destructiveForeground`. */
  destructiveFill: string;
  destructiveForeground: string;
  border: string;
  input: string;
  ring: string;
  sidebar: string;
  sidebarForeground: string;
  sidebarBorder: string;
  sidebarAccent: string;
  sidebarAccentForeground: string;
  link: string;
  /** Backing behind a link's site icon. White in both themes so dark logos stay visible on any bubble. */
  faviconPlate: string;
  success: string;
  warning: string;
  statusWorking: string;
  /** Unread dot where no bot color applies. */
  unread: string;
  /** Working dot on a busy bot's avatar: quiet ink, the character shows the rest. */
  workingDot: string;
  overlay: string;
  scrollbar: string;
  scrollbarHover: string;
  /** The folded page icon a chat names a page with: its sheet, edge, fold and two text lines. */
  pageIconSheet: string;
  pageIconEdge: string;
  pageIconFold: string;
  pageIconLine: string;
  pageIconLineSoft: string;
  /** The rounded page tile on a page card's footer: fill, edge and its text lines. */
  pageTile: string;
  pageTileEdge: string;
  pageTileLine: string;
};

export const darkTokens = {
  background: "#1C1A18",
  dialog: "#2B2826",
  foreground: "#F6F1EA",
  card: "#232120",
  cardForeground: "#F6F1EA",
  popover: "#2B2826",
  popoverForeground: "#F6F1EA",
  glassFill: "#2B2826",
  glassStroke: "#FFFFFF24",
  primary: "#F6F1EA",
  primaryForeground: "#1C1A18",
  secondary: "#37332F",
  secondaryForeground: "#F6F1EA",
  chatUser: "#403A35",
  chatUserForeground: "#F6F1EA",
  muted: "#232120",
  mutedForeground: "#B9B1A7",
  faintForeground: "#9A9288",
  accent: "#FFFFFF0F",
  accentForeground: "#F6F1EA",
  destructive: "#FF8F7D",
  destructiveFill: "#C93A2B",
  destructiveForeground: "#FFFFFF",
  border: "#FFFFFF11",
  input: "#FFFFFF24",
  ring: "#FFFFFF",
  sidebar: "#1C1A18",
  sidebarForeground: "#F6F1EA",
  sidebarBorder: "#FFFFFF11",
  sidebarAccent: "#37332F",
  sidebarAccentForeground: "#F6F1EA",
  link: "#A9C6FF",
  faviconPlate: "#FFFFFF",
  success: "#63C79C",
  warning: "#E9AB52",
  statusWorking: "#B9B1A7",
  unread: "#F6F1EA",
  workingDot: "#B9B1A7",
  overlay: "rgba(0, 0, 0, 0.28)",
  scrollbar: "#37332F",
  scrollbarHover: "#4A443E",
  pageIconSheet: "#37332F",
  pageIconEdge: "#403A35",
  pageIconFold: "#4A443E",
  pageIconLine: "#7D746A",
  pageIconLineSoft: "#6E665D",
  pageTile: "#403A35",
  pageTileEdge: "#4D463F",
  pageTileLine: "#7D746A",
} as const satisfies ColorTokens;

export const lightTokens = {
  background: "#EBE7E0",
  dialog: "#FAF8F4",
  foreground: "#1D1916",
  card: "#F3F0EA",
  cardForeground: "#1D1916",
  popover: "#FAF8F4",
  popoverForeground: "#1D1916",
  glassFill: "#FAF8F4",
  glassStroke: "#2A1D1017",
  primary: "#1D1916",
  primaryForeground: "#EBE7E0",
  secondary: "#FFFFFF",
  secondaryForeground: "#1D1916",
  chatUser: "#2C2621",
  chatUserForeground: "#FAF6EF",
  muted: "#F3F0EA",
  mutedForeground: "#5C544B",
  faintForeground: "#6F675D",
  accent: "#2A1D100D",
  accentForeground: "#1D1916",
  destructive: "#B3261A",
  destructiveFill: "#C5301F",
  destructiveForeground: "#FFFFFF",
  border: "#2A1D1017",
  input: "#2A1D102B",
  ring: "#1D1916",
  sidebar: "#EBE7E0",
  sidebarForeground: "#1D1916",
  sidebarBorder: "#2A1D1017",
  sidebarAccent: "#FFFFFF",
  sidebarAccentForeground: "#1D1916",
  link: "#1C54B0",
  faviconPlate: "#FFFFFF",
  success: "#0A6B46",
  warning: "#7D4D00",
  statusWorking: "#5C544B",
  unread: "#1D1916",
  workingDot: "#5C544B",
  overlay: "rgba(0, 0, 0, 0.19)",
  scrollbar: "#CFC8BD",
  scrollbarHover: "#AFA79B",
  pageIconSheet: "#FAF6EF",
  pageIconEdge: "#D9D1C4",
  pageIconFold: "#E2DACD",
  pageIconLine: "#8F867B",
  pageIconLineSoft: "#A59C90",
  pageTile: "#FAF6EF",
  pageTileEdge: "#D9D1C4",
  pageTileLine: "#A59C90",
} as const satisfies ColorTokens;

/** Web and Electron only: the primary fill's hover and disabled states. Mobile has no hover. */
export type WebColorTokens = ColorTokens & {
  primaryHover: string;
  primaryDisabled: string;
};

/**
 * Web and Electron values for the tokens they draw differently from the palettes above, which
 * follow the iOS system design for mobile. Mobile reads `darkTokens` / `lightTokens`; web reads
 * `tokens.css`, rendered from these merged palettes. Surfaces are opaque; text, borders, hover
 * and selection are the ink at an opacity, so they read the same on every surface.
 */
export const webDarkOverrides = {
  background: "#1C1A18",
  dialog: "#2B2826",
  foreground: "#F6F1EA",
  card: "#232120",
  cardForeground: "#F6F1EA",
  popover: "#2B2826",
  popoverForeground: "#F6F1EA",
  primary: "#F6F1EA",
  primaryHover: "#DDD6CC",
  primaryDisabled: "#F6F1EA21",
  primaryForeground: "#1C1A18",
  secondary: "#37332F",
  secondaryForeground: "#F6F1EA",
  chatUser: "#403A35",
  chatUserForeground: "#F6F1EA",
  muted: "#232120",
  mutedForeground: "#B9B1A7",
  faintForeground: "#9A9288",
  accent: "#FFFFFF0F",
  accentForeground: "#F6F1EA",
  destructive: "#FF8F7D",
  destructiveFill: "#C93A2B",
  border: "#FFFFFF11",
  input: "#FFFFFF24",
  ring: "#FFFFFF",
  sidebar: "#1C1A18",
  sidebarForeground: "#F6F1EA",
  sidebarBorder: "#FFFFFF11",
  sidebarAccent: "#37332F",
  sidebarAccentForeground: "#F6F1EA",
  link: "#A9C6FF",
  success: "#63C79C",
  warning: "#E9AB52",
  statusWorking: "#B9B1A7",
  unread: "#F6F1EA",
  workingDot: "#B9B1A7",
  overlay: "#0F0D0BB2",
  scrollbar: "#F6F1EA38",
  scrollbarHover: "#F6F1EA80",
} as const satisfies Partial<WebColorTokens>;

export const webLightOverrides = {
  background: "#EBE7E0",
  foreground: "#1D1916",
  card: "#F3F0EA",
  cardForeground: "#1D1916",
  popoverForeground: "#1D1916",
  primary: "#1D1916",
  primaryHover: "#3A332D",
  primaryDisabled: "#1D191626",
  primaryForeground: "#EBE7E0",
  secondary: "#FFFFFF",
  secondaryForeground: "#1D1916",
  chatUser: "#2C2621",
  muted: "#F3F0EA",
  mutedForeground: "#5C544B",
  faintForeground: "#6F675D",
  accent: "#2A1D100D",
  accentForeground: "#1D1916",
  destructive: "#B3261A",
  destructiveFill: "#C5301F",
  border: "#2A1D1017",
  input: "#2A1D102B",
  ring: "#1D1916",
  sidebar: "#EBE7E0",
  sidebarForeground: "#1D1916",
  sidebarBorder: "#2A1D1017",
  sidebarAccent: "#FFFFFF",
  sidebarAccentForeground: "#1D1916",
  link: "#1C54B0",
  success: "#0A6B46",
  warning: "#7D4D00",
  statusWorking: "#5C544B",
  unread: "#1D1916",
  workingDot: "#5C544B",
  overlay: "#1D191680",
  scrollbar: "#1D19163D",
  scrollbarHover: "#1D191685",
} as const satisfies Partial<WebColorTokens>;

export const webDarkTokens: WebColorTokens = { ...darkTokens, ...webDarkOverrides };
export const webLightTokens: WebColorTokens = { ...lightTokens, ...webLightOverrides };

/** Dark palette. Prefer `tokensForAppearance` when theme-aware. */
export const tokens = darkTokens;

export const RADIUS = "0.875rem";

/** Mobile corner radii shared across inputs, grouped lists, thread cards, and pills. */
export const mobileRadius = { input: 12, group: 16, card: 18, pill: 999 } as const;

export const fontWeight = { regular: "400", medium: "500", semibold: "600" } as const;

/**
 * Native text styles on the system font, in points: iOS body text is 17/22. Titles use the
 * font's own line spacing, written out so they don't inherit a smaller body line height.
 */
export const typeScale = {
  title: { fontSize: 22, lineHeight: 26, fontWeight: fontWeight.semibold },
  headline: { fontSize: 19, lineHeight: 23, fontWeight: fontWeight.semibold },
  cardTitle: { fontSize: 17, lineHeight: 22, fontWeight: fontWeight.medium },
  body: { fontSize: 17, lineHeight: 22 },
  secondary: { fontSize: 15, lineHeight: 19 },
  caption: { fontSize: 14, lineHeight: 18 },
  footnote: { fontSize: 12, lineHeight: 16 },
} as const;

/**
 * Text grows with the iOS text size until body text reaches 23pt, the xxxLarge size. Larger
 * accessibility sizes keep that size, so message bubbles, rows and cards keep their layout.
 */
export const MAX_FONT_SCALE = 23 / typeScale.body.fontSize;

/**
 * The rising bars on the page icon, the same in both themes. The folded icon was measured from
 * the chat chip; the card footer's tile draws them a little brighter.
 */
export const pageIconBars = ["#489D61", "#E7712E", "#BC3B3D", "#3E82F3"] as const;
export const pageTileBars = ["#5AC078", "#E9993A", "#E87031", "#3E82F4"] as const;

/**
 * Bot-built pages: data series and status tones, a step deeper on white. Kept out of tokens.css
 * because only the sandboxed page document uses them, never the app's own chrome.
 */
export const pageKitPalette = {
  dark: {
    c1: "#1084FE",
    c2: "#FF9800",
    c3: "#00BCA6",
    c4: "#69D290",
    c5: "#E76265",
    rest: "#084382",
    area: ".24",
    other: "#777777",
    negative: "#FF263C",
    seq1: "#084382",
    seq2: "#0C64C1",
    seq3: "#1084FE",
    seq4: "#459FFE",
    seq5: "#80BEFE",
    success: "#38D591",
    warning: "#FFAF38",
    danger: "#FF5667",
    accent: "#459FFE",
    accentDeep: "#80befe",
    successDeep: "#78e2b4",
    warningDeep: "#ffc878",
    dangerDeep: "#ff8c98",
    div1: "#FF5667",
    div2: "#82131F",
    div3: "#262626",
    div4: "#084382",
    div5: "#459FFE",
    fillStrong: "rgba(119,119,119,.17)",
    cardSurface: "#181818",
    cardShadowNear: "#0006",
    cardShadowFar: "#0000004d",
    controlFill: "#7777772c",
    controlHoverFill: "#77777747",
    buttonFill: "#fafafa",
    buttonHoverFill: "#d5d5d5",
    buttonInk: "#141414",
    optionFill: "#181818",
    checkedFill: "#5a5a5a",
  },
  light: {
    c1: "#1084FE",
    c2: "#FF9800",
    c3: "#00BCA6",
    c4: "#009957",
    c5: "#C21D2E",
    rest: "#80BEFE",
    area: ".16",
    other: "#777777",
    negative: "#FF263C",
    seq1: "#80BEFE",
    seq2: "#459FFE",
    seq3: "#1084FE",
    seq4: "#0C64C1",
    seq5: "#084382",
    // Tone inks are text too, so on white and on their own tint they hold 4.5:1.
    success: "#006B3C",
    warning: "#8A5100",
    danger: "#B01A2A",
    accent: "#0A58AB",
    accentDeep: "#084382",
    successDeep: "#00673a",
    warningDeep: "#824e00",
    dangerDeep: "#82131f",
    div1: "#C21D2E",
    div2: "#FF8C98",
    div3: "#E8E8E8",
    div4: "#80BEFE",
    div5: "#0C64C1",
    fillStrong: "rgba(119,119,119,.11)",
    cardSurface: "#fcfcfc",
    cardShadowNear: "#0000000f",
    cardShadowFar: "#00000012",
    controlFill: "#77777717",
    controlHoverFill: "#77777726",
    buttonFill: "#070707",
    buttonHoverFill: "#2f2f2f",
    buttonInk: "#fcfcfc",
    optionFill: "#fcfcfc",
    checkedFill: "#a5a5a5",
  },
  // The same in both themes: ink on colour, the print paper and shadows.
  shared: {
    onColor: "#fcfcfc",
    onTone: "#121212",
    onDeepTone: "#fff",
    paper: "#fff",
    mask: "#000",
    tipShadow: "rgba(0,0,0,.18)",
    dotShadow: "#00000059",
  },
} as const;

/** Default chart marks for Pages, chat and exported plots. */
export const chartStyle = {
  series: [
    pageKitPalette.light.c1,
    pageKitPalette.light.c2,
    pageKitPalette.light.c3,
    pageKitPalette.light.c4,
    pageKitPalette.light.c5,
  ],
  lineWidth: 2,
  columnRadius: 6,
  tickSize: 12,
} as const;

/** The ink of a drawn bot's eyes, the same on every body colour and in both themes. */
export const botEyeColor = "#101014";

export const botColors = [
  "#3EC5A8",
  "#F5A03C",
  "#6A6BF5",
  "#9B5CF6",
  "#3B82F6",
  "#F2622A",
  "#D9508A",
] as const;

/**
 * The gradient behind an installed page app's icon, top to bottom, by the color the bot chose.
 * Keys match `PAGE_ICON_COLORS` in the contracts.
 */
export const pageAppIconGradients = {
  blue: ["#60A5FA", "#2563EB"],
  indigo: ["#818CF8", "#4F46E5"],
  purple: ["#C084FC", "#7C3AED"],
  pink: ["#F472B6", "#DB2777"],
  red: ["#F87171", "#DC2626"],
  orange: ["#FB923C", "#EA580C"],
  yellow: ["#FCD34D", "#D97706"],
  green: ["#34D399", "#059669"],
  teal: ["#2DD4BF", "#0D9488"],
  gray: ["#9CA3AF", "#4B5563"],
} as const satisfies Record<string, readonly [string, string]>;

/** The page glyph on every app icon plate. */
export const pageAppIconGlyph = "#FFFFFF";

export function isAppearancePreference(
  value: string | null | undefined,
): value is AppearancePreference {
  return value === "system" || value === "light" || value === "dark";
}

export function normalizeAppearancePreference(
  raw: string | null | undefined,
): AppearancePreference {
  return isAppearancePreference(raw) ? raw : "system";
}

export type ResolveAppearancePreferenceOptions = {
  stored?: string | null;
  storage?: Pick<Storage, "getItem"> | null;
};

function getLocalStorage(): Pick<Storage, "getItem" | "setItem"> | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function resolveAppearancePreference(
  options: ResolveAppearancePreferenceOptions = {},
): AppearancePreference {
  const stored =
    options.stored !== undefined
      ? options.stored
      : readStoredAppearance(options.storage ?? getLocalStorage());
  return normalizeAppearancePreference(stored);
}

export function persistAppearancePreference(
  preference: AppearancePreference,
  storage: Pick<Storage, "setItem"> | null = getLocalStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(UI_APPEARANCE_STORAGE_KEY, preference);
  } catch {
    // Ignore quota / private-mode failures; in-memory preference still applies.
  }
}

export function resolveAppearance(
  preference: AppearancePreference,
  system: ResolvedAppearance = "dark",
): ResolvedAppearance {
  if (preference === "system") return system;
  return preference;
}

export function tokensForAppearance(appearance: ResolvedAppearance): ColorTokens {
  return appearance === "light" ? lightTokens : darkTokens;
}

/** The web and Electron palette; `tokensForAppearance` is the mobile one. */
export function webTokensForAppearance(appearance: ResolvedAppearance): WebColorTokens {
  return appearance === "light" ? webLightTokens : webDarkTokens;
}

function readStoredAppearance(storage: Pick<Storage, "getItem"> | null | undefined): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(UI_APPEARANCE_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** `cardForeground` -> `--card-foreground` */
export function cssVariableName(token: keyof WebColorTokens): string {
  return `--${token.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}

function renderBlock(selector: string, colorScheme: ResolvedAppearance, palette: WebColorTokens) {
  const lines = (Object.keys(palette) as (keyof WebColorTokens)[]).map(
    (token) => `  ${cssVariableName(token)}: ${palette[token].toLowerCase()};`,
  );
  return `${selector} {\n  color-scheme: ${colorScheme};\n${lines.join("\n")}\n  --radius: ${RADIUS};\n}`;
}

/** The CSS in `tokens.css` (web and Electron). Generated from the web palettes so both stay in sync. */
export function renderTokensCss(): string {
  return `${[
    "/* Generated by `pnpm --filter @rakazo/ui-tokens generate`. Edit src/index.ts instead. */",
    renderBlock(':root,\n[data-theme="dark"]', "dark", webDarkTokens),
    renderBlock('[data-theme="light"]', "light", webLightTokens),
  ].join("\n\n")}\n`;
}
