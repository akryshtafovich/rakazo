import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { Bot } from "@rakazo/contracts";
import { buttonVariants, ClayPocket, cn } from "@rakazo/ui-web";
import { MessageSquare } from "lucide-react";
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { DriveAvatar, pocketFace } from "./bot-face";
import { useComputerFiles } from "./computer-files";
import type { SentFiles } from "./drive-data";
import { FileSheet } from "./file-sheet";
import type { DriveFolder } from "./folders";
import { computerPath, drivePath, folderParam, nameOf } from "./folders";

/** Follows the pocket, so the character grows and shrinks with the window. */
const COVER_FACE = { "--clay-size": "min(38cqw, 44cqh)", "--clay-left": "4%" } as CSSProperties;

/** A bot's pocket opened wide, shown while no file is open. */
export function BotCover({
  folder,
  name,
  path,
  asleep,
}: {
  folder: DriveFolder & { botId: string };
  name: string;
  /** The folder on its computer that is open, if one is. */
  path: string;
  asleep: boolean;
}) {
  const { t } = useLingui();
  const key = folderParam(folder);
  const made = path ? [] : folder.made.newest.slice(0, 2);
  const computer = useComputerFiles(folder.botId, path);
  const kept = made.length ? [] : computer.files.filter((file) => file.kind === "file").slice(0, 2);
  const [newest] = made;
  const items = computer.files.length;
  const line = path
    ? computer.loading || computer.error
      ? null
      : items
        ? plural(items, {
            one: `# item on ${name}'s computer`,
            other: `# items on ${name}'s computer`,
          })
        : t`This folder is empty.`
    : newest
      ? (newest.description ?? newest.name)
      : kept.length
        ? t`Nothing sent in chat yet. This is on its computer.`
        : t`Ask ${name} for something and it lands here.`;
  const title = path ? nameOf(path) : name;
  return (
    <div className="drive-cover">
      <ClayPocket
        color={folder.color ?? undefined}
        identity={folder.botId}
        name={title}
        line={line}
        // Picked, so it wears its color; the light behind it stays for work made today.
        fresh
        className={cn(
          "drive-pocket",
          (path || !folder.made.sinceCount) && "drive-quiet",
          title.length > 13 && "drive-long",
        )}
        style={COVER_FACE}
        {...pocketFace(folder.bot, asleep, 176)}
        sheets={
          made.length || kept.length ? (
            <>
              {made.map((file) => (
                <FileSheet key={file.id} file={file} to={drivePath(key, file.id)} />
              ))}
              {kept.map((file) => (
                <FileSheet key={file.path} file={file} to={computerPath(key, "file", file.path)} />
              ))}
            </>
          ) : undefined
        }
        action={
          !path && !newest && !kept.length && folder.bot ? (
            <Link
              to={`/app/${folder.botId}`}
              className={buttonVariants({
                variant: "secondary",
                size: "lg",
                className: "drive-cover-action",
              })}
            >
              <MessageSquare />
              <Trans>Open chat</Trans>
            </Link>
          ) : undefined
        }
      />
    </div>
  );
}

/** The sent files of a list as sheets, each with the bot it came from. */
export function FileFan({
  sent,
  folder,
  botsById,
  asleep,
}: {
  sent: SentFiles;
  folder: string;
  botsById: ReadonlyMap<string, Bot>;
  asleep: ReadonlySet<string>;
}) {
  return (
    <div className="drive-fan">
      {sent.files?.map((file) => {
        const bot = file.botId ? botsById.get(file.botId) : undefined;
        return (
          <FileSheet key={file.id} file={file} to={drivePath(folder, file.id)}>
            {bot && file.runId ? (
              <span className="drive-fan-bot">
                <DriveAvatar bot={bot} asleep={asleep.has(bot.id)} size={44} />
              </span>
            ) : null}
          </FileSheet>
        );
      })}
    </div>
  );
}
