import type { BotChange } from "@rakazo/contracts";
import { BotChangeSchema, InstructionVersionSchema } from "@rakazo/contracts";
import type { Prisma, PrismaClient } from "../database/client.js";
import { readJsonColumn } from "../database/json-column.js";

/** The bot settings a change record follows. */
const RECORDED_FIELDS = [
  "name",
  "description",
  "instructions",
  "color",
  "notifyOnFinish",
  "dailyCheckIns",
  "modelProvider",
  "modelId",
  "thinkingLevel",
  "autoSpeak",
  "voiceId",
  "replyMode",
  "teamChatAmbientEnabled",
  "teamChatRules",
  "memoryScope",
  "conversationMode",
  "crossSpaceCommunication",
  "fleetManagement",
  "disabledBuiltinTools",
] as const;

type RecordedField = (typeof RECORDED_FIELDS)[number];
type Value = string | number | boolean | null | string[];
type BotRecordSnapshot = Record<RecordedField, Value>;

export type BotChangeSource = {
  source: "settings" | "chat";
  /** The message that started the run, for a change made in chat. */
  messageId?: string | null;
  threadId?: string | null;
  runId?: string | null;
  userId?: string | null;
};

const select = Object.fromEntries(RECORDED_FIELDS.map((field) => [field, true])) as Record<
  RecordedField,
  true
>;

async function readBotRecord(
  db: Pick<Prisma.TransactionClient, "bot">,
  botId: string,
): Promise<BotRecordSnapshot | null> {
  return (await db.bot.findUnique({ where: { id: botId }, select })) as BotRecordSnapshot | null;
}

/** A picture avatar is recorded by kind, never its data. */
function recorded(field: RecordedField, value: Value): Value {
  if (field === "color" && typeof value === "string" && value.startsWith("data:")) return "image";
  return value;
}

function botChangesBetween(before: BotRecordSnapshot, after: BotRecordSnapshot) {
  return RECORDED_FIELDS.flatMap((field) =>
    JSON.stringify(before[field]) === JSON.stringify(after[field])
      ? []
      : [{ field, before: recorded(field, before[field]), after: recorded(field, after[field]) }],
  );
}

/**
 * Records what a write changed, in the write's transaction. A write that changed nothing
 * records nothing. An instructions change keeps the id of the version holding the text before.
 */
export async function recordBotChange(
  tx: Prisma.TransactionClient,
  input: BotChangeSource & {
    spaceId: string;
    botId: string;
    before: BotRecordSnapshot;
    after: BotRecordSnapshot;
  },
): Promise<void> {
  const changes = botChangesBetween(input.before, input.after);
  if (changes.length === 0) return;
  let versionId: string | null = null;
  if (changes.some((change) => change.field === "instructions")) {
    const bot = await tx.bot.findUnique({
      where: { id: input.botId },
      select: { instructionHistory: true },
    });
    const history = InstructionVersionSchema.array().safeParse(bot?.instructionHistory);
    versionId = history.success ? (history.data[0]?.id ?? null) : null;
  }
  await tx.botChange.create({
    data: {
      spaceId: input.spaceId,
      botId: input.botId,
      changes,
      source: input.source,
      messageId: input.messageId ?? null,
      threadId: input.threadId ?? null,
      runId: input.runId ?? null,
      userId: input.userId ?? null,
      versionId,
    },
  });
}

/** Runs `write` between two reads of the bot and records what it changed. */
export async function withBotChangeRecord<T>(
  tx: Prisma.TransactionClient,
  input: BotChangeSource & { spaceId: string; botId: string },
  write: () => Promise<T>,
): Promise<T> {
  const before = await readBotRecord(tx, input.botId);
  const result = await write();
  const after = await readBotRecord(tx, input.botId);
  if (before && after) await recordBotChange(tx, { ...input, before, after });
  return result;
}

export async function listBotChanges(
  prisma: Pick<PrismaClient, "botChange">,
  botId: string,
  limit = 50,
): Promise<BotChange[]> {
  const rows = await prisma.botChange.findMany({
    where: { botId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
  });
  return rows.map((row) => ({
    id: row.id,
    changes: readJsonColumn(
      BotChangeSchema.shape.changes,
      row.changes,
      { table: "bot_changes", column: "changes", id: row.id },
      { fallback: [] },
    ),
    source: row.source === "chat" ? "chat" : "settings",
    messageId: row.messageId,
    threadId: row.threadId,
    versionId: row.versionId,
    createdAt: row.createdAt.toISOString(),
  }));
}
