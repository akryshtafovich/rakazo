import type { Bot } from "@rakazo/contracts";
import { botPresence, computerIsAsleep } from "@rakazo/core";
import type { PrismaClient } from "../database/client.js";
import { findPendingAsks } from "../threads/thread-ask-batch.js";
import { primaryActiveRun } from "../threads/thread-listing.js";
import { isPrivateBot } from "./member-threads.js";

type RosterRun = { id: string; status: string; startedAt?: Date | null; createdAt?: Date };
type RosterBot = {
  runs: RosterRun[];
  conversationMode?: string | null;
  computer?: { state: string; kind: string } | null;
};

const isWaiting = (run: { status: string } | undefined) =>
  run?.status === "waiting_input" || run?.status === "waiting_takeover";

export function rosterRunErrorId(
  latestRun: { id: string; status: string } | undefined,
  activeRun: { status: string } | undefined,
): string | null {
  if (latestRun?.status !== "failed" || isWaiting(activeRun)) return null;
  return latestRun.id;
}

// Roster rows show when the chat last moved. Bot.updatedAt also moves on settings, pin,
// section and reorder writes, so the newest message's time wins when the chat has one.
export function rosterUpdatedAt(
  newestMessage: { createdAt: Date } | undefined,
  botUpdatedAt: Date,
) {
  return newestMessage?.createdAt ?? botUpdatedAt;
}

/** The pending ask of every waiting bot's run, read once for the whole roster. */
export function pendingAsksFor(prisma: PrismaClient, bots: Array<{ runs: RosterRun[] }>) {
  const waiting = bots.flatMap((bot) => {
    const run = primaryActiveRun(bot.runs);
    return run && isWaiting(run) ? [run.id] : [];
  });
  return findPendingAsks(prisma, waiting);
}

/**
 * A row's status and, while it waits on its owner, what it asks and since when. A private
 * bot's computer belongs to each member, so its rest is left out.
 */
export function rosterFacts(
  bot: RosterBot,
  runErrorId: string | null,
  pending: Map<string, { text: string; at: Date }>,
  runsOnUserMachine: (kind: string) => boolean,
): Pick<Bot, "presence" | "needsYou"> {
  const activeRun = primaryActiveRun(bot.runs);
  const ask = activeRun && isWaiting(activeRun) ? pending.get(activeRun.id) : undefined;
  const waitingSince = ask?.at ?? activeRun?.startedAt ?? activeRun?.createdAt;
  const line = ask?.text.trim().split("\n")[0]?.trim().slice(0, 140);
  const computerAsleep = isPrivateBot(bot)
    ? undefined
    : computerIsAsleep(bot.computer, runsOnUserMachine);
  return {
    presence: botPresence({ activeRun, runErrorId, computerAsleep, waitingSince: ask?.at }),
    ...(isWaiting(activeRun) && waitingSince
      ? { needsYou: { ...(line ? { ask: line } : {}), since: waitingSince.toISOString() } }
      : {}),
  };
}
