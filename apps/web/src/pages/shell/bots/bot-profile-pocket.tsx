import { Trans, useLingui } from "@lingui/react/macro";
import type { Bot } from "@rakazo/contracts";
import { isIllustratedSet, parseBotAvatarValue } from "@rakazo/contracts";
import { isRunWorking } from "@rakazo/core";
import { BotAvatar, Button, ClayPocket, useBotAvatarActivity } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { Folder } from "lucide-react";
import type { ReactNode } from "react";
import { useSpaceQueries } from "../../../lib/query/query";
import { drivePath, folderParam } from "../../space/drive/folders";

/**
 * The bot's place at the top of its profile: itself, holding the newest file it made. Its color
 * fills the pocket on the days it made something.
 */
export function BotProfilePocket({
  bot,
  name,
  asleep,
  editLook,
  onOpenFiles,
}: {
  bot: Pick<Bot, "id" | "name" | "color" | "avatarSet" | "preview" | "description" | "status">;
  name: ReactNode;
  /** Its computer is known to rest; work on its way wakes it. */
  asleep: boolean;
  /** Lies over the character and opens its look. */
  editLook: ReactNode;
  onOpenFiles?: (path: string) => void;
}) {
  const { i18n } = useLingui();
  const activity = useBotAvatarActivity(bot.id, bot.status);
  const queries = useSpaceQueries();
  const newest = useQuery({
    ...queries.artifacts.listSpace.queryOptions({
      input: { botId: bot.id, madeByBots: true, limit: 1 },
    }),
    refetchOnMount: "always",
  }).data?.items[0];
  const madeAt = newest ? new Date(newest.createdAt) : null;
  const fresh = madeAt?.toDateString() === new Date().toDateString();
  const folder = folderParam({ botId: bot.id, groupId: null });
  const ownPicture =
    isIllustratedSet(bot.avatarSet) || parseBotAvatarValue(bot.color).kind === "image";
  return (
    <div>
      <div className="relative">
        <ClayPocket
          size="md"
          className="h-64!"
          identity={bot.id}
          color={bot.color}
          fresh={fresh}
          state={asleep && !isRunWorking(bot.status) ? "asleep" : activity}
          name={name}
          line={bot.preview}
          face={
            ownPicture ? (
              <BotAvatar
                color={bot.color}
                avatarSet={bot.avatarSet}
                identity={bot.id}
                status={bot.status}
                size={104}
              />
            ) : undefined
          }
          sheets={
            newest && madeAt ? (
              <button
                type="button"
                data-testid="bot-newest-file"
                className="clay-sheet ml-auto max-w-36 gap-0.5 p-3 [--clay-lean:3deg] focus-visible:outline-2 focus-visible:outline-ring"
                onClick={() => onOpenFiles?.(drivePath(folder, newest.id))}
              >
                <span className="line-clamp-3 text-body-sm font-semibold break-words">
                  {newest.name}
                </span>
                <span className="text-label opacity-70">
                  {i18n.date(madeAt, fresh ? { timeStyle: "short" } : { dateStyle: "medium" })}
                </span>
              </button>
            ) : null
          }
        />
        {editLook}
      </div>
      {bot.description ? (
        <p className="mt-4 line-clamp-3 text-body break-words">{bot.description}</p>
      ) : null}
      {newest && onOpenFiles ? (
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => onOpenFiles(drivePath(folder))}
        >
          <Folder />
          <Trans>All files</Trans>
        </Button>
      ) : null}
    </div>
  );
}
