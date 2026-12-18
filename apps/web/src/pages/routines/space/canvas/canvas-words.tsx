import { useLingui } from "@lingui/react/macro";
import type { RoutineNode, RoutineNodeKind, RoutineNodeStatus } from "@rakazo/contracts";
import type { LucideIcon } from "lucide-react";
import { CircleHelp, Play, Send, Sparkles, Split, Zap } from "lucide-react";
import type { JoinRefusal } from "./canvas-edit";

export const KIND_ICON: Record<RoutineNodeKind, LucideIcon> = {
  start: Play,
  bot: Sparkles,
  action: Zap,
  condition: Split,
  ask: CircleHelp,
  send: Send,
};

type SendTo = Extract<RoutineNode, { kind: "send" }>["to"];

export function useCanvasWords() {
  const { t } = useLingui();
  return {
    kind: (kind: RoutineNodeKind) =>
      ({
        start: t`Start`,
        bot: t`Bot`,
        action: t`Action`,
        condition: t`Condition`,
        ask: t`Ask me`,
        send: t`Send`,
      })[kind],
    sendTarget: (to: SendTo) =>
      ({
        chat: t`Post in my chat`,
        email_owner: t`Email me`,
        email_sender: t`Reply to the sender`,
        notify: t`Notify me`,
      })[to],
    status: (status: RoutineNodeStatus) =>
      ({
        pending: t`Not started`,
        running: t`Working…`,
        waiting: t`Waiting for you`,
        done: t`Done`,
        skipped: t`Skipped`,
        blocked: t`Not reached`,
        failed: t`Failed`,
        declined: t`You said no`,
        cancelled: t`Stopped`,
      })[status],
    refusal: (refusal: JoinRefusal) =>
      ({
        "into-start": t`Nothing can lead into Start`,
        loop: t`That line would make a loop`,
        "port-taken": t`Yes and No each lead to one step`,
        "wrong-port": t`That line cannot be drawn`,
        twice: t`These steps are already joined`,
      })[refusal],
  };
}
