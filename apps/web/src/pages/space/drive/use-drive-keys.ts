import type { RefObject } from "react";
import { useRef } from "react";
import { useEventListener } from "../../../lib/use-event-listener";
import {
  hasOpenDismissOverlay,
  isComposingKey,
  isEditableTarget,
  shouldIgnoreDismissEscape,
} from "../../shell/shell-shortcuts";

const ROW = "[data-drive-row]";
const SHELF_ROW = "[data-drive-shelf]";
const COLUMN = "[data-drive-column]";
/** Letters typed closer together than this spell one name. */
const TYPING_GAP_MS = 700;

function focusRow(row: HTMLElement | undefined) {
  row?.focus({ preventScroll: true });
  row?.scrollIntoView?.({ block: "nearest" });
}

function shownRows(column: Element | null | undefined): HTMLElement[] {
  return [...(column?.querySelectorAll<HTMLElement>(ROW) ?? [])];
}

/**
 * The keys of a file browser: up and down walk a list and open each file, right goes into a
 * folder, left comes back out, Space gives the file the whole window, Escape closes it.
 */
export function useDriveKeys({
  root,
  reading,
  blocked,
  onToggleMaximize,
  onUp,
  onEscape,
}: {
  root: RefObject<HTMLElement | null>;
  reading: boolean;
  blocked: boolean;
  onToggleMaximize: () => void;
  /** Leaves the deepest open folder; null at the top. */
  onUp: (() => void) | null;
  onEscape: () => void;
}) {
  const wantsFocus = useRef(false);
  const typed = useRef({ text: "", at: 0 });
  // A held arrow passes over files without opening each; the one it stops on opens on release.
  const passing = useRef<HTMLElement | null>(null);

  useEventListener(document, "keyup", (event) => {
    if (!event.key.startsWith("Arrow")) return;
    const row = passing.current;
    passing.current = null;
    if (row === document.activeElement) row?.click();
  });

  useEventListener(document, "keydown", (event) => {
    if (blocked) return;
    if (event.key === "Escape") {
      if (shouldIgnoreDismissEscape(event)) return;
      event.preventDefault();
      onEscape();
      return;
    }
    const page = root.current;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (!page || !target || event.defaultPrevented || isComposingKey(event)) return;
    if (event.metaKey || event.ctrlKey || event.altKey || hasOpenDismissOverlay()) return;
    const columns = [...page.querySelectorAll(COLUMN)];
    const deepest = columns.at(-1);
    if (isEditableTarget(target)) {
      if (event.key !== "ArrowDown" || !target.closest("[data-drive-filter]")) return;
      event.preventDefault();
      focusRow(shownRows(target.closest(COLUMN))[0]);
      return;
    }
    const row = target.closest<HTMLElement>(ROW);
    const shelfRow = target.closest<HTMLElement>(SHELF_ROW);
    // Other controls and the open file keep their own keys.
    if (!row && !shelfRow && target !== document.body) return;
    const rtl = getComputedStyle(page).direction === "rtl";
    const [into, out] = rtl ? ["ArrowLeft", "ArrowRight"] : ["ArrowRight", "ArrowLeft"];
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;

    if (shelfRow) {
      if (step) {
        event.preventDefault();
        const rows = [...page.querySelectorAll<HTMLElement>(SHELF_ROW)];
        focusRow(rows[Math.max(0, Math.min(rows.length - 1, rows.indexOf(shelfRow) + step))]);
      } else if (event.key === into) {
        event.preventDefault();
        focusRow(shownRows(deepest)[0]);
      }
      return;
    }
    const open = page.querySelector<HTMLElement>(`${ROW}[aria-current="true"]`);
    const column = (row ?? open)?.closest(COLUMN) ?? deepest;
    const rows = shownRows(column);
    if (step) {
      event.preventDefault();
      const from = rows.indexOf((row ?? open) as HTMLElement);
      const next = rows[from < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, from + step))];
      focusRow(next);
      if (next?.dataset.driveRow !== "file" || next === open) passing.current = null;
      else if (event.repeat) passing.current = next;
      else next.click();
    } else if (event.key === into && row?.dataset.driveRow === "dir") {
      event.preventDefault();
      wantsFocus.current = true;
      row.click();
    } else if (event.key === out) {
      event.preventDefault();
      const outer = columns.at(-2);
      if (outer && column === deepest) {
        focusRow(outer.querySelector<HTMLElement>(`${ROW}[data-on-path]`) ?? undefined);
        onUp?.();
      } else focusRow(page.querySelector<HTMLElement>(`${SHELF_ROW}[aria-current]`) ?? undefined);
    } else if (event.key === " " && reading) {
      event.preventDefault();
      if (!event.repeat) onToggleMaximize();
    } else if (event.key.length === 1 && event.key !== " ") {
      const { text, at } = typed.current;
      const spelled = (event.timeStamp - at < TYPING_GAP_MS ? text : "") + event.key.toLowerCase();
      typed.current = { text: spelled, at: event.timeStamp };
      focusRow(rows.find((entry) => entry.title.toLowerCase().startsWith(spelled)));
    }
  });

  return {
    /** Takes the focus into a column that `into` opened, once its files are there. */
    columnShown(column: HTMLElement) {
      if (!wantsFocus.current) return;
      wantsFocus.current = false;
      focusRow(shownRows(column)[0]);
    },
  };
}
