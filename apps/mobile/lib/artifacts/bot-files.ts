import type { MobileArtifactSummary } from "./artifacts";

export function madeToday(file: { createdAt: string } | undefined, now = new Date()): boolean {
  return Boolean(file) && new Date(file?.createdAt ?? "").toDateString() === now.toDateString();
}

/** How many files were made today; none when the page may not hold them all. */
export function countMadeToday(
  page: { items: readonly { createdAt: string }[]; nextCursor: string | null } | undefined,
  now: Date,
): number {
  if (!page) return 0;
  const today = page.items.filter((file) => madeToday(file, now)).length;
  return page.nextCursor && today === page.items.length ? 0 : today;
}

/** Each bot with the files it made, newest first; the bot with the newest file leads. */
export function botsByNewestFile<T extends { id: string; archivedAt?: string | null }>(
  bots: readonly T[],
  files: readonly MobileArtifactSummary[],
): { bot: T; files: MobileArtifactSummary[] }[] {
  const made = new Map<string, MobileArtifactSummary[]>();
  for (const file of files) {
    if (!file.botId) continue;
    const own = made.get(file.botId);
    if (own) own.push(file);
    else made.set(file.botId, [file]);
  }
  const at = (list: MobileArtifactSummary[]) => Date.parse(list[0]?.createdAt ?? "") || 0;
  return bots
    .filter((bot) => !bot.archivedAt)
    .map((bot) => ({ bot, files: made.get(bot.id) ?? [] }))
    .sort((a, b) => at(b.files) - at(a.files));
}
