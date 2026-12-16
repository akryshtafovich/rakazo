import type { ArtifactFolder, ArtifactFolderSummary, Bot } from "@rakazo/contracts";

/** The `folder` query value that names a folder in the address bar. */
export function folderParam(folder: ArtifactFolder): string {
  if (folder.groupId) return `group-${folder.groupId}`;
  return folder.botId ? `bot-${folder.botId}` : "other";
}

/** The `folder` value of the list that holds what every bot sent. */
export const SENT = "sent";

export function parseFolderParam(value: string | null): ArtifactFolder | null {
  if (value === "other") return { botId: null, groupId: null };
  if (value?.startsWith("group-")) return { botId: null, groupId: value.slice(6) || null };
  if (value?.startsWith("bot-")) return { botId: value.slice(4) || null, groupId: null };
  return null;
}

export function drivePath(folder: string | null, artifactId?: string): string {
  const path = artifactId ? `/app/artifacts/${artifactId}` : "/app/artifacts";
  return folder ? `${path}?folder=${encodeURIComponent(folder)}` : path;
}

/** A folder or an open file on the computer of the bot that `folder` names. */
export function computerPath(folder: string, kind: "file" | "dir", path: string): string {
  if (!path) return drivePath(folder);
  return `${drivePath(folder)}&${kind === "dir" ? "path" : "file"}=${encodeURIComponent(path)}`;
}

/** The folder holding `path`; empty at the top of the computer. */
export function parentPath(path: string): string {
  return path.slice(0, Math.max(0, path.lastIndexOf("/")));
}

export function nameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** Every folder on the way to `path`, the outermost first: `a/b` gives `a` and `a/b`. */
export function pathSteps(path: string): string[] {
  return path ? path.split("/").map((_, index, parts) => parts.slice(0, index + 1).join("/")) : [];
}

export type DriveFolder = ArtifactFolder &
  Pick<ArtifactFolderSummary, "name" | "color" | "fileCount"> & {
    /** What bots made in it: all of it, since midnight, and the newest three. */
    made: NonNullable<ArtifactFolderSummary["made"]>;
    bot?: Bot;
  };

const NOTHING_MADE = { count: 0, sinceCount: 0, newest: [] };

/** Every bot's folder in the order of `bots`, then the folders of bots and groups it does not list. */
export function withBotFolders(
  sent: readonly ArtifactFolderSummary[],
  bots: readonly Bot[],
): DriveFolder[] {
  const sentByBot = new Map(sent.map((folder) => [folder.botId, folder]));
  const known = new Set(bots.map((bot) => bot.id));
  return [
    ...bots.map((bot) => {
      const folder = sentByBot.get(bot.id);
      return {
        botId: bot.id,
        groupId: null,
        name: bot.name,
        color: bot.color,
        fileCount: folder?.fileCount ?? 0,
        made: folder?.made ?? NOTHING_MADE,
        bot,
      };
    }),
    ...sent
      .filter((folder) => !folder.botId || !known.has(folder.botId))
      .map(({ made = NOTHING_MADE, ...folder }) => ({ ...folder, made })),
  ];
}

/** Bots in the order the wall shows them: most made today first, then the latest to make anything. */
export function byFreshness(folders: readonly DriveFolder[]): DriveFolder[] {
  const latest = (folder: DriveFolder) => Date.parse(folder.made.newest[0]?.createdAt ?? "") || 0;
  return folders.toSorted((a, b) => b.made.sinceCount - a.made.sinceCount || latest(b) - latest(a));
}
