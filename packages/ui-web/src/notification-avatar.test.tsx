import { notificationAvatarSource } from "@rakazo/core";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { BotAvatar } from "./bot-avatar.js";

type Attributes = Record<string, string>;

function tags(svg: string, name: string): Attributes[] {
  return Array.from(svg.matchAll(new RegExp(`<${name}\\b([^>]*)>`, "g")), (tag) =>
    Object.fromEntries(
      Array.from(tag[1]!.matchAll(/([\w-]+)="([^"]*)"/g), (attribute) => [
        attribute[1]!,
        attribute[2]!,
      ]),
    ),
  );
}

it.each<[string, { color: string; avatarSet?: "rakazo" }]>([
  ["plain colour", { color: "#14b8a6" }],
  ["picked shape", { color: "#8B5CF6::shape_3" }],
  ["rakazo", { color: "#14b8a6", avatarSet: "rakazo" }],
])("draws the %s notification portrait in the chat avatar's clay", (_, avatar) => {
  const bot = { id: "agent-1", ...avatar };
  const source = notificationAvatarSource(bot);
  const portrait = decodeURIComponent(source.slice(source.indexOf(",") + 1));
  const chat = renderToString(
    <BotAvatar color={bot.color} identity={bot.id} avatarSet={bot.avatarSet} activity="idle" />,
  );

  expect(tags(chat, "svg")[0]!.viewBox).toBe(tags(portrait, "svg")[0]!.viewBox);
  expect(tags(chat, "path")[0]!.d).toBe(tags(portrait, "path")[0]!.d);
  const stops = tags(portrait, "stop").map((stop) => stop["stop-color"]);
  expect(stops).toHaveLength(3);
  for (const color of stops) expect(chat).toContain(color);
  expect(tags(portrait, "rect")).toHaveLength(2);
});
