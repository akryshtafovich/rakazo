import { useLingui } from "@lingui/react/macro";
import type { RoutineSendStep, RoutineStep, RoutineStepState } from "@rakazo/contracts";
import { BotAvatar, cn } from "@rakazo/ui-web";
import type { LucideIcon } from "lucide-react";
import { CircleHelp, Send, Split } from "lucide-react";
import type { useSpaceBots } from "./routines-data";

export type SpaceBot = ReturnType<typeof useSpaceBots>["bots"][number];

const KIND_ICON: Record<Exclude<RoutineStep["kind"], "bot">, LucideIcon> = {
  condition: Split,
  ask: CircleHelp,
  send: Send,
};

/** A square mark for a step: the bot's face, or the kind's icon. */
export function StepMark({
  step,
  bot,
  size = 28,
  inverted = false,
}: {
  step: Pick<RoutineStep, "kind"> & { botId?: string };
  bot: SpaceBot | undefined;
  size?: number;
  /** Drawn on an inverted surface, where the ask mark keeps the plain look to stay visible. */
  inverted?: boolean;
}) {
  if (step.kind === "bot")
    return bot ? (
      <BotAvatar color={bot.color} avatarSet={bot.avatarSet} identity={bot.id} size={size} />
    ) : (
      <span
        aria-hidden="true"
        className="rounded-full bg-muted"
        style={{ width: size, height: size }}
      />
    );
  const Icon = KIND_ICON[step.kind];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-[9px]",
        step.kind === "ask" && !inverted
          ? "bg-foreground text-background"
          : "bg-muted text-foreground",
      )}
      style={{ width: size, height: size }}
    >
      <Icon className="size-4" strokeWidth={1.75} />
    </span>
  );
}

export function useStepWords() {
  const { t } = useLingui();
  const sendTarget = (to: RoutineSendStep["to"]) =>
    ({
      chat: t`Post in my chat`,
      email_owner: t`Email me`,
      email_sender: t`Reply to the sender`,
      notify: t`Notify me`,
    })[to];
  return {
    sendTarget,
    kindName: (step: RoutineStep, bot: SpaceBot | undefined) =>
      step.kind === "bot"
        ? (bot?.name ?? t`A bot you cannot use`)
        : step.kind === "condition"
          ? t`If`
          : step.kind === "ask"
            ? t`Ask me`
            : t`Send`,
    /** What the step does, or what to fill in when it says nothing yet. */
    text: (step: RoutineStep): { text: string; empty: boolean } => {
      if (step.kind === "bot")
        return step.instruction.trim()
          ? { text: step.instruction, empty: false }
          : { text: t`Say what this step should do`, empty: true };
      if (step.kind === "send") return { text: sendTarget(step.to), empty: false };
      return step.question.trim()
        ? { text: step.question, empty: false }
        : { text: t`Say what this condition checks`, empty: true };
    },
    state: (state: RoutineStepState | undefined) => {
      if (!state) return null;
      switch (state.status) {
        case "running":
          return { tone: "muted" as const, text: t`Working…` };
        case "waiting":
          return { tone: "wait" as const, text: t`Waiting for your answer` };
        case "done":
          return { tone: "ok" as const, text: state.result ?? t`Done` };
        case "skipped":
          return { tone: "muted" as const, text: t`Skipped` };
        case "declined":
          return { tone: "muted" as const, text: t`You said no` };
        case "failed":
          return { tone: "fail" as const, text: state.reason ?? t`Failed` };
        default:
          return null;
      }
    },
  };
}
