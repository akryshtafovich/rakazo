import { oc } from "@orpc/contract";
import * as z from "zod";
import { TimeZoneSchema } from "../account/preferences.js";
import { PageRoutineActionInput, PageRoutineActionRevision } from "../artifacts/page-abilities.js";
import { Id, IsoDate, ThinkingLevelSchema } from "../ids.js";
import { botId } from "../rpc/inputs.js";
import {
  ROUTINE_HISTORY_PAGE_SIZE,
  RoutineHistorySchema,
  RoutineRunCursorSchema,
} from "../runs/runs.js";
import {
  CreateRoutineInput,
  ROUTINE_MENTION_BATCH_MAX,
  ROUTINE_NAME_MAX_LENGTH,
  ROUTINE_TRIGGER_REQUIRED,
  RoutineEmailSendersSchema,
  RoutineEventFiltersSchema,
  RoutineSchema,
} from "./routine.js";
import { RoutineChainRunSchema } from "./routine-chain-runs.js";
import { RoutineGraphSchema } from "./routine-graph.js";
import { routineGraphRpc } from "./routine-graph-rpc.js";
import {
  ROUTINE_CHAIN_RUNS_PAGE_SIZE,
  ROUTINE_STEP_TEXT_MAX_LENGTH,
  RoutineStepsSchema,
} from "./routine-steps.js";
import { McpRoutineEventTypeSchema, RoutineWatchSchema } from "./routine-watch.js";

/**
 * A run started now. groupId is the group chat it went to, null when it ran in the bot's own chat.
 * A routine of steps or a graph also gives its run, and runId is null when its first steps ran
 * no bot (an Ask me, a send).
 */
const RoutineRunNowSchema = z.object({
  runId: Id.nullable(),
  groupId: Id.nullable(),
  chainRunId: Id.optional(),
});

