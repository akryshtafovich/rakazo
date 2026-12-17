import * as z from "zod";
import { Id, ThinkingLevelSchema } from "../ids.js";

/** Steps a chain holds across all its branches, and how deep conditions may nest. */
const ROUTINE_STEPS_MAX = 30;
const ROUTINE_CONDITION_DEPTH_MAX = 3;
export const ROUTINE_STEP_TEXT_MAX_LENGTH = 8_000;
const ROUTINE_STEP_QUESTION_MAX_LENGTH = 500;
export const ROUTINE_CHAIN_RUNS_PAGE_SIZE = 20;

const StepId = z.string().trim().min(1).max(40);

const RoutineBotStepSchema = z.object({
  id: StepId,
  kind: z.literal("bot"),
  botId: Id,
  /** Capped by `RoutineStepsSchema` on save: a routine from before steps may hold a longer prompt. */
  instruction: z.string(),
  /** Null runs the step on its bot's model. */
  modelProvider: z.string().trim().min(1).max(80).nullable().default(null),
  modelId: z.string().trim().min(1).max(200).nullable().default(null),
  thinkingLevel: ThinkingLevelSchema.nullable().default(null),
});

/**
 * One call of one of its bot's tools, without the model. String arguments may hold
 * `{{previous}}` (the latest result before the step, or a field of it as `{{previous.path}}`)
 * and `{{start}}` (what started the run). An empty tool is a draft the routine cannot publish.
 */
const RoutineToolStepSchema = z.object({
  id: StepId,
  kind: z.literal("tool"),
  botId: Id,
  tool: z.string().trim().max(200),
  args: z.record(z.string(), z.json()).default({}),
});

const RoutineAskStepSchema = z.object({
  id: StepId,
  kind: z.literal("ask"),
  question: z.string().trim().min(1).max(ROUTINE_STEP_QUESTION_MAX_LENGTH),
});

/** Where a send step delivers the result of the last bot step. */
const RoutineSendTargetSchema = z.enum(["chat", "email_owner", "email_sender", "notify"]);

const RoutineSendStepSchema = z.object({
  id: StepId,
  kind: z.literal("send"),
  to: RoutineSendTargetSchema,
});

export type RoutineBotStep = z.infer<typeof RoutineBotStepSchema>;
export type RoutineToolStep = z.infer<typeof RoutineToolStepSchema>;
type RoutineAskStep = z.infer<typeof RoutineAskStepSchema>;
export type RoutineSendStep = z.infer<typeof RoutineSendStepSchema>;
export type RoutineConditionStep = {
  id: string;
  kind: "condition";
  question: string;
  yes: RoutineStep[];
  no: RoutineStep[];
  /** A branch marked here ends the run instead of continuing after the condition. */
  yesEnds: boolean;
  noEnds: boolean;
};
export type RoutineStep =
  | RoutineBotStep
  | RoutineToolStep
  | RoutineConditionStep
  | RoutineAskStep
  | RoutineSendStep;

const RoutineConditionStepSchema: z.ZodType<RoutineConditionStep> = z.lazy(() =>
  z.object({
    id: StepId,
    kind: z.literal("condition"),
    question: z.string().max(ROUTINE_STEP_QUESTION_MAX_LENGTH),
    yes: z.array(RoutineStepSchema),
    no: z.array(RoutineStepSchema),
    yesEnds: z.boolean().default(false),
    noEnds: z.boolean().default(false),
  }),
) as z.ZodType<RoutineConditionStep>;

export const RoutineStepSchema: z.ZodType<RoutineStep> = z.lazy(() =>
  z.union([
    RoutineBotStepSchema,
    RoutineToolStepSchema,
    RoutineConditionStepSchema,
    RoutineAskStepSchema,
    RoutineSendStepSchema,
  ]),
) as z.ZodType<RoutineStep>;

