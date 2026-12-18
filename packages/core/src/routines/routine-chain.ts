import type {
  RoutineBotStep,
  RoutineConditionStep,
  RoutineStep,
  RoutineStepState,
  RoutineStepStates,
  RoutineToolStep,
} from "@rakazo/contracts";

/** The step id a routine from before steps reads with, so its runs and history stay stable. */
const LEGACY_ROUTINE_STEP_ID = "prompt";

/** A routine from before steps, read as the chain it always was: its bot runs the prompt. */
export function legacyRoutineChain(routine: {
  botId: string;
  prompt: string;
  modelProvider: string | null;
  modelId: string | null;
  thinkingLevel: RoutineBotStep["thinkingLevel"];
  notify: boolean;
}): RoutineStep[] {
  const steps: RoutineStep[] = [
    {
      id: LEGACY_ROUTINE_STEP_ID,
      kind: "bot",
      botId: routine.botId,
      instruction: routine.prompt,
      modelProvider: routine.modelProvider,
      modelId: routine.modelId,
      thinkingLevel: routine.thinkingLevel,
    },
    { id: "chat", kind: "send", to: "chat" },
  ];
  if (routine.notify) steps.push({ id: "notify", kind: "send", to: "notify" });
  return steps;
}

/** Every step in the order a reader meets it, branches included. */
export function allRoutineSteps(steps: readonly RoutineStep[]): RoutineStep[] {
  return steps.flatMap((step) =>
    step.kind === "condition"
      ? [step, ...allRoutineSteps(step.yes), ...allRoutineSteps(step.no)]
      : [step],
  );
}

export function findRoutineStep(steps: readonly RoutineStep[], id: string) {
  return allRoutineSteps(steps).find((step) => step.id === id);
}

type RoutineChainIssue = {
  stepId: string;
  /** `bot` is the one a draft may not hold; the rest only stop it from going live or a test. */
  code: "instruction" | "tool" | "bot" | "question" | "ask_first" | "email_sender";
  message: string;
};

/**
 * What stops a chain from running, beyond its shape: which bots the owner may use and how the
 * routine starts are the server's to know.
 */
export function routineChainIssues(
  steps: readonly RoutineStep[],
  context: { usableBotIds: ReadonlySet<string>; startsFromEmail: boolean },
): RoutineChainIssue[] {
  const issues: RoutineChainIssue[] = [];
  const visit = (list: readonly RoutineStep[], botBefore: boolean): boolean => {
    let seenBot = botBefore;
    for (const step of list) {
      if (step.kind === "bot") {
        if (!step.instruction.trim())
          issues.push({
            stepId: step.id,
            code: "instruction",
            message: "Say what this step should do",
          });
        if (!context.usableBotIds.has(step.botId))
          issues.push({ stepId: step.id, code: "bot", message: "This bot is not one you can use" });
        seenBot = true;
      } else if (step.kind === "tool") {
        if (!step.tool)
          issues.push({ stepId: step.id, code: "tool", message: "Pick the tool this step uses" });
        if (!context.usableBotIds.has(step.botId))
          issues.push({ stepId: step.id, code: "bot", message: "This bot is not one you can use" });
        seenBot = true;
      } else if (step.kind === "condition") {
        if (!step.question.trim())
          issues.push({
            stepId: step.id,
            code: "question",
            message: "Say what this condition checks",
          });
        const yes = visit(step.yes, seenBot);
        const no = visit(step.no, seenBot);
        seenBot = seenBot || (yes && no);
      } else if (step.kind === "ask") {
        if (!seenBot)
          issues.push({
            stepId: step.id,
            code: "ask_first",
            message: "Put a bot step before this, so there is something to approve",
          });
      } else if (step.to === "email_sender" && !context.startsFromEmail) {
        issues.push({
          stepId: step.id,
          code: "email_sender",
          message: "Only a routine that starts from email can reply to the sender",
        });
      }
    }
    return seenBot;
  };
  visit(steps, false);
  return issues;
}

type RoutineChainNext =
  /** Start this step: a bot step or condition gets a run, an ask-me waits, a send delivers. */
  | { kind: "start"; step: RoutineStep }
  /** A step is still working or waiting for the owner; nothing to do. */
  | { kind: "busy"; stepId: string }
  | { kind: "completed" }
  | { kind: "failed"; stepId: string }
  | { kind: "declined"; stepId: string };

type Walk = RoutineChainNext | "continue" | "end";

const statusOf = (states: RoutineStepStates, id: string) => states[id]?.status ?? "pending";

/**
 * Where a run stands, read from its recorded step states alone: the first step not finished
 * decides. A condition's branch runs, then the chain continues after the condition unless that
 * branch is marked to end the run.
 */
