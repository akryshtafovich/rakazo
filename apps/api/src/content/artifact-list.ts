import type {
  Actor,
  ArtifactFolder,
  ArtifactFolderSummary,
  ListedArtifact,
} from "@rakazo/contracts";
import { ClientError } from "@rakazo/core";
import type { PrismaClient } from "@rakazo/db";
import { artifactVisibilitySql, HIDDEN_ARTIFACT_MIME_TYPES, Prisma } from "@rakazo/db";

type ListSpaceRow = {
  id: string;
  familyId: string;
  botId: string | null;
  groupId: string | null;
  runId: string | null;
  name: string;
  description: string | null;
  mimeType: string;
  size: number;
  version: number;
  createdAt: Date;
  versionCount: bigint | number;
};

export class ArtifactListCursorError extends ClientError {
  constructor() {
    super("BAD_REQUEST", "Invalid artifact cursor");
    this.name = "ArtifactListCursorError";
  }
}

type ArtifactListCursor = {
  createdAt: string;
  id: string;
  botId: string | null;
  madeByBots: boolean;
  /** {@link folderKey} of the folder being read; absent outside one. */
  folder?: string;
  // Freezes the version set for this page sequence.
  asOf: string;
};

const ARTIFACT_LIST_CURSOR_PREFIX = "v1.";

function encodeArtifactListCursor(cursor: ArtifactListCursor): string {
  return (
    ARTIFACT_LIST_CURSOR_PREFIX + Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url")
  );
}

function decodeArtifactListCursor(value: string): ArtifactListCursor {
  if (!value.startsWith(ARTIFACT_LIST_CURSOR_PREFIX)) throw new ArtifactListCursorError();
  let parsed: unknown;
  try {
    parsed = JSON.parse(
      Buffer.from(value.slice(ARTIFACT_LIST_CURSOR_PREFIX.length), "base64url").toString("utf8"),
    );
  } catch {
    throw new ArtifactListCursorError();
  }
  if (typeof parsed !== "object" || parsed === null) throw new ArtifactListCursorError();
  const record = parsed as Record<string, unknown>;
  if (
    typeof record.createdAt !== "string" ||
    typeof record.id !== "string" ||
    !record.id ||
    record.id.includes("\u0000") ||
    typeof record.asOf !== "string"
  ) {
    throw new ArtifactListCursorError();
  }
  const botId = cursorBotId(record.botId);
  const madeByBots = record.madeByBots ?? false;
  if (typeof madeByBots !== "boolean") throw new ArtifactListCursorError();
  const folder = record.folder;
  if (folder !== undefined && typeof folder !== "string") throw new ArtifactListCursorError();
  const createdAt = new Date(record.createdAt);
  const asOf = new Date(record.asOf);
  if (Number.isNaN(createdAt.getTime()) || Number.isNaN(asOf.getTime())) {
    throw new ArtifactListCursorError();
  }
  return {
    createdAt: createdAt.toISOString(),
    id: record.id,
    botId,
    madeByBots,
    folder,
    asOf: asOf.toISOString(),
  };
}

function cursorBotId(value: unknown): string | null {
  if (value === null || (typeof value === "string" && !value.includes("\u0000"))) return value;
  throw new ArtifactListCursorError();
}

function folderKey(folder: ArtifactFolder): string {
  return folder.groupId ? `group:${folder.groupId}` : `bot:${folder.botId ?? ""}`;
}

/** The artifact rows the actor can see, across every version. */
function visibleArtifactsSql(actor: Actor, botVisibilityFilter: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`"spaceId" = ${actor.spaceId}
        AND ("memberUserId" IS NULL OR "memberUserId" = ${actor.userId})
        ${botVisibilityFilter}
        AND "mimeType" NOT IN (${Prisma.join(HIDDEN_ARTIFACT_MIME_TYPES)})`;
}

