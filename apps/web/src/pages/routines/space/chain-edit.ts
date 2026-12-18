import type { RoutineStep } from "@rakazo/contracts";

export type StepKind = RoutineStep["kind"];

/** A place between steps: in the top chain, or in one branch of a condition. */
export type Slot = { conditionId: string | null; branch: "yes" | "no" | null; index: number };

function newStepId(): string {
  return `s${Math.random().toString(36).slice(2, 10)}`;
}

export function blankStep(kind: StepKind, botId: string, id = newStepId()): RoutineStep {
  if (kind === "bot")
    return {
      id,
      kind,
      botId,
      instruction: "",
      modelProvider: null,
      modelId: null,
      thinkingLevel: null,
    };
  if (kind === "tool") return { id, kind, botId, tool: "", args: {} };
  if (kind === "condition")
    return { id, kind, question: "", yes: [], no: [], yesEnds: false, noEnds: false };
  if (kind === "ask") return { id, kind, question: "Does this look right?" };
  return { id, kind, to: "chat" };
}

/** Applies `change` to the list the slot or step lives in, wherever it is in the tree. */
function mapLists(
  steps: readonly RoutineStep[],
  conditionId: string | null,
  branch: "yes" | "no" | null,
  change: (list: RoutineStep[]) => RoutineStep[],
): RoutineStep[] {
  if (conditionId === null) return change([...steps]);
  return steps.map((step) => {
    if (step.kind !== "condition") return step;
    if (step.id === conditionId && branch) return { ...step, [branch]: change([...step[branch]]) };
    return {
      ...step,
      yes: mapLists(step.yes, conditionId, branch, change),
      no: mapLists(step.no, conditionId, branch, change),
    };
  });
}

export function insertStep(steps: readonly RoutineStep[], slot: Slot, step: RoutineStep) {
  return mapLists(steps, slot.conditionId, slot.branch, (list) => {
    list.splice(Math.min(slot.index, list.length), 0, step);
    return list;
  });
}

export function removeStep(steps: readonly RoutineStep[], id: string): RoutineStep[] {
  return steps.flatMap<RoutineStep>((step) => {
    if (step.id === id) return [];
    if (step.kind !== "condition") return [step];
    return [{ ...step, yes: removeStep(step.yes, id), no: removeStep(step.no, id) }];
  });
}

export function updateStep(
  steps: readonly RoutineStep[],
  id: string,
  update: (step: RoutineStep) => RoutineStep,
): RoutineStep[] {
  return steps.map((step) => {
    if (step.id === id) return update(step);
    if (step.kind !== "condition") return step;
    return { ...step, yes: updateStep(step.yes, id, update), no: updateStep(step.no, id, update) };
  });
}

/** The bot whose step comes last before the end of the top chain, to seed the next bot step. */
export function lastBotId(steps: readonly RoutineStep[], fallback: string): string {
  for (let index = steps.length - 1; index >= 0; index -= 1) {
    const step = steps[index];
    if (step?.kind === "bot" || step?.kind === "tool") return step.botId;
  }
  return fallback;
}
