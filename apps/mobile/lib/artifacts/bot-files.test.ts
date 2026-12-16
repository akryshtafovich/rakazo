import { expect, it } from "vitest";
import type { MobileArtifactSummary } from "./artifacts";
import { botsByNewestFile, countMadeToday } from "./bot-files";

const file = (id: string, botId: string | null, createdAt: string) =>
  ({ id, botId, createdAt }) as MobileArtifactSummary;

it("leads with the bot that made the newest file and keeps bots with none in their order", () => {
  const bots = [
    { id: "quiet" },
    { id: "older" },
    { id: "idle" },
    { id: "newest" },
    { id: "gone", archivedAt: "2026-01-01T00:00:00Z" },
  ];
  const files = [
    file("c", "newest", "2026-01-03T00:00:00Z"),
    file("g", "gone", "2026-01-02T12:00:00Z"),
    file("b", "newest", "2026-01-02T00:00:00Z"),
    file("a", "older", "2026-01-01T00:00:00Z"),
    file("deleted-bot", null, "2026-01-01T00:00:00Z"),
  ];
  expect(
    botsByNewestFile(bots, files).map(({ bot, files }) => [bot.id, files.map(({ id }) => id)]),
  ).toEqual([
    ["newest", ["c", "b"]],
    ["older", ["a"]],
    ["quiet", []],
    ["idle", []],
  ]);
});

it("counts only today's files, and none when more of them may be on the next page", () => {
  const now = new Date(2026, 4, 12, 15);
  const at = (day: number) => ({ createdAt: new Date(2026, 4, day, 9).toISOString() });
  expect(countMadeToday({ items: [at(12), at(12), at(11)], nextCursor: "more" }, now)).toBe(2);
  expect(countMadeToday({ items: [at(12), at(12)], nextCursor: null }, now)).toBe(2);
  expect(countMadeToday({ items: [at(12), at(12)], nextCursor: "more" }, now)).toBe(0);
});