/** CTEs over the artifact rows in `scope`: each file's newest version, and how many it has. */
function newestVersionsSql(scope: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`scoped AS (
      SELECT * FROM "artifacts" WHERE ${scope}
    ),
    latest AS (
      SELECT DISTINCT ON (COALESCE("rootArtifactId", id))
        id, "botId", "groupId", "runId", "meetingSessionId", name, description, "mimeType", size, version, "createdAt", "rootArtifactId"
      FROM scoped
      ORDER BY COALESCE("rootArtifactId", id), version DESC
    ),
    counts AS (
      SELECT COALESCE("rootArtifactId", id) AS "familyId", COUNT(*)::int AS "versionCount"
      FROM scoped
      GROUP BY COALESCE("rootArtifactId", id)
    )`;
}

const LISTED_COLUMNS_SQL = Prisma.sql`latest.id, COALESCE(latest."rootArtifactId", latest.id) AS "familyId",
           latest."botId", latest."groupId", latest."runId", latest.name,
           latest.description, latest."mimeType", latest.size, latest.version, latest."createdAt",
           counts."versionCount"`;

/** A file a bot attached, not one a person uploaded. */
const MADE_BY_BOT_SQL = Prisma.sql`(latest."runId" IS NOT NULL OR latest."meetingSessionId" IS NOT NULL)`;

