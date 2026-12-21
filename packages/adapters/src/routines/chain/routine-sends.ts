import type { RoutineChainEvent } from "@rakazo/contracts";
import { RoutineChainEventSchema } from "@rakazo/contracts";
import { readableJsonText } from "@rakazo/core";
import type { Prisma } from "@rakazo/db";
import { appendEventInTransaction, createThreadMessageInTransaction } from "@rakazo/db";
import { getLogger } from "@rakazo/logging";
import { sendBotEmailCore } from "../../providers/mail/bot/index.js";
import type { ExecutorDeps } from "../../runs/executor/executor-deps.js";
import { notifyRun } from "../../runs/lifecycle/run-notifications.js";
import { routineHomeThreadId } from "../routine-thread.js";

export type RoutineChainDeps = Pick<
  ExecutorDeps,
  "prisma" | "jobs" | "events" | "notifications" | "email" | "inboundEmailDomain"
>;

type Tx = Prisma.TransactionClient;
type SendTo = "chat" | "email_owner" | "email_sender" | "notify";
type ChainRef = { id: string; spaceId: string; routineId: string; userId: string; botId: string };

/** Where a send goes, in a few words, as a test's preview names it. */
export function sendDestination(to: SendTo, event: RoutineChainEvent): string {
  if (to === "chat") return "your chat";
  if (to === "notify") return "a push to you";
  if (to === "email_owner") return "your email";
  return event.email?.from ?? "the sender's email";
}

/** What a send in a test run would have done. */
export function wouldSendText(to: SendTo, event: RoutineChainEvent): string {
  if (to === "chat") return "Would post in your chat";
  if (to === "notify") return "Would notify you";
  if (to === "email_owner") return "Would email you";
  return `Would email ${event.email?.from ?? "the sender"}`;
}

/**
 * Posts a send's text in the routine's chat, in the caller's transaction; null when the chat is
 * gone. The caller notifies the thread after commit.
 */
export async function postInRoutineChat(
  tx: Tx,
  chain: ChainRef,
  text: string,
): Promise<{ threadId: string; seq: number; echo?: true } | null> {
  const routine = await tx.routine.findUnique({
    where: { id: chain.routineId },
    select: { threadId: true, memberUserId: true },
  });
  const threadId = routine
    ? await routineHomeThreadId(
        tx,
        {
          threadId: routine.threadId,
          spaceId: chain.spaceId,
          userId: chain.userId,
          memberUserId: routine.memberUserId,
        },
        chain.botId,
      )
    : null;
  if (!threadId) return null;
  // A step's result may be a tool's raw JSON; the chat shows it as lines a person reads.
  const shown = readableJsonText(text) || "Done.";
  // The routine's bot already replied in this chat with the same words: posting them again
  // would show its answer twice.
  const last = await tx.message.findFirst({
    where: { threadId },
    orderBy: { seq: "desc" },
    select: { role: true, botId: true, seq: true, blocks: true },
  });
  if (
    last?.role === "bot" &&
    last.botId === chain.botId &&
    messageText(last.blocks) === shown.trim()
  )
    return { threadId, seq: last.seq, echo: true };
  const blocks = [{ kind: "text" as const, text: shown }];
  const message = await createThreadMessageInTransaction(tx, {
    threadId,
    role: "bot",
    botId: chain.botId,
    blocks,
  });
  const event = await appendEventInTransaction(tx, {
    spaceId: chain.spaceId,
    threadId,
    botId: chain.botId,
    type: "thread.message.created",
    payload: { messageId: message.id, role: "bot", blocks },
  });
  return { threadId, seq: event.seq };
}

/**
 * Notifies the routine's owner: a send's text, or with `help` that a step waits for their
 * answer, as an approval does. True when a notice was handed over; a failure is logged, never
 * thrown.
 */
