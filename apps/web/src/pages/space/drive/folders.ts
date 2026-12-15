import type { ArtifactFolder } from "@rakazo/contracts";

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
