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

/** A file as lists show it: its newest version under the id of its first. */
export const ListedArtifactSchema = ArtifactSchema.extend({ versionCount: z.number().int() });
export type ListedArtifact = z.infer<typeof ListedArtifactSchema>;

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
  /** What bots made in it; answered only when the caller asks `since` a moment. */
  made: z
    .object({
      count: z.number().int(),
      /** How many of them were made from that moment on. */
      sinceCount: z.number().int(),
      /** Up to three, newest first. */
      newest: z.array(ListedArtifactSchema),
    })
    .optional(),
});
export type ArtifactFolderSummary = z.infer<typeof ArtifactFolderSummarySchema>;

export const ArtifactWithContentSchema = ArtifactSchema.extend({
  contentBase64: z.string(),
});
export type ArtifactWithContent = z.infer<typeof ArtifactWithContentSchema>;