export async function notifyChainOwner(
  deps: RoutineChainDeps,
  chainRunId: string,
  text: string,
  title?: string,
  kind: "completion" | "help" = "completion",
): Promise<boolean> {
  const chain = await deps.prisma.routineChainRun.findUnique({
    where: { id: chainRunId },
    select: {
      spaceId: true,
      userId: true,
      botId: true,
      routineId: true,
      routine: { select: { name: true, threadId: true, memberUserId: true } },
    },
  });
  if (!chain) return false;
  const threadId = await routineHomeThreadId(
    deps.prisma,
    { ...chain.routine, spaceId: chain.spaceId, userId: chain.userId },
    chain.botId,
  );
  if (!threadId) return false;
  return notifyRun(
    deps,
    { ...chain, threadId, trigger: "routine" },
    {
      kind,
      title:
        title || (kind === "help" ? `${chain.routine.name} needs your answer` : chain.routine.name),
      body: text.slice(0, 280) || "Done",
      botId: chain.botId,
      threadId,
    },
  ).catch((error) => {
    getLogger().error("routine notify step", error);
    return false;
  });
}

/**
 * Emails a send's text from the routine's bot to its owner or to whoever mailed the routine. The
 * key makes a repeat after a crash a no-op at the mail provider.
 */
export async function emailFromRoutine(
  deps: RoutineChainDeps,
  chainRunId: string,
  send: { to: "email_owner" | "email_sender"; title?: string; text: string; key: string },
): Promise<{ ok: true; to: string; unconfirmed?: true } | { ok: false; message: string }> {
  const chain = await deps.prisma.routineChainRun.findUnique({
    where: { id: chainRunId },
    select: {
      spaceId: true,
      userId: true,
      startEvent: true,
      botId: true,
      routine: { select: { name: true } },
    },
  });
  if (!chain) return { ok: false, message: "The run is gone" };
  const event = RoutineChainEventSchema.parse(chain.startEvent);
  const [bot, owner] = await Promise.all([
    deps.prisma.bot.findFirst({
      where: { id: chain.botId, spaceId: chain.spaceId },
      select: { id: true, spaceId: true, userId: true, name: true },
    }),
    deps.prisma.user.findUnique({ where: { id: chain.userId }, select: { email: true } }),
  ]);
  const to = send.to === "email_sender" ? event.email?.from : owner?.email;
  if (!bot || !to) return { ok: false, message: "There is nobody to email" };
  const reply = send.to === "email_sender" ? event.email : undefined;
  const outcome = await sendBotEmailCore(
    { prisma: deps.prisma, email: deps.email, inboundEmailDomain: deps.inboundEmailDomain },
    {
      actor: { spaceId: chain.spaceId, userId: chain.userId },
      bot,
      to: [to],
      subject: reply ? `Re: ${reply.subject}` : send.title || chain.routine.name,
      text: send.text || "Done.",
      ...(reply?.botEmailMessageId ? { inReplyToMessageId: reply.botEmailMessageId } : {}),
      idempotencyKey: send.key,
    },
  );
  // An earlier attempt under the same key saved the email and then stopped, before or after
  // handing it to the mail provider. Sending again could mail it twice, so it is not sent again,
  // and the step says it is unconfirmed.
  if (!outcome.ok && outcome.code === "interrupted") return { ok: true, to, unconfirmed: true };
  return outcome.ok ? { ok: true, to } : { ok: false, message: outcome.message };
}

/** What a send records once its email was handed over, or may have been. */
export function emailedText(sent: { to: string; unconfirmed?: true }): string {
  return sent.unconfirmed
    ? `Maybe emailed ${sent.to}: an earlier try stopped midway, so it was not sent again`
    : `Emailed ${sent.to}`;
}

/** The text blocks of a stored message, joined as the chat shows them. */
function messageText(blocks: unknown): string {
  if (!Array.isArray(blocks)) return "";
  return blocks
    .flatMap((block) =>
      block && typeof block === "object" && (block as { kind?: unknown }).kind === "text"
        ? [String((block as { text?: unknown }).text ?? "")]
        : [],
    )
    .join("\n\n")
    .trim();
}
