import { ClayAvatar } from "@rakazo/ui-web/clay/clay-avatar";
import { ClayHeld } from "@rakazo/ui-web/clay/clay-pocket";
import { cn } from "@rakazo/ui-web/lib/utils";
import type { ReactNode } from "react";
import { desktopBridge, windowChromeKind } from "../../lib/platform/desktop";
import { WindowChrome } from "../WindowChrome";
import "./clay-stage.css";

const CREW = [
  { name: "mint", color: "cyan::shape_0", width: 28.5 },
  { name: "gold", color: "yellow::shape_4", width: 22 },
  { name: "blue", color: "blue::shape_2", width: 25 },
  { name: "red", color: "orange::shape_3", width: 19.5 },
  { name: "pink", color: "magenta::shape_6", width: 22 },
];

/**
 * The screens before the app opens: one headline, the bots waiting for you, and what they need
 * from you on a sheet that one of them holds.
 */
export function ClayStage({
  surface,
  title,
  failed = false,
  awake = false,
  aside,
  children,
}: {
  /** Tells the desktop app this is a finished screen. */
  surface: "auth" | "onboarding";
  title?: ReactNode;
  /** The title says what went wrong, so it is a note rather than a headline. */
  failed?: boolean;
  /** Everyone is up; otherwise they sleep, with one on watch at the sign-in door. */
  awake?: boolean;
  /** Sits on the stage itself, outside the sheet. */
  aside?: ReactNode;
  children?: ReactNode;
}) {
  const hasWindowChrome = windowChromeKind(desktopBridge()) !== "none";
  return (
    <div className="clay-stage bg-background text-foreground" data-rakazo-surface={surface}>
      {hasWindowChrome ? (
        <div className="app-drag absolute inset-x-0 top-0 z-10 flex items-center gap-2 px-5 py-[18px]">
          <WindowChrome />
        </div>
      ) : null}
      <div className="clay-stage-grid">
        <div className="clay-stage-scene">
          <span className="clay-stage-mark text-heading3 font-semibold">Rakazo</span>
          <h1
            aria-live="polite"
            className={cn(
              "text-balance break-words",
              failed ? "text-display font-medium" : "text-stage",
            )}
          >
            {title}
          </h1>
          <div className="clay-stage-crew" aria-hidden="true">
            {CREW.map(({ name, color, width }) => (
              <span key={name} style={{ width: `${width}%` }}>
                <ClayAvatar
                  identity={name}
                  color={color}
                  size={200}
                  state={awake || (surface === "auth" && name === "gold") ? "idle" : "asleep"}
                />
              </span>
            ))}
          </div>
        </div>
        <div className="clay-stage-ask">
          {children ? (
            <ClayHeld identity="mint" color="cyan::shape_0" size={78} left={24}>
              <div data-theme="light" className="clay-paper rounded-[26px] p-7">
                {children}
              </div>
            </ClayHeld>
          ) : null}
          {aside}
        </div>
      </div>
    </div>
  );
}
