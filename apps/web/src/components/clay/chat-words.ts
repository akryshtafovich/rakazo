import { t } from "@lingui/core/macro";
import { useSyncExternalStore } from "react";
import { webLogoAvatarActivity } from "../../lib/bots/logo-avatar-activity";
import { compactRosterStatusLabel } from "../../lib/chat/roster-status";

/** What a bot is doing in words, for the place its face is drawn. */
export function useBotWords(bot: { id: string; status: string } | undefined, failed: boolean) {
  const activity = useSyncExternalStore(webLogoAvatarActivity.subscribe, () =>
    bot ? webLogoAvatarActivity.getActivity(bot.id, bot.status) : "idle",
  );
  if (!bot) return undefined;
  if (failed) return compactRosterStatusLabel("failed");
  if (activity === "computer") return t`On its computer`;
  if (activity === "thinking") return t`Thinking…`;
  // A failure the person put away is no longer the bot's state.
  const status = bot.status === "failed" ? null : compactRosterStatusLabel(bot.status);
  return status ?? t`Ready`;
}
