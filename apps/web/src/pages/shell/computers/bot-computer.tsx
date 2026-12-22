import type { ComponentProps, ReactNode } from "react";
import { isComputerAsleep, runsOnUserMachine } from "../../../lib/computers/computer-sandbox";
import { ComputerPanel } from "./computer-panel";

/** A bot's computer as its panel's row shows it: a state to say, one action, and the screen. */
export type BotComputer = {
  state:
    | "asleep"
    | "starting"
    | "on"
    | "busy"
    | "failed"
    | "unavailable"
    /** The person's own machine. */
    | "yours"
    | "unknown";
  /** The bot using it, while busy. */
  busyWith?: string;
  /** Something is wrong that a person can put right here. */
  needsYou: boolean;
  /** Wakes a sleeping computer or shows a running one; absent when neither can be done. */
  onOpen?: () => void;
  screen: ReactNode;
};

export function botComputer({
  busyBotName,
  ...props
}: ComponentProps<typeof ComputerPanel> & { busyBotName?: string | null }): BotComputer {
  const { computer } = props;
  const state = runsOnUserMachine(computer)
    ? "yours"
    : busyBotName
      ? "busy"
      : props.computerScreenError || computer?.state === "error"
        ? "failed"
        : props.showingRecoveryHint
          ? "unavailable"
          : props.booting || computer?.state === "booting"
            ? "starting"
            : computer?.state === "running"
              ? "on"
              : isComputerAsleep(computer)
                ? "asleep"
                : "unknown";
  const opens = !props.computerOpen && !props.computerScreenError && !props.showingRecoveryHint;
  return {
    state,
    busyWith: busyBotName ?? undefined,
    needsYou:
      state === "failed" ||
      Boolean(computer?.backupLimit) ||
      (computer?.diskFullPercent !== undefined && props.onCleanUpDisk !== undefined),
    onOpen: opens ? props.onOpen : undefined,
    screen: <ComputerPanel {...props} />,
  };
}
