export type Panel =
  | "routines"
  | "pages"
  | "settings"
  | "routine"
  | "create-group"
  | "group-settings"
  | "side-chat"
  | "helper"
  | null;
export type RightPanelState = { panel: Panel; routineId?: string };

/** A bot's panel ("settings", as stored since long ago), or one of its whole lists. */
export type BotPanelView = "settings" | "routines" | "pages";

export function isBotPanelView(panel: Panel): panel is BotPanelView {
  return panel === "settings" || panel === "pages" || panel === "routines";
}

/**
 * Whether `ResizableSidePanel` should close `panel` on Escape.
 * Covers the helper and a bot's own views (settings, pages, routines), which save as they change, when the computer window is not on top;
 * form panels (`routine`, `create-group`) stay open so unsaved input isn't discarded, and
 * `group-settings` handles Escape itself around in-flight saves.
 */
export function panelClosesOnEscape(panel: Panel, computerOpen: boolean): boolean {
  return !computerOpen && (panel === "helper" || isBotPanelView(panel));
}

/** Stored panels that open again after a reload; "computer" and "options" are tabs of the past. */
const durablePanels: readonly (string | null)[] = [
  "computer",
  "routines",
  "pages",
  "settings",
  "options",
  "routine",
  "group-settings",
  null,
];

export function rightPanelStorageKey(
  userId: string,
  spaceId: string,
  kind: "bot" | "group",
  targetId: string,
): string {
  return `rakazo:right-panel-state:${userId}:${spaceId}:${kind}:${targetId}`;
}

export function readRightPanelState(key: string): RightPanelState {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (
      !value ||
      typeof value !== "object" ||
      !("panel" in value) ||
      !durablePanels.includes(value.panel as string | null)
    )
      return { panel: null };
    return {
      panel: restoredPanel(value.panel as string | null),
      ...(value.panel === "routine" &&
      "routineId" in value &&
      typeof value.routineId === "string" &&
      value.routineId
        ? { routineId: value.routineId }
        : {}),
    };
  } catch {
    return { panel: null };
  }
}

/**
 * A bot's panel reopens on the panel itself: a whole list is somewhere it led to, and the tabs an
 * older version stored are gone.
 */
function restoredPanel(panel: string | null): Panel {
  return panel === "computer" || panel === "options" || isBotPanelView(panel as Panel)
    ? "settings"
    : (panel as Panel);
}

export function writeRightPanelState(key: string, panel: Panel, routineId?: string) {
  // Keep the last durable preference while create-group is open.
  if (panel === "create-group" || panel === "helper") return;
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ panel, ...(panel === "routine" && routineId ? { routineId } : {}) }),
    );
  } catch {
    // Restricted storage must not prevent opening or closing the panel.
  }
}