export const routinesRpc = {
  routines: {
    mcpEventServers: oc.input(botId).output(z.array(z.object({ id: Id, name: z.string() }))),
    mcpEventTypes: oc
      .input(z.object({ botId: Id, serverId: Id }))
      .output(z.array(McpRoutineEventTypeSchema)),
    listForMentions: oc
      .input(z.object({ botIds: z.array(Id).min(1).max(ROUTINE_MENTION_BATCH_MAX) }))
      .output(z.array(z.object({ botId: Id, routines: z.array(RoutineSchema) }))),
    list: oc
      .input(botId.extend({ includeActiveRuns: z.boolean().optional() }))
      .output(z.array(RoutineSchema)),
    /** Every routine the caller can see in the Space, across its bots. */
    space: oc.input(z.object({})).output(z.array(RoutineSchema)),
    stopRun: oc
      .input(botId.extend({ routineId: Id, runId: Id }))
      .output(z.object({ ok: z.literal(true) })),
    history: oc
      .input(
        z.object({
          routineId: Id,
          before: RoutineRunCursorSchema.optional(),
          limit: z.number().int().min(1).max(ROUTINE_HISTORY_PAGE_SIZE).optional(),
        }),
      )
      .output(RoutineHistorySchema),
    create: oc.input(CreateRoutineInput).output(RoutineSchema),
    update: oc
      .input(
        z
          .object({
            routineId: Id,
            name: z.string().min(1).optional(),
            prompt: z.string().min(1).optional(),
            crons: z.array(z.string().min(1)).optional(),
            timezone: TimeZoneSchema.optional(),
            active: z.boolean().optional(),
            notify: z.boolean().optional(),
            inChat: z.boolean().optional(),
            sendToMessagingApp: z.boolean().optional(),
            rememberItems: z.boolean().optional(),
            /**
             * Only the owner of the routine and its bot, with a computer paired, may send it. Turning
             * it on approves `prompt`, the text the editor shows, so it must come with it.
             */
            useComputer: z.boolean().optional(),
            webhookEnabled: z.boolean().optional(),
            githubEnabled: z.boolean().optional(),
            messageProvider: z
              .string()
              .min(1)
              .max(50)
              .regex(/^[a-z0-9._-]+$/i)
              .nullable()
              .optional(),
            /** Null removes the email trigger. */
            emailSenders: RoutineEmailSendersSchema.nullable().optional(),
            /** Replaces every trigger's condition; `{}` lets every event start it again. */
            eventFilters: RoutineEventFiltersSchema.optional(),
            /** Null clears the routine's own model and runs it on the bot's. */
            modelProvider: z.string().trim().min(1).max(80).nullable().optional(),
            modelId: z.string().trim().min(1).max(200).nullable().optional(),
            thinkingLevel: ThinkingLevelSchema.nullable().optional(),
            /** ISO datetime to arm a never-run one-shot. */
            runAt: IsoDate.optional(),
            /** Null removes the change trigger. */
            watch: RoutineWatchSchema.nullable().optional(),
            endsAt: IsoDate.nullable().optional(),
          })
          .superRefine((value, ctx) => {
            if (
              value.crons &&
              value.crons.length === 0 &&
              value.webhookEnabled === false &&
              value.githubEnabled === false &&
              value.messageProvider === null &&
              value.emailSenders === null &&
              value.watch === null
            ) {
              ctx.addIssue({
                code: "custom",
                message: ROUTINE_TRIGGER_REQUIRED,
                path: ["crons"],
              });
            }
          }),
      )
      .output(RoutineSchema),
    remove: oc.input(z.object({ routineId: Id })).output(z.object({ ok: z.literal(true) })),
    testRun: oc
      .input(
        z.object({
          routineId: Id,
          clientNonce: z.string().min(1).max(200).optional(),
        }),
      )
      .output(RoutineRunNowSchema),
    /**
     * A new routine made of steps, or of a graph. It starts off, as a draft, until `publish`
     * turns it on.
     */
    createDraft: oc
      .input(
        z
          .object({
            botId: Id,
            name: z.string().min(1).max(ROUTINE_NAME_MAX_LENGTH),
            steps: RoutineStepsSchema.optional(),
            graph: RoutineGraphSchema.optional(),
            crons: z.array(z.string().min(1)).default([]),
            timezone: TimeZoneSchema.default("UTC"),
            webhookEnabled: z.boolean().default(false),
            githubEnabled: z.boolean().default(false),
            messageProvider: z
              .string()
              .min(1)
              .max(50)
              .regex(/^[a-z0-9._-]+$/i)
              .nullable()
              .default(null),
            emailSenders: RoutineEmailSendersSchema.nullable().default(null),
            eventFilters: RoutineEventFiltersSchema.default({}),
            watch: RoutineWatchSchema.nullable().default(null),
          })
          .refine((value) => (value.steps == null) !== (value.graph == null), {
            message: "Give either steps or a graph",
          }),
      )
      .output(RoutineSchema),
    /** Changed steps wait as a draft; the live steps keep running until `publish`. */
    saveDraft: oc
      .input(z.object({ routineId: Id, steps: RoutineStepsSchema }))
      .output(RoutineSchema),
    /**
     * Makes the draft live. `turnOn` also switches the routine on, as for a new routine. Refused
     * while a draft graph has issues.
     */
    publish: oc
      .input(z.object({ routineId: Id, turnOn: z.boolean().default(false) }))
      .output(RoutineSchema),
    discardDraft: oc.input(z.object({ routineId: Id })).output(RoutineSchema),
    /**
     * Runs the draft, or the live steps, on a sample; send steps only say what they would do. A
     * graph without a sample runs on the event of its last run, else a sample of its trigger; an
     * action that changes something is not called, and its output is a stand-in of its fields.
     */
    test: oc
      .input(
        z.object({
          routineId: Id,
          version: z.enum(["draft", "live"]),
          sample: z.string().trim().max(ROUTINE_STEP_TEXT_MAX_LENGTH).optional(),
        }),
      )
      .output(RoutineChainRunSchema),
    /**
     * Yes resumes a waiting run, with the owner's edit of the result if given; no ends it. A graph
     * run answers its Ask me node `nodeId`, which may be left out while only one waits.
     */
    answer: oc
      .input(
        z.object({
          chainRunId: Id,
          nodeId: z.string().min(1).max(40).optional(),
          yes: z.boolean(),
          /** The shown text as the owner edited it; `result` is its name on older clients. */
          text: z.string().max(ROUTINE_STEP_TEXT_MAX_LENGTH).optional(),
          result: z.string().max(ROUTINE_STEP_TEXT_MAX_LENGTH).optional(),
        }),
      )
      .output(z.object({ alreadyAnswered: z.boolean(), run: RoutineChainRunSchema })),
    chainRun: oc.input(z.object({ chainRunId: Id })).output(RoutineChainRunSchema),
    chainRuns: oc
      .input(
        z.object({
          routineId: Id,
          before: IsoDate.optional(),
          limit: z.number().int().min(1).max(ROUTINE_CHAIN_RUNS_PAGE_SIZE).optional(),
        }),
      )
      .output(z.object({ runs: z.array(RoutineChainRunSchema), next: IsoDate.nullable() })),
    /** The tools a bot can call as a routine step: its own, then its connected apps'. */
    stepTools: oc.input(z.object({ botId: Id })).output(
      z.array(
        z.object({
          name: z.string(),
          description: z.string(),
          /** True when it only reads; false when it changes something; absent when unknown. */
          readOnly: z.boolean().optional(),
          /** A connected app's tool rather than one of the bot's own. */
          app: z.boolean(),
          inputSchema: z.record(z.string(), z.unknown()),
          /** From the actions catalog, for builtin tools it lists; connected apps have none. */
          label: z.string().optional(),
          group: z.string().optional(),
          fields: z.array(z.object({ name: z.string(), label: z.string() })).optional(),
          outputs: z.array(z.object({ path: z.string(), label: z.string() })).optional(),
          /** False when it needs something this install or bot has not connected. */
          available: z.boolean().optional(),
          missing: z.literal("connection").optional(),
          /** Whether a call reads or changes something; absent when unknown. */
          effect: z.enum(["reads", "changes"]).optional(),
        }),
      ),
    ),
    /**
     * Every run of the caller's routines that waits for their answer, newest first: a graph run
     * once per waiting Ask me node, with that node as `run.waiting.stepId`.
     */
    waiting: oc.input(z.object({})).output(
      z.array(
        z.object({
          routineId: Id,
          routineName: z.string(),
          botId: Id,
          run: RoutineChainRunSchema,
        }),
      ),
    ),
    ...routineGraphRpc,
    runFromPage: oc
      .input(
        PageRoutineActionInput.extend({
          revision: PageRoutineActionRevision,
          clientNonce: z.uuid(),
        }),
      )
      .output(RoutineRunNowSchema),
  },
};