function listedArtifact(row: ListSpaceRow): ListedArtifact {
  return {
    // id is the family root so the card URL stays stable across versions.
    id: row.familyId,
    botId: row.botId,
    groupId: row.groupId,
    runId: row.runId,
    name: row.name,
    description: row.description,
    mimeType: row.mimeType,
    size: row.size,
    version: row.version,
    versionCount: Number(row.versionCount),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listArtifactFolders(
  deps: { prisma: Pick<PrismaClient, "$queryRaw"> & Partial<Pick<PrismaClient, "spaceMember">> },
  actor: Actor,
  since?: string,
): Promise<ArtifactFolderSummary[]> {
  const visible = visibleArtifactsSql(actor, await artifactVisibilitySql(deps.prisma, actor, null));
  const [rows, made] = await Promise.all([
    deps.prisma.$queryRaw<
      (Omit<ArtifactFolderSummary, "latestAt" | "made"> & { latestAt: Date })[]
    >(Prisma.sql`
    WITH latest AS (
      SELECT DISTINCT ON (COALESCE("rootArtifactId", id))
        id, CASE WHEN "groupId" IS NULL THEN "botId" END AS "botId", "groupId", name, "createdAt"
      FROM "artifacts"
      WHERE ${visible}
      ORDER BY COALESCE("rootArtifactId", id), version DESC
    ),
    folders AS (
      SELECT "botId", "groupId", COUNT(*)::int AS "fileCount", MAX("createdAt") AS "latestAt",
             (ARRAY_AGG(name ORDER BY "createdAt" DESC, id DESC))[1] AS "latestName"
      FROM latest
      GROUP BY "botId", "groupId"
    )
    SELECT folders.*, COALESCE(g.name, b.name) AS name, b.color
    FROM folders
    LEFT JOIN "bots" b ON b.id = folders."botId"
    LEFT JOIN "chat_groups" g ON g.id = folders."groupId"
    ORDER BY folders."latestAt" DESC, folders."groupId", folders."botId"
  `),
    since ? madeByFolder(deps.prisma, visible, new Date(since)) : undefined,
  ]);
  return rows.map((row) => ({
    ...row,
    latestAt: row.latestAt.toISOString(),
    ...(made && {
      made: made.get(folderKey(row)) ?? { count: 0, sinceCount: 0, newest: [] },
    }),
  }));
}

const NEWEST_PER_FOLDER = 3;

async function madeByFolder(
  prisma: Pick<PrismaClient, "$queryRaw">,
  visible: Prisma.Sql,
  since: Date,
): Promise<Map<string, NonNullable<ArtifactFolderSummary["made"]>>> {
  const folder = Prisma.sql`latest."groupId", CASE WHEN latest."groupId" IS NULL THEN latest."botId" END`;
  const rows = await prisma.$queryRaw<(ListSpaceRow & { count: number; sinceCount: number })[]>(
    Prisma.sql`
    WITH ${newestVersionsSql(visible)},
    made AS (
      SELECT ${LISTED_COLUMNS_SQL},
             (COUNT(*) OVER (PARTITION BY ${folder}))::int AS count,
             (COUNT(*) FILTER (WHERE latest."createdAt" >= ${since})
               OVER (PARTITION BY ${folder}))::int AS "sinceCount",
             ROW_NUMBER() OVER (
               PARTITION BY ${folder} ORDER BY latest."createdAt" DESC, latest.id DESC
             ) AS place
      FROM latest
      JOIN counts ON counts."familyId" = COALESCE(latest."rootArtifactId", latest.id)
      WHERE ${MADE_BY_BOT_SQL}
    )
    SELECT * FROM made WHERE place <= ${NEWEST_PER_FOLDER} ORDER BY place
  `,
  );
  const made = new Map<string, NonNullable<ArtifactFolderSummary["made"]>>();
  for (const row of rows) {
    const key = folderKey(row);
    const entry = made.get(key) ?? { count: row.count, sinceCount: row.sinceCount, newest: [] };
    entry.newest.push(listedArtifact(row));
    made.set(key, entry);
  }
  return made;
}

export async function listSpaceArtifacts(
  deps: {
    prisma: Pick<PrismaClient, "artifact" | "$queryRaw"> &
      Partial<Pick<PrismaClient, "spaceMember">>;
  },
  actor: Actor,
  input: {
    botId?: string;
    folder?: ArtifactFolder;
    madeByBots?: boolean;
    cursor?: string;
    limit?: number;
  },
) {
  const take = Math.min(Math.max(input.limit ?? 30, 1), 60);
  const scopeBotId = input.botId ?? null;
  const botFilter = scopeBotId ? Prisma.sql`AND "botId" = ${scopeBotId}` : Prisma.empty;
  const madeByBots = input.madeByBots ?? false;
  const madeByBotsFilter = madeByBots ? Prisma.sql`AND ${MADE_BY_BOT_SQL}` : Prisma.empty;
  const folder = input.folder && folderKey(input.folder);
  const folderFilter = !input.folder
    ? Prisma.empty
    : input.folder.groupId
      ? Prisma.sql`AND latest."groupId" = ${input.folder.groupId}`
      : Prisma.sql`AND latest."groupId" IS NULL AND latest."botId" IS NOT DISTINCT FROM ${input.folder.botId}`;

  let asOf = new Date();
  let cursorFilter = Prisma.empty;
  if (input.cursor) {
    // Position is stored on the cursor so a deleted row cannot replay the first page.
    const cursor = decodeArtifactListCursor(input.cursor);
    if (cursor.botId !== scopeBotId || cursor.madeByBots !== madeByBots || cursor.folder !== folder)
      throw new ArtifactListCursorError();
    asOf = new Date(cursor.asOf);
    cursorFilter = Prisma.sql`AND (latest."createdAt", latest.id) < (${new Date(cursor.createdAt)}, ${cursor.id})`;
  }

  const botVisibilityFilter = await artifactVisibilitySql(deps.prisma, actor, scopeBotId);

  const rows = await deps.prisma.$queryRaw<ListSpaceRow[]>(Prisma.sql`
    WITH ${newestVersionsSql(
      Prisma.sql`${visibleArtifactsSql(actor, botVisibilityFilter)} ${botFilter} AND "createdAt" <= ${asOf}`,
    )}
    SELECT ${LISTED_COLUMNS_SQL}
    FROM latest
    JOIN counts ON counts."familyId" = COALESCE(latest."rootArtifactId", latest.id)
    WHERE true ${madeByBotsFilter} ${folderFilter} ${cursorFilter}
    ORDER BY latest."createdAt" DESC, latest.id DESC
    LIMIT ${take + 1}
  `);

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  const last = page.at(-1);

  return {
    items: page.map(listedArtifact),
    nextCursor:
      hasMore && last
        ? encodeArtifactListCursor({
            createdAt: last.createdAt.toISOString(),
            id: last.id,
            botId: scopeBotId,
            madeByBots,
            folder,
            asOf: asOf.toISOString(),
          })
        : null,
  };
}
