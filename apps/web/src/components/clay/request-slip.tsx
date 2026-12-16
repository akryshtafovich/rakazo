import { t } from "@lingui/core/macro";
import type { MessageBlock } from "@rakazo/contracts";
import {
  inlineCustomAskAnswer,
  isApprovalAccepted,
  isApprovalAskBlock,
  isSecretAskBlock,
  isSettledApprovalBlock,
  plainTextFromMarkdown,
  resolveAskChoice,
} from "@rakazo/core";
import { Collapsible, CollapsibleContent, CollapsibleTrigger, clayVars } from "@rakazo/ui-web";
import { Check, ChevronRight, X } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import type { BotLook } from "./bot-face";
import { BotFace } from "./bot-face";
import { isOpenRequest } from "./chat-stage";
import { PaperContext } from "./paper-context";
import "./chat-clay.css";

const HELD_SIZE = 78;
/** A longer question reads as text, not as the title of the slip. */
const TITLE_MAX_LENGTH = 90;

/**
 * Everything a bot asks for, whatever card it comes as. Open, it is a sheet of paper, held up by
 * the bot when it is the one to look at; answered, it folds to one line that opens again.
 */
export function RequestSlip({
  block,
  bot,
  canAnswer,
  held,
  answerIsSeparate,
  children,
}: {
  block: MessageBlock;
  bot: BotLook;
  canAnswer: boolean;
  held: boolean;
  /** The answer is the person's own next message, so the line leaves it out. */
  answerIsSeparate?: boolean;
  children: ReactNode;
}) {
  const open = isOpenRequest(block, canAnswer);
  const settled = settledRequest(block, answerIsSeparate);
  if (settled) return <SettledSlip {...settled}>{children}</SettledSlip>;
  // One tree for every open state, so a half-written answer survives a newer request.
  return (
    <div
      data-held={held || undefined}
      data-titled={requestText(block).length <= TITLE_MAX_LENGTH || undefined}
      className={held ? "chat-slip clay-held" : "chat-slip"}
      style={
        held
          ? ({
              ...clayVars(bot.color, bot.id),
              "--clay-size": `${HELD_SIZE}px`,
            } as CSSProperties)
          : undefined
      }
    >
      {held ? <BotFace bot={bot} size={HELD_SIZE} /> : null}
      <div className="clay-held-body">
        <PaperContext value={open}>{children}</PaperContext>
      </div>
    </div>
  );
}

function SettledSlip({
  title,
  status,
  accepted,
  children,
}: {
  title: string;
  status?: string;
  accepted: boolean;
  children: ReactNode;
}) {
  const Icon = accepted ? Check : X;
  return (
    <Collapsible data-testid="settled-request" className="min-w-0 max-w-full">
      <CollapsibleTrigger className="group flex min-h-7 max-w-full cursor-pointer items-center gap-2 rounded-md py-0.5 pe-1.5 text-start text-body-sm text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
        <Icon
          aria-hidden
          className={accepted ? "size-3.5 shrink-0 text-success" : "size-3.5 shrink-0"}
        />
        <span dir="auto" className="min-w-0 truncate font-medium">
          {title}
        </span>
        {status ? (
          <span dir="auto" className="max-w-[50%] shrink-0 truncate">
            {status}
          </span>
        ) : null}
        <ChevronRight
          aria-hidden
          className="size-3.5 shrink-0 transition-transform duration-150 group-data-panel-open:rotate-90 motion-reduce:transition-none rtl:rotate-180 rtl:group-data-panel-open:rotate-90"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-1.5">{children}</CollapsibleContent>
    </Collapsible>
  );
}

function requestText(block: MessageBlock): string {
  switch (block.kind) {
    case "ask":
      return plainTextFromMarkdown(block.text);
    case "choice":
      return block.question;
    case "tool_question":
      return block.question.message;
    default:
      return "";
  }
}

/** The line an answered request folds to. Approvals and undo notices already draw their own. */
function settledRequest(
  block: MessageBlock,
  answerIsSeparate?: boolean,
): { title: string; status?: string; accepted: boolean } | undefined {
  const title = requestText(block);
  if (block.kind === "choice" && block.answerId && block.answerId !== "_dismissed") {
    const status = block.options.find((option) => option.id === block.answerId)?.label;
    return { title, status, accepted: true };
  }
  if (block.kind === "app_connect" && block.status === "connected")
    return { title: block.name, status: t`Connected`, accepted: true };
  if (block.kind === "mcp_approval" && block.status === "connected")
    return { title: block.name, status: t`Connected`, accepted: true };
  if (block.kind === "mcp_approval" && block.status === "dismissed")
    return { title: block.name, status: t`Dismissed`, accepted: false };
  if (block.kind === "tool_question" && block.status !== "pending")
    return {
      title,
      status:
        block.status === "accepted"
          ? t`Sent`
          : block.status === "declined"
            ? t`Declined`
            : t`Expired`,
      accepted: block.status === "accepted",
    };
  if (block.kind !== "ask" || block.status !== "answered") return undefined;
  if (block.instructionUpdate?.undoVersionId || block.settingsUpdate) return undefined;
  if (isSettledApprovalBlock(block)) return undefined;
  if (block.expired) return { title, status: t`Expired`, accepted: false };
  if (isSecretAskBlock(block)) {
    if (block.dismissed) return { title, status: t`Dismissed`, accepted: false };
    const sent = block.remembered === false || block.oneTimeCode;
    return { title, status: sent ? t`Sent` : t`Saved`, accepted: true };
  }
  if (block.outgoingDraft) {
    const discarded = block.answer === "deny";
    const { values } = block.outgoingDraft;
    return {
      title: values.kind === "email" && values.subject ? values.subject : title,
      status: discarded ? t`Discarded` : t`Approved`,
      accepted: !discarded,
    };
  }
  if (isApprovalAskBlock(block)) {
    const accepted = isApprovalAccepted(block, block.answer);
    return { title, status: accepted ? t`Approved` : t`Denied`, accepted };
  }
  const answer = block.answer ?? "";
  const chosen = resolveAskChoice(answer, block.actions)?.label;
  if (chosen) return { title, status: chosen, accepted: true };
  if (answer === "approved") return { title, status: t`Sent`, accepted: true };
  return {
    title,
    status: block.actions?.length
      ? (inlineCustomAskAnswer(answer, block.actions, answerIsSeparate) ?? t`Answered`)
      : answerIsSeparate || !answer
        ? t`Answered`
        : answer,
    accepted: true,
  };
}
