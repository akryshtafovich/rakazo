import type { Bot, CalendarEntry } from "@rakazo/contracts";
import { BotAvatar } from "@rakazo/ui-web";
import { Calendar, Repeat, Video } from "lucide-react";

/** Who an entry belongs to: its bot, or what kind of entry it is. */
export function CalendarEntryMark({
  entry,
  bots,
  size,
}: {
  entry: CalendarEntry;
  bots: Bot[];
  size: number;
}) {
  const bot = bots.find((item) => item.id === entry.botId);
  if (bot)
    return (
      <span aria-hidden="true" className="shrink-0">
        <BotAvatar color={bot.color} avatarSet={bot.avatarSet} identity={bot.id} size={size} />
      </span>
    );
  const Icon =
    entry.source === "meeting" || entry.source === "meeting_booking"
      ? Video
      : entry.source === "routine"
        ? Repeat
        : Calendar;
  return (
    <Icon
      aria-hidden="true"
      className="shrink-0 p-px text-muted-foreground"
      style={{ width: size, height: size }}
    />
  );
}
