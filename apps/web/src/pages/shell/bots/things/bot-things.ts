import type { ThingRow } from "@rakazo/ui-web";
import type { ComponentProps } from "react";

/** What a bot has, each one row of its panel. */
export type BotThing =
  | "computer"
  | "work"
  | "instructions"
  | "model"
  | "replies"
  | "abilities"
  | "memory"
  | "people"
  | "bots";

/** The part of a row the panel holds: whether it is open, and where to scroll to it. */
export type ThingState = Pick<
  ComponentProps<typeof ThingRow>,
  "ref" | "open" | "onOpenChange" | "data-testid"
>;
