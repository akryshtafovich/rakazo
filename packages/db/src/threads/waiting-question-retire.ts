import type { MessageBlock } from "@rakazo/contracts";
import { ACTIVE_RUN_STATUSES } from "@rakazo/core";
import type { Prisma } from "../database/client.js";
import { deleteRunSecretsInTransaction } from "../runs/run-secrets.js";
import { RUN_TURN_CHECKPOINT_KIND } from "../runs/run-turn-checkpoint.js";
import { appendEventInTransaction } from "./events.js";
import { changeMessageBlocks, readMessageBlocks } from "./message-blocks.js";

/** The caller holds the thread row lock acquired while accepting the new user message. */
export async function retireWaitingQuestionInTransaction(
  tx: Prisma.TransactionClient,
  input: {
    spaceId: string;
    threadId: string;
    botId: string;
    runId: string;
    answer: string;
    answerMessageId: string;
  },
): Promise<boolean> {
  const answer = input.answer.trim();
  if (!answer) return false;
  const where = {
    id: input.runId,
    spaceId: input.spaceId,
    threadId: input.threadId,
    botId: input.botId,
    status: "waiting_input",
  };
  const run = await tx.run.findFirst({ where, select: { taskId: true, userId: true } });
  if (!run) return false;
  const messages = await tx.message.findMany({
    where: { threadId: input.threadId, runId: input.runId, role: "bot" },
    select: { id: true, blocks: true },
  });
  const questions: Array<{
    id: string;
    stored: Prisma.InputJsonArray;
    blocks: MessageBlock[];
  }> = [];
  for (const message of messages) {
    const { blocks } = readMessageBlocks(message);
    const pending = blocks.filter((block) => block.kind === "ask" && block.status !== "answered");
    // Never implicitly dismiss credentials or authorize an external effect, even on a mixed card.
    if (
      pending.some(
        (block) => block.kind === "ask" && (block.input === "secret" || block.approvalEffectId),
      )
    )
      return false;
    if (!pending.length) continue;
    // Answer only these blocks and keep every sibling exactly as the row stores it.
    const edited = changeMessageBlocks(message, (block) =>
      block.kind === "ask" && block.status !== "answered"
        ? {
            ...block,
            status: "answered" as const,
            answer,
            answerMessageId: input.answerMessageId,
          }
        : block,
    );
    if (!edited) continue;
    questions.push({ id: message.id, stored: edited.stored, blocks: edited.blocks });
  }
  if (!questions.length) return false;
  const now = new Date();
  const retired = await tx.run.updateMany({
    where,
    data: {
      status: "cancelled",
      completedAt: now,
      checkpoint: null,
      leaseOwner: null,
      leaseExpiresAt: null,
    },
  });
  if (retired.count !== 1) return false;
  await tx.externalEffect.deleteMany({
    where: { runId: input.runId, kind: RUN_TURN_CHECKPOINT_KIND, status: RUN_TURN_CHECKPOINT_KIND },
  });
  await deleteRunSecretsInTransaction(tx, [
    { id: input.runId, userId: run.userId, spaceId: input.spaceId },
  ]);
  await tx.attempt.updateMany({
    where: { runId: input.runId, status: "waiting_input" },
    data: { status: "cancelled", finishedAt: now },
  });
  await tx.task.updateMany({
    where: { id: run.taskId, runs: { none: { status: { in: [...ACTIVE_RUN_STATUSES] } } } },
    data: { status: "cancelled" },
  });
  for (const question of questions) {
    await tx.message.update({ where: { id: question.id }, data: { blocks: question.stored } });
    await appendEventInTransaction(tx, {
      ...input,
      type: "thread.message.updated",
      allowCancelledRun: true,
      payload: { messageId: question.id, role: "bot", blocks: question.blocks },
    });
  }
  await appendEventInTransaction(tx, { ...input, type: "run.cancelled", payload: {} });
  return true;
}
