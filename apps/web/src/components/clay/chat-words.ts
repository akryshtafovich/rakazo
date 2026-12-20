import { t } from "@lingui/core/macro";
import type { Bot } from "@rakazo/contracts";

type Presence = NonNullable<Bot["presence"]>;
type StatusBot = Pick<Bot, "status"> & { presence?: Bot["presence"] };

/** A server without `presence` still says the raw run status; this reads it the same way. */
function stateFromStatus(status: string): Presence["state"] {
  switch (status) {
    case "queued":
    case "leased":
    case "running":
      return "working";
    case "waiting_input":
    case "waiting_takeover":
      return "waiting";
    default:
      return "ready";
  }
}

/** The bot's state: the server's `presence`, or the run status from an older server. */
export function botState(bot: StatusBot, failed = false): Presence["state"] {
  if (failed) return "failed";
  return bot.presence?.state ?? stateFromStatus(bot.status);
}

/** The one word every surface shows for a bot's state. */
export function botStatusWord(bot: StatusBot, failed = false): string {
  switch (botState(bot, failed)) {
    case "working":
      return t`Working`;
    case "waiting":
      return t`Waiting for you`;
    case "failed":
      return t`Could not finish`;
    default:
      return t`Ready`;
  }
}
