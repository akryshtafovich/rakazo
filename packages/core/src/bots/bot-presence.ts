import type { BotPresence } from "@rakazo/contracts";

type ActiveRun = { status: string; startedAt?: Date | null; createdAt?: Date };

/**
 * The one status every surface shows for a bot: its primary active run, then an undismissed
 * failure, else ready. `computerAsleep` is left out when nothing says how the computer is.
 */
export function botPresence(input: {
  activeRun: ActiveRun | undefined;
  runErrorId: string | null;
  computerAsleep?: boolean;
  waitingSince?: Date;
}): BotPresence {
  const { activeRun } = input;
  const computer =
    input.computerAsleep === undefined ? {} : { computerAsleep: input.computerAsleep };
  const startedAt = activeRun?.startedAt ?? activeRun?.createdAt;
  const since = startedAt ? { since: startedAt.toISOString() } : {};
  switch (activeRun?.status) {
    case "waiting_input":
    case "waiting_takeover":
      return {
        state: "waiting",
        ...(input.waitingSince ? { since: input.waitingSince.toISOString() } : since),
        ...computer,
      };
    case "queued":
    case "leased":
    case "running":
      return { state: "working", ...since, ...computer };
  }
  return { state: input.runErrorId ? "failed" : "ready", ...computer };
}

/** A stopped or suspended computer rests, unless it is the user's own machine. */
export function computerIsAsleep(
  computer: { state: string; kind: string } | null | undefined,
  runsOnUserMachine: (kind: string) => boolean,
): boolean | undefined {
  if (!computer) return undefined;
  if (runsOnUserMachine(computer.kind)) return false;
  return computer.state === "stopped" || computer.state === "suspended";
}