/** A chain's shape. What depends on the server (whose bots, how it starts) is checked there. */
export const RoutineStepsSchema = z
  .array(RoutineStepSchema)
  .min(1)
  .superRefine((steps, ctx) => {
    let count = 0;
    const ids = new Set<string>();
    const visit = (list: RoutineStep[], depth: number) => {
      for (const step of list) {
        count += 1;
        if (ids.has(step.id))
          ctx.addIssue({ code: "custom", message: `Two steps share the id ${step.id}` });
        ids.add(step.id);
        if (step.kind === "bot" && step.instruction.length > ROUTINE_STEP_TEXT_MAX_LENGTH)
          ctx.addIssue({
            code: "custom",
            message: `A step's instruction holds at most ${ROUTINE_STEP_TEXT_MAX_LENGTH} characters`,
          });
        if (step.kind === "tool" && JSON.stringify(step.args).length > ROUTINE_STEP_TEXT_MAX_LENGTH)
          ctx.addIssue({
            code: "custom",
            message: `A step's arguments hold at most ${ROUTINE_STEP_TEXT_MAX_LENGTH} characters`,
          });
        if (step.kind !== "condition") continue;
        if (depth >= ROUTINE_CONDITION_DEPTH_MAX)
          ctx.addIssue({
            code: "custom",
            message: `Conditions nest at most ${ROUTINE_CONDITION_DEPTH_MAX} deep`,
          });
        visit(step.yes, depth + 1);
        visit(step.no, depth + 1);
      }
    };
    visit(steps, 0);
    if (count > ROUTINE_STEPS_MAX)
      ctx.addIssue({
        code: "custom",
        message: `A routine holds at most ${ROUTINE_STEPS_MAX} steps`,
      });
  });

/** What a step records in a run. */
const RoutineStepStatusSchema = z.enum([
  "pending",
  "running",
  "done",
  "skipped",
  "waiting",
  "declined",
  "failed",
]);

export const RoutineStepStateSchema = z.object({
  status: RoutineStepStatusSchema,
  /** The step's result, a condition's Yes or No, or what a send step did or would do. */
  result: z.string().optional(),
  /** A condition's one-line reason, or why the step failed. */
  reason: z.string().optional(),
  runId: z.string().optional(),
  startedAt: z.string().optional(),
  endedAt: z.string().optional(),
});
export type RoutineStepState = z.infer<typeof RoutineStepStateSchema>;
export type RoutineStepStates = Record<string, RoutineStepState>;

const RoutineChainRunStatusSchema = z.enum([
  "running",
  "waiting",
  "completed",
  "failed",
  "stopped",
  "declined",
]);
export type RoutineChainRunStatus = z.infer<typeof RoutineChainRunStatusSchema>;

/** What started a run, as the steps and the owner see it. */
export const RoutineChainEventSchema = z.object({
  kind: z.enum(["schedule", "webhook", "git", "email", "chat", "watch", "test", "manual"]),
  /** Plain text of the event the bot steps read. */
  text: z.string(),
  /** Set when mail started the run: whom a reply goes to and which message it answers. */
  email: z
    .object({
      from: z.string(),
      subject: z.string(),
      messageId: z.string().optional(),
      botEmailMessageId: z.string().optional(),
    })
    .optional(),
});
export type RoutineChainEvent = z.infer<typeof RoutineChainEventSchema>;

export const RoutineChainRunSchema = z.object({
  id: Id,
  routineId: Id,
  version: z.number().int(),
  status: RoutineChainRunStatusSchema,
  test: z.boolean(),
  steps: z.array(RoutineStepSchema),
  state: z.record(z.string(), RoutineStepStateSchema),
  event: RoutineChainEventSchema,
  /** The ask-me step the run waits on, with the result the owner approves. */
  waiting: z.object({ stepId: z.string(), question: z.string(), result: z.string() }).nullable(),
  createdAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type RoutineChainRun = z.infer<typeof RoutineChainRunSchema>;
