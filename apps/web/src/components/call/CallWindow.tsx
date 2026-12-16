import { clayVars } from "@rakazo/ui-web/clay/clay-avatar";
import { Dialog, DialogContent } from "@rakazo/ui-web/components/ui/dialog";
import { useIsMobile } from "@rakazo/ui-web/hooks/use-mobile";
import { cn } from "@rakazo/ui-web/lib/utils";
import type { KeyboardEventHandler, ReactNode } from "react";
import { useRef } from "react";

/** Buttons on a call: the filled one, and the rest. */
export const CALL_INK = "bg-(--on-bot) text-(--paper) hover:bg-(--on-bot)/85 hover:text-(--paper)";
export const CALL_SOFT = "bg-(--on-bot)/10 hover:bg-(--on-bot)/20";

/**
 * A call's window. Below md it covers the app, so it is a modal dialog that holds focus and
 * returns it; from md up it is a card beside the app, which stays usable.
 */
export function CallWindow({
  bot,
  className: placement,
  children,
  ...rest
}: {
  /** The window is filled with the bot's color, so controls on it take the ink made for it. */
  bot: { color: string; id: string };
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
  "data-testid": string;
  role: "dialog" | "alertdialog";
  "aria-label": string;
  className: string;
  children: ReactNode;
}) {
  const attributes = { ...rest, style: clayVars(bot.color, bot.id) };
  const className = cn(
    "clay-fill [--ring:var(--on-bot)] [--accent:color-mix(in_srgb,var(--on-bot)_10%,transparent)]",
    placement,
  );
  const fullScreen = useIsMobile();
  const popup = useRef<HTMLDivElement>(null);
  if (!fullScreen) {
    return (
      <div {...attributes} className={className}>
        {children}
      </div>
    );
  }
  return (
    <Dialog
      open
      disablePointerDismissal
      // The call's own state opens and closes the window; Escape stays with the call's handlers.
      onOpenChange={(_, details) => {
        details.cancel();
        details.allowPropagation();
      }}
    >
      <DialogContent
        ref={popup}
        // Focus the window itself, so a key meant for the composer cannot press a call button.
        initialFocus={popup}
        showCloseButton={false}
        {...attributes}
        className={cn(
          "max-w-none translate-none gap-0 rounded-none! p-0 ring-0 sm:max-w-none",
          className,
        )}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}
