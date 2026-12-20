import type { Prisma } from "../database/client.js";
import type { TextAnswerableAsk } from "./thread-ask.js";
import { isTextAnswerableAsk, PENDING_ASK_SCAN, pendingAskIn } from "./thread-ask.js";

/**
 * The text-answerable card of each waiting run that has one, read for many runs at once with the
 * classification of `findTextAnswerableAsk`. One SQL pass names each run's newest bot messages by
 * count, so no shared window in `seq` numbers can drop a card when other messages, or the run's
 * own later posts, pushed the thread forward; the rows then load through Prisma, so content
 * encryption and row-level security read every block as a single lookup would.
 */
export async function findTextAnswerableAsks(
  tx: Prisma.TransactionClient,
  input: { threadId: string; runIds: string[] },
): Promise<Map<string, TextAnswerableAsk>> {
  const answerable = new Map<string, TextAnswerableAsk>();
  if (!input.runIds.length) return answerable;
  // Duplicate caller ids would scan a run twice; one pass per run is enough.
  const uniqueRunIds = [...new Set(input.runIds)];
  // The `(runId, seq)` index answers each run's top rows without reading its whole history.
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT m.id FROM unnest(${uniqueRunIds}::text[]) AS r(run_id)
    CROSS JOIN LATERAL (
      SELECT id FROM messages
      WHERE "threadId" = ${input.threadId} AND "runId" = r.run_id AND role = 'bot'
      ORDER BY seq DESC
      LIMIT ${PENDING_ASK_SCAN}
    ) m`;
  const ids = rows.map((row) => row.id);
  if (!ids.length) return answerable;
  const messages = await tx.message.findMany({
    where: { id: { in: ids } },
    orderBy: { seq: "desc" },
    select: { id: true, runId: true, blocks: true },
  });
  // One pass, newest message first: the first pending ask of a run is the card that
  // `findTextAnswerableAsk` scans, whatever kind of card it is.
  const decided = new Set<string>();
  for (const message of messages) {
    if (!message.runId || decided.has(message.runId)) continue;
    const found = pendingAskIn(message);
    if (!found) continue;
    decided.add(message.runId);
    if (isTextAnswerableAsk(found.ask))
      answerable.set(message.runId, { messageId: message.id, pendingAsk: found.ask });
  }
  return answerable;
}

/** Each waiting run's pending card, of any kind, with when it was posted: what the bot asks. */
export async function findPendingAsks(
  db: Pick<Prisma.TransactionClient, "$queryRaw" | "message">,
  runIds: readonly string[],
): Promise<Map<string, { text: string; at: Date }>> {
  const pending = new Map<string, { text: string; at: Date }>();
  const uniqueRunIds = [...new Set(runIds)];
  if (!uniqueRunIds.length) return pending;
  const rows = await db.$queryRaw<Array<{ id: string }>>`
    SELECT m.id FROM unnest(${uniqueRunIds}::text[]) AS r(run_id)
    CROSS JOIN LATERAL (
      SELECT id FROM messages
      WHERE "runId" = r.run_id AND role = 'bot'
      ORDER BY seq DESC
      LIMIT ${PENDING_ASK_SCAN}
    ) m`;
  if (!rows.length) return pending;
  const messages = await db.message.findMany({
    where: { id: { in: rows.map((row) => row.id) } },
    orderBy: { seq: "desc" },
    select: { id: true, runId: true, blocks: true, createdAt: true },
  });
  for (const message of messages) {
    if (!message.runId || pending.has(message.runId)) continue;
    const found = pendingAskIn(message);
    if (found) pending.set(message.runId, { text: found.ask.text, at: message.createdAt });
  }
  return pending;
}
