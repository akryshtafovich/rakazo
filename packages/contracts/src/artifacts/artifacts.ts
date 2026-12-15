import * as z from "zod";
import { Id } from "../ids.js";

export const ArtifactSchema = z.object({
  id: Id,
  botId: Id.nullable(),
  groupId: Id.nullable(),
  runId: Id.nullable(),
  name: z.string(),
  description: z.string().nullable(),
  mimeType: z.string(),
  size: z.number().int(),
  version: z.number().int(),
  createdAt: z.string(),
});

export type Artifact = z.infer<typeof ArtifactSchema>;

/** Where a file is kept: its group, else its bot. Both null holds files whose bot was deleted. */
export const ArtifactFolderSchema = z.object({ botId: Id.nullable(), groupId: Id.nullable() });
export type ArtifactFolder = z.infer<typeof ArtifactFolderSchema>;

export const ArtifactFolderSummarySchema = ArtifactFolderSchema.extend({
  /** The bot's or group's name; null once the bot was deleted. */
  name: z.string().nullable(),
  /** The bot's avatar value; null for a group. */
  color: z.string().nullable(),
  fileCount: z.number().int(),
  latestName: z.string(),
  latestAt: z.string(),
});
export type ArtifactFolderSummary = z.infer<typeof ArtifactFolderSummarySchema>;

export const ArtifactWithContentSchema = ArtifactSchema.extend({
  contentBase64: z.string(),
});
export type ArtifactWithContent = z.infer<typeof ArtifactWithContentSchema>;
