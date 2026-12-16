import type { BotAvatarSet } from "@rakazo/contracts";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "../lib/utils.js";
import type { ClayState } from "./clay-avatar.js";
import { ClayAvatar, clayVars } from "./clay-avatar.js";
import { ClayHands } from "./clay-hands.js";

const POCKET = {
  lg: { avatar: 176, left: 22 },
  md: { avatar: 112, left: 10 },
  sm: { avatar: 74, left: 10 },
} as const;

/**
 * A bot's place: its character behind the front of a folder, holding the newest things it made.
 * Filled with the bot's color only while something in it is new (`fresh`). A bot with its own
 * picture passes it as `face` and keeps the pocket in its color.
 */
export function ClayPocket({
  color,
  identity,
  avatarSet,
  name,
  line,
  size = "lg",
  fresh = false,
  state,
  face,
  sheets,
  action,
  onOpen,
  openLabel,
  className,
  style,
}: {
  color?: string;
  identity: string;
  avatarSet?: BotAvatarSet;
  name: ReactNode;
  line?: ReactNode;
  size?: keyof typeof POCKET;
  fresh?: boolean;
  state?: ClayState;
  face?: ReactNode;
  sheets?: ReactNode;
  action?: ReactNode;
  onOpen?: () => void;
  openLabel?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const { avatar, left } = POCKET[size];
  const front = (
    <>
      <span className="clay-pocket-name">{name}</span>
      {line ? (
        <span
          className={cn(
            "text-muted-foreground",
            size === "sm" ? "truncate text-label" : "line-clamp-2 text-body",
          )}
        >
          {line}
        </span>
      ) : null}
    </>
  );
  return (
    <div
      className={cn("clay-pocket", className)}
      data-size={size}
      data-fresh={fresh}
      style={
        {
          ...clayVars(color, identity),
          "--clay-size": `${avatar}px`,
          "--clay-left": `${left}px`,
          ...style,
        } as CSSProperties
      }
    >
      <div className="clay-pocket-back" />
      {face ? (
        <span className="clay-avatar" style={{ width: avatar, height: avatar }}>
          {face}
        </span>
      ) : (
        <ClayAvatar
          color={color}
          identity={identity}
          avatarSet={avatarSet}
          size={avatar}
          state={state}
        />
      )}
      {sheets ? <div className="clay-pocket-sheets">{sheets}</div> : null}
      {onOpen ? (
        <button
          type="button"
          className="clay-pocket-front focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          aria-label={openLabel}
          onClick={onOpen}
        >
          {front}
        </button>
      ) : (
        <div className="clay-pocket-front">
          {front}
          {action}
        </div>
      )}
      {!face && size !== "sm" ? (
        <ClayHands color={color} identity={identity} avatarSet={avatarSet} />
      ) : null}
    </div>
  );
}

/** Something a bot holds up by its top edge: a request, an open file, an empty composer. */
export function ClayHeld({
  color,
  identity,
  avatarSet,
  size = 78,
  left = 26,
  peek = 0.64,
  state,
  face,
  children,
  className,
}: {
  color?: string;
  identity: string;
  avatarSet?: BotAvatarSet;
  size?: number;
  left?: number | string;
  /** How much of the bot shows above the edge, from 0 to 1. */
  peek?: number;
  state?: ClayState;
  /** A bot's own picture, which looks over the edge without hands. */
  face?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn("clay-held", className)}
      style={
        {
          ...clayVars(color, identity),
          "--clay-size": `${size}px`,
          "--clay-left": typeof left === "number" ? `${left}px` : left,
          "--clay-peek": peek,
        } as CSSProperties
      }
    >
      {face ? (
        <span className="clay-avatar" style={{ width: size, height: size }}>
          {face}
        </span>
      ) : (
        <>
          <ClayAvatar
            color={color}
            identity={identity}
            avatarSet={avatarSet}
            size={size}
            state={state}
          />
          <ClayHands color={color} identity={identity} avatarSet={avatarSet} />
        </>
      )}
      <div className="clay-held-body">{children}</div>
    </div>
  );
}
