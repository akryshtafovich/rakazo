import { plural } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { buttonVariants, ClayPocket, cn } from "@rakazo/ui-web";
import { Layers2 } from "lucide-react";
import type { KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { pocketFace } from "./bot-face";
import { useComputerFiles } from "./computer-files";
import { MiddleCut } from "./file-rows";
import { FileSheet } from "./file-sheet";
import type { DriveFolder } from "./folders";
import { byFreshness, computerPath, drivePath, folderParam, SENT } from "./folders";
import { FolderGlyph } from "./glyphs";

type PocketSize = "lg" | "md" | "sm";
const FACE = { lg: 176, md: 112, sm: 74 } as const;
const SHEETS = { lg: 3, md: 1, sm: 1 } as const;

/** Drive's first screen: what was made today in one line, and every bot with its newest files. */
export function DriveHome({
  folders,
  nameOfFolder,
  sentCount,
  asleep,
}: {
  folders: readonly DriveFolder[];
  nameOfFolder: (folder: DriveFolder) => string;
  sentCount: number;
  asleep: ReadonlySet<string>;
}) {
  const bots = byFreshness(folders.filter((folder) => folder.botId));
  const others = folders.filter((folder) => !folder.botId);
  return (
    <main className="drive-home" onKeyDown={walkWall}>
      <div className="drive-hero">
        <Headline folders={folders} nameOfFolder={nameOfFolder} />
        {sentCount ? (
          <Link
            to={drivePath(SENT)}
            className={buttonVariants({ variant: "secondary", size: "lg", className: "px-4" })}
          >
            <Layers2 strokeWidth={1.75} />
            <Trans>Everything sent to you</Trans>
            <span className="text-muted-foreground tabular-nums">{sentCount}</span>
          </Link>
        ) : null}
      </div>
      <div className="drive-wall" data-bots={Math.min(bots.length, 3)}>
        {bots.map((folder, index) => (
          <BotPocket
            key={folder.botId}
            folder={folder}
            name={nameOfFolder(folder)}
            size={index === 0 ? "lg" : index < 3 ? "md" : "sm"}
            asleep={asleep.has(folder.botId ?? "")}
            alone={bots.length === 1}
          />
        ))}
      </div>
      {others.length ? (
        <div className="drive-others">
          {others.map((folder) => {
            const key = folderParam(folder);
            return (
              <Link key={key} to={drivePath(key)} className="drive-other">
                <FolderGlyph />
                <span className="min-w-0 truncate font-medium">{nameOfFolder(folder)}</span>
                <span className="shrink-0 text-label text-muted-foreground">
                  {folder.made.sinceCount ? (
                    <Trans>{folder.made.sinceCount} today</Trans>
                  ) : (
                    <Plural value={folder.fileCount} one="# file" other="# files" />
                  )}
                </span>
              </Link>
            );
          })}
        </div>
      ) : null}
    </main>
  );
}

function Headline({
  folders,
  nameOfFolder,
}: {
  folders: readonly DriveFolder[];
  nameOfFolder: (folder: DriveFolder) => string;
}) {
  const today = folders.reduce((sum, folder) => sum + folder.made.sinceCount, 0);
  const latest = byFreshness(folders).find((folder) => folder.made.count > 0);
  if (today > 0)
    return (
      <h1>
        {plural(today, {
          "=1": "One thing made for you today",
          "=2": "Two things made for you today",
          "=3": "Three things made for you today",
          "=4": "Four things made for you today",
          "=5": "Five things made for you today",
          "=6": "Six things made for you today",
          "=7": "Seven things made for you today",
          "=8": "Eight things made for you today",
          "=9": "Nine things made for you today",
          "=10": "Ten things made for you today",
          one: "# thing made for you today",
          other: "# things made for you today",
        })}
      </h1>
    );
  if (!latest)
    return (
      <h1>
        <Trans>Nothing sent to you yet</Trans>
      </h1>
    );
  const name = nameOfFolder(latest);
  return (
    <h1>
      {latest.botId ? (
        <Trans>
          Nothing new today. <span>{name} made the last one.</span>
        </Trans>
      ) : (
        <Trans>Nothing new today</Trans>
      )}
    </h1>
  );
}

function BotPocket({
  folder,
  name,
  size,
  asleep,
  alone,
}: {
  folder: DriveFolder;
  name: string;
  size: PocketSize;
  asleep: boolean;
  /** The only bot, so its pocket also shows what is on its computer. */
  alone: boolean;
}) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const key = folderParam(folder);
  const [newest] = folder.made.newest;
  const computer = useComputerFiles(alone && !newest ? folder.botId : null, "");
  const kept = computer.files.filter((file) => file.kind === "file").slice(0, 2);
  const fresh = folder.made.sinceCount > 0;
  return (
    <ClayPocket
      color={folder.color ?? undefined}
      identity={folder.botId ?? key}
      name={name}
      size={size}
      fresh={fresh || alone}
      className={cn("drive-pocket", !fresh && "drive-quiet")}
      {...pocketFace(folder.bot, asleep, FACE[size])}
      line={
        newest
          ? (size !== "sm" && newest.description) || <MiddleCut name={newest.name} />
          : kept.length
            ? t`Nothing sent in chat yet. This is on its computer.`
            : t`Nothing sent yet`
      }
      sheets={
        newest || kept.length ? (
          <>
            {folder.made.newest.slice(0, SHEETS[size]).map((file) => (
              <FileSheet key={file.id} file={file} to={drivePath(key, file.id)} />
            ))}
            {kept.map((file) => (
              <FileSheet key={file.path} file={file} to={computerPath(key, "file", file.path)} />
            ))}
          </>
        ) : undefined
      }
      onOpen={() => navigate(drivePath(key))}
      openLabel={asleep ? t`Open ${name}'s files, computer asleep` : t`Open ${name}'s files`}
    />
  );
}

const TOWARD = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
} as const;

/** Arrow keys move between the pockets by where they are on screen. */
function walkWall(event: KeyboardEvent<HTMLElement>) {
  const toward = TOWARD[event.key as keyof typeof TOWARD];
  if (!toward || event.metaKey || event.ctrlKey || event.altKey) return;
  const fronts = [...event.currentTarget.querySelectorAll<HTMLElement>(".clay-pocket-front")];
  const from = fronts.find((front) => front === document.activeElement);
  if (!from) return;
  const center = (element: HTMLElement) => {
    const box = element.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const start = center(from);
  let best: { front: HTMLElement; far: number } | undefined;
  for (const front of fronts) {
    const at = center(front);
    const along = (at.x - start.x) * toward[0] + (at.y - start.y) * toward[1];
    const across = Math.abs((at.x - start.x) * toward[1] + (at.y - start.y) * toward[0]);
    // Sideways stays in the row it is in.
    if (along < 20 || (toward[0] !== 0 && across > 80)) continue;
    const far = along + across;
    if (!best || far < best.far) best = { front, far };
  }
  if (!best) return;
  event.preventDefault();
  best.front.focus();
}