export function nextRoutineStep(
  steps: readonly RoutineStep[],
  states: RoutineStepStates,
): RoutineChainNext {
  const walk = (list: readonly RoutineStep[]): Walk => {
    for (const step of list) {
      const status = statusOf(states, step.id);
      if (status === "pending") return { kind: "start", step };
      if (status === "running" || status === "waiting") return { kind: "busy", stepId: step.id };
      if (status === "failed") return { kind: "failed", stepId: step.id };
      if (status === "declined") return { kind: "declined", stepId: step.id };
      if (status === "skipped" || step.kind !== "condition") continue;
      const yes = conditionAnswer(states[step.id]) === true;
      const branch = walk(yes ? step.yes : step.no);
      if (branch !== "continue") return branch;
      if (yes ? step.yesEnds : step.noEnds) return "end";
    }
    return "continue";
  };
  const result = walk(steps);
  return result === "continue" || result === "end" ? { kind: "completed" } : result;
}

/** Yes or No from a condition's recorded result; null when it has none yet. */
export function conditionAnswer(state: RoutineStepState | undefined): boolean | null {
  if (state?.status !== "done") return null;
  return state.result === "Yes";
}

/** The steps a settled condition will not run, so the run records them as skipped. */
export function untakenBranchSteps(step: RoutineConditionStep, yes: boolean): RoutineStep[] {
  return allRoutineSteps(yes ? step.no : step.yes);
}

/**
 * Reads a condition's answer: the first word says Yes or No, the rest is the reason. Anything
 * else is no answer, and the step fails rather than guess.
 */
export function parseConditionAnswer(text: string): { yes: boolean; reason: string } | null {
  const match = /^\W*(yes|no)\b[\s.,:;!-]*([\s\S]*)$/i.exec(text.trim());
  const [, answer = "", rest = ""] = match ?? [];
  if (!answer) return null;
  return { yes: answer.toLowerCase() === "yes", reason: rest.trim().split("\n")[0] ?? "" };
}

/**
 * The results a step builds on, in the order they were made: every finished bot or tool step
 * before it on the path this run took, with the owner's edit where an ask-me step approved one.
 */
export function earlierRoutineResults(
  steps: readonly RoutineStep[],
  states: RoutineStepStates,
  beforeStepId: string,
): { step: RoutineBotStep | RoutineToolStep; result: string }[] {
  const results: { step: RoutineBotStep | RoutineToolStep; result: string }[] = [];
  const walk = (list: readonly RoutineStep[]): boolean => {
    for (const step of list) {
      if (step.id === beforeStepId) return true;
      const state = states[step.id];
      if (state?.status !== "done") continue;
      if (step.kind === "bot" || step.kind === "tool")
        results.push({ step, result: state.result ?? "" });
      else if (step.kind === "ask" && state.result !== undefined) {
        const last = results.at(-1);
        if (last) results[results.length - 1] = { step: last.step, result: state.result };
      } else if (step.kind === "condition") {
        const yes = conditionAnswer(state) === true;
        if (walk(yes ? step.yes : step.no)) return true;
      }
    }
    return false;
  };
  walk(steps);
  return results;
}

/** What a send step delivers or an ask-me step shows: the latest result before it. */
export function routineResultBefore(
  steps: readonly RoutineStep[],
  states: RoutineStepStates,
  stepId: string,
): string {
  return earlierRoutineResults(steps, states, stepId).at(-1)?.result ?? "";
}

const TEMPLATE = /\{\{\s*(previous|start)((?:\.[\w-]+)*)\s*\}\}/g;

/** A field of a result that holds JSON, by a dotted path; the text itself when there is no path. */
function templateField(text: string, path: string): unknown {
  if (!path) return text;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  for (const key of path.slice(1).split(".")) {
    if (value === null || typeof value !== "object") return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

const asText = (value: unknown) =>
  value === undefined || value === null
    ? ""
    : typeof value === "string"
      ? value
      : JSON.stringify(value);

type TemplateSource = "previous" | "start";

/**
 * A tool step's arguments with `{{previous}}`, `{{previous.path}}` and `{{start}}` filled in
 * every string, however deep. A string that is only one placeholder keeps the field's own type,
 * so a number or a list reaches the tool as one.
 */
export function fillRoutineTemplates(
  value: unknown,
  sources: Record<TemplateSource, string>,
): unknown {
  if (typeof value === "string") {
    const only = new RegExp(`^${TEMPLATE.source}$`).exec(value.trim());
    if (only) {
      const field = templateField(sources[only[1] as TemplateSource], only[2] ?? "");
      return field === undefined || field === null ? "" : field;
    }
    return value.replace(TEMPLATE, (_match, source: TemplateSource, path: string) =>
      asText(templateField(sources[source], path)),
    );
  }
  if (Array.isArray(value)) return value.map((item) => fillRoutineTemplates(item, sources));
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, fillRoutineTemplates(item, sources)]),
    );
  return value;
}
