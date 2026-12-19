import { useLingui } from "@lingui/react/macro";
import type { RoutineNode, RoutineNodeKind } from "@rakazo/contracts";
import type { LucideIcon } from "lucide-react";
import { CircleHelp, Clock, Send, Sparkles, Split, Zap } from "lucide-react";
import type { JoinRefusal } from "./canvas-edit";

export const KIND_ICON: Record<RoutineNodeKind, LucideIcon> = {
  start: Clock,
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
    /** What adding a step of each kind does, as the add-step menu offers it. */
    verb: (kind: Exclude<RoutineNodeKind, "start" | "action">) =>
      ({
        bot: t`Ask a bot to do something`,
        ask: t`Ask me to approve`,
        condition: t`Branch on a condition`,
        send: t`Send a message`,
      })[kind],
    sendTarget: (to: SendTo) =>
      ({
        chat: t`Post in my chat`,
        notify: t`Push notification`,
        email_owner: t`Email me`,
        email_sender: t`Reply to the sender`,
      })[to],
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
