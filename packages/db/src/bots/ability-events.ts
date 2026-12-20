import type { Actor, BotAbilityChange } from "@rakazo/contracts";
import { recordSecurityEvent } from "../account/security-events.js";

/** Records a bot ability level change in the security log, once its transaction has committed. */
export async function recordAbilityChange(
  actor: Pick<Actor, "spaceId" | "userId">,
  change: BotAbilityChange,
  via: "settings" | "approval" | "bot",
): Promise<void> {
  await recordSecurityEvent({
    type: "approval.policy.changed",
    userId: actor.userId,
    spaceId: actor.spaceId,
    metadata: {
      kind: "bot_ability",
      via,
      botId: change.botId,
      ability: change.actionId,
      level: change.level,
      previousLevel: change.previousLevel,
    },
  });
}
