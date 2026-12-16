import { Trans, useLingui } from "@lingui/react/macro";
import { clayVars, cn } from "@rakazo/ui-web";
import { Layers2 } from "lucide-react";
import { Link } from "react-router-dom";
import { DriveAvatar } from "./bot-face";
import type { DriveFolder } from "./folders";
import { byFreshness, drivePath, folderParam, SENT } from "./folders";
import { FolderGlyph } from "./glyphs";

/** Every place files come from: the bots, then group chats and what no bot owns any more. */
export function Shelf({
  folders,
  nameOfFolder,
  current,
  sentCount,
  asleep,
}: {
  folders: readonly DriveFolder[];
  nameOfFolder: (folder: DriveFolder) => string;
  current: string | null;
  sentCount: number;
  asleep: ReadonlySet<string>;
}) {
  const { t } = useLingui();
  const bots = byFreshness(folders.filter((folder) => folder.botId));
  const others = folders.filter((folder) => !folder.botId);
  const row = (folder: DriveFolder) => {
    const key = folderParam(folder);
    const name = nameOfFolder(folder);
    const picked = key === current;
    return (
      <Link
        key={key}
        to={drivePath(key)}
        title={name}
        data-drive-shelf=""
        aria-current={picked ? "page" : undefined}
        style={folder.color ? clayVars(folder.color, folder.botId ?? key) : undefined}
        className={cn("drive-shelf-row", picked && folder.botId && "clay-fill")}
      >
        <span className="grid size-8 shrink-0 place-items-center">
          {folder.bot ? (
            <DriveAvatar bot={folder.bot} asleep={asleep.has(folder.bot.id)} size={31} />
          ) : (
            <FolderGlyph />
          )}
        </span>
        <span className="drive-shelf-name">{name}</span>
        {folder.made.sinceCount ? (
          <span title={t`Made today`} className="text-label tabular-nums">
            {folder.made.sinceCount}
          </span>
        ) : null}
      </Link>
    );
  };
  return (
    <nav aria-label={t`Folders`} className="drive-shelf">
      <Link
        to={drivePath(SENT)}
        title={t`Sent to you`}
        data-drive-shelf=""
        aria-current={current === SENT ? "page" : undefined}
        className="drive-shelf-row"
      >
        <span className="grid size-8 shrink-0 place-items-center">
          <Layers2 aria-hidden="true" className="size-4.5" strokeWidth={1.75} />
        </span>
        <span className="drive-shelf-name">
          <Trans>Sent to you</Trans>
        </span>
        {sentCount ? <span className="text-label tabular-nums">{sentCount}</span> : null}
      </Link>
      <hr className="mx-2 my-1.5 shrink-0 border-border" />
      {bots.map(row)}
      {others.length ? <hr className="mx-2 my-1.5 shrink-0 border-border" /> : null}
      {others.map(row)}
    </nav>
  );
}
