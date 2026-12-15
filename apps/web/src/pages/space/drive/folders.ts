import type { ArtifactFolder, ArtifactFolderSummary, Bot } from "@rakazo/contracts";

/** The `folder` query value that names a folder in the address bar. */
export function folderParam(folder: ArtifactFolder): string {
  if (folder.groupId) return `group-${folder.groupId}`;
  return folder.botId ? `bot-${folder.botId}` : "other";
}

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

export type DriveFolder = ArtifactFolder &
  Pick<ArtifactFolderSummary, "name" | "color" | "fileCount"> & {
    /** The newest sent file, when there is one. */
    latest: { name: string; at: string } | null;
  };

/** The folders holding sent files, newest first, then the bots that have sent none. */
export function withBotFolders(
  sent: readonly ArtifactFolderSummary[],
  bots: readonly Bot[],
): DriveFolder[] {
  const listed = new Set(sent.map((folder) => folder.botId));
  return [
    ...sent.map(({ latestName, latestAt, ...folder }) => ({
      ...folder,
      latest: { name: latestName, at: latestAt },
    })),
    ...bots
      .filter((bot) => !listed.has(bot.id))
      .map((bot) => ({
        botId: bot.id,
        groupId: null,
        name: bot.name,
        color: bot.color,
        fileCount: 0,
        latest: null,
      })),
  ];
}
