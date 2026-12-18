import { ORPCError } from "@orpc/server";
import { routineWakeupJob } from "@rakazo/adapter-kit";
import type { RoutineChainDeps } from "@rakazo/adapters";
import {
  answerChainRun,
  builtinAgentTools,
  chainRunView,
  connectedContextFor,
  graphRunWaiting,
  parseRoutineWatch,
  startChainRun,
  startGraphRun,
} from "@rakazo/adapters";
import type { Actor, Routine, RoutineStep } from "@rakazo/contracts";
import {
  CreateRoutineInput,
  ROUTINE_CHAIN_RUNS_PAGE_SIZE,
  ROUTINE_GRAPH_STEPS_SENTINEL,
  RoutineStepsSchema,
} from "@rakazo/contracts";
import {
  allRoutineSteps,
  ClientError,
  dedupeRoutineNodeNames,
  legacyRoutineChain,
  routineAction,
  routineChainIssues,
  routineGraphSteps,
} from "@rakazo/core";
import { Prisma, safeIsSpaceOwner, visibleBotWhere } from "@rakazo/db";
import { connectionContext } from "../integrations/connection-flows.js";
import { routineNextRunAt, routineView } from "../routines/routines.js";
import type { RouterContext } from "./context.js";
import {
  assertGraphReady,
  graphTestEvent,
  isGraphRoutine,
  routineGraphOf,
  routineGraphRoutes,
  usableBotIdsOf,
} from "./routine-graphs.js";

type BotThinking = Extract<RoutineStep, { kind: "bot" }>["thinkingLevel"];

/** The columns a routine made of steps, or of a graph, is created with. */
export type RoutineChainColumns = Pick<
  Prisma.RoutineUncheckedCreateInput,
  "steps" | "draftSteps" | "graph" | "draftGraph"
>;

type CreateRoutine = (
  actor: Actor,
  input: CreateRoutineInput,
  chain?: RoutineChainColumns,
) => Promise<Routine>;

/** The text older clients and the routine list show for a routine made of steps. */
function stepsSummary(steps: readonly RoutineStep[], fallback: string): string {
  const first = allRoutineSteps(steps).find((step) => step.kind === "bot");
  return first?.kind === "bot" && first.instruction.trim() ? first.instruction : fallback;
}

export function routineChainDeps(deps: RouterContext["deps"]): RoutineChainDeps {
  return {
    prisma: deps.prisma,
    jobs: deps.jobs,
    events: deps.events,
    notifications: deps.notifications,
    email: deps.botEmail,
    inboundEmailDomain: deps.env.inboundEmailDomain,
  };
}

export function routineChainRoutes(ctx: RouterContext, createRoutine: CreateRoutine) {
  const { deps, authed } = ctx;

  /** Only a routine's owner builds, tests or answers it. */
  async function ownedRoutine(actor: Actor, routineId: string) {
    const routine = await deps.prisma.routine.findFirst({
      where: {
        id: routineId,
        spaceId: actor.spaceId,
        userId: actor.userId,
        bot: { archivedAt: null },
      },
    });
    if (!routine) throw new ORPCError("NOT_FOUND");
    return routine;
  }

  /** The bots the caller may put in a routine's steps. */
  const usableBotIds = (actor: Actor) => usableBotIdsOf(deps.prisma, actor);

  /** A draft may be unfinished; only a bot the owner may not use stops it. */
  async function assertSteps(
    actor: Actor,
    steps: RoutineStep[],
    startsFromEmail: boolean,
    complete: boolean,
  ): Promise<void> {
    const shape = RoutineStepsSchema.safeParse(steps);
    if (!shape.success) {
      throw new ClientError("BAD_REQUEST", shape.error.issues[0]?.message ?? "Check the steps.");
    }
    const issue = routineChainIssues(steps, {
      usableBotIds: await usableBotIds(actor),
      startsFromEmail,
    }).find((found) => complete || found.code === "bot");
    if (issue) throw new ClientError("BAD_REQUEST", issue.message);
  }

  async function changed(actor: Actor, routineId: string): Promise<Routine> {
    await deps.events.publishSpaceChange?.(actor.spaceId, "routines");
    const row = await ownedRoutine(actor, routineId);
    return routineView(deps, actor, row);
  }

  // Built per call: a router made for a test that never calls these has no env.
  const chainDeps = () => routineChainDeps(deps);

  return {
    ...routineGraphRoutes(ctx, { ownedRoutine, usableBotIds, chainDeps }),
    stepTools: authed.routines.stepTools.handler(async ({ context, input }) => {
      const { actor } = context;
      const isOwner = await safeIsSpaceOwner(deps.prisma, actor);
      const bot = await deps.prisma.bot.findFirst({
        where: {
          id: input.botId,
          spaceId: actor.spaceId,
          archivedAt: null,
          ...visibleBotWhere(actor.userId, isOwner),
        },
        select: { id: true, disabledBuiltinTools: true },
      });
      if (!bot) throw new ORPCError("NOT_FOUND");
      const off = new Set(bot.disabledBuiltinTools);
      const own = builtinAgentTools
        .filter((tool) => !off.has(tool.name))
        .map((tool) => ({ ...tool, app: false }));
      const apps = await deps.connectors.discoverTools({
        ...connectionContext(actor, "routines.stepTools", context.signal),
        botId: bot.id,
        ...(await connectedContextFor(deps.prisma, actor)),
      });
      return [
        ...own,
        ...apps.filter((tool) => !tool.batch).map((tool) => ({ ...tool, app: true })),
      ].map((tool) => {
        const action = tool.app ? undefined : routineAction(tool.name);
        return {
          name: tool.name,
          description: tool.description,
          readOnly: tool.explicitApproval ? false : tool.readOnly,
          app: tool.app,
          inputSchema: tool.inputSchema,
          ...(action
            ? {
                label: action.label,
                group: action.group,
                fields: [...action.fields],
                outputs: [...action.outputs],
              }
            : {}),
        };
      });
    }),
    createDraft: authed.routines.createDraft.handler(async ({ context, input }) => {
      const { steps, graph, ...settings } = input;
      if (steps) await assertSteps(context.actor, steps, settings.emailSenders != null, false);
      const named = graph && dedupeRoutineNodeNames(graph);
      // A new graph is live at version 0, so Run now can start it: only bots its owner may use.
      if (named) {
        const usable = await usableBotIds(context.actor);
        const foreign = named.nodes.find((node) => "botId" in node && !usable.has(node.botId));
        if (foreign)
          throw new ClientError("BAD_REQUEST", `${foreign.name}: This bot is not one you can use`);
      }
      const routine = CreateRoutineInput.parse({
        ...settings,
        prompt: stepsSummary(steps ?? (named ? routineGraphSteps(named) : []), settings.name),
        active: false,
        notify: false,
        inChat: false,
      });
      // A graph routine holds the sentinel in its steps, which the previous release refuses.
      return createRoutine(
        context.actor,
        routine,
        named
          ? {
              steps: [...ROUTINE_GRAPH_STEPS_SENTINEL],
              graph: named as Prisma.InputJsonValue,
              draftGraph: named as Prisma.InputJsonValue,
            }
          : { steps: steps as Prisma.InputJsonValue, draftSteps: steps as Prisma.InputJsonValue },
      );
    }),
    saveDraft: authed.routines.saveDraft.handler(async ({ context, input }) => {
      const routine = await ownedRoutine(context.actor, input.routineId);
      if (isGraphRoutine(routine))
        throw new ClientError("BAD_REQUEST", "This routine is edited on the canvas.");
      await assertSteps(context.actor, input.steps, routine.emailSenders != null, false);
      await deps.prisma.routine.update({
        where: { id: routine.id },
        data: {
          draftSteps: input.steps as Prisma.InputJsonValue,
          // A routine from before steps keeps running its prompt as its live step until Update.
          ...(routine.steps == null
            ? {
                steps: legacyRoutineChain({
                  ...routine,
                  thinkingLevel: routine.thinkingLevel as BotThinking,
                }) as Prisma.InputJsonValue,
                liveVersion: 1,
              }
            : {}),
        },
      });
      return changed(context.actor, routine.id);
    }),
    publish: authed.routines.publish.handler(async ({ context, input }) => {
      const routine = await ownedRoutine(context.actor, input.routineId);
      const draftGraph = routine.draftGraph != null ? routineGraphOf(routine, "draft") : null;
      if (draftGraph) assertGraphReady(routine, draftGraph, await usableBotIds(context.actor));
      const draft = RoutineStepsSchema.safeParse(routine.draftSteps).data;
      if (draft) await assertSteps(context.actor, draft, routine.emailSenders != null, true);
      if (!draft && !draftGraph && routine.liveVersion === 0)
        throw new ClientError("BAD_REQUEST", "Add steps before turning it on.");
      const turnOn = input.turnOn && !routine.active;
      const nextRunAt = turnOn
        ? routineNextRunAt({
            ...CreateRoutineInput.parse({
              botId: routine.botId,
              name: routine.name,
              prompt: routine.prompt,
              crons: routine.crons,
              timezone: routine.timezone,
              active: true,
            }),
            watch: parseRoutineWatch(routine.watch),
          })
        : undefined;
      await deps.prisma.routine.update({
        where: { id: routine.id },
        data: {
          // From here the routine runs as a graph; its steps hold what the previous release refuses.
          ...(draftGraph
            ? {
                graph: draftGraph as Prisma.InputJsonValue,
                draftGraph: Prisma.DbNull,
                steps: [...ROUTINE_GRAPH_STEPS_SENTINEL],
                draftSteps: Prisma.DbNull,
                liveVersion: { increment: 1 },
                prompt: stepsSummary(routineGraphSteps(draftGraph), routine.name),
              }
            : {}),
          ...(draft && !draftGraph
            ? {
                steps: draft as Prisma.InputJsonValue,
                draftSteps: Prisma.DbNull,
                liveVersion: { increment: 1 },
                prompt: stepsSummary(draft, routine.name),
              }
            : {}),
          ...(turnOn ? { active: true, nextRunAt: nextRunAt ?? null } : {}),
        },
      });
      if (nextRunAt) await deps.jobs.enqueue(routineWakeupJob(routine.id, nextRunAt));
      return changed(context.actor, routine.id);
    }),
    discardDraft: authed.routines.discardDraft.handler(async ({ context, input }) => {
      const routine = await ownedRoutine(context.actor, input.routineId);
      // A routine never turned on has nothing else to go back to.
      if (routine.liveVersion > 0) {
        await deps.prisma.routine.update({
          where: { id: routine.id },
          data: { draftSteps: Prisma.DbNull, draftGraph: Prisma.DbNull },
        });
      }
      return changed(context.actor, routine.id);
    }),
    test: authed.routines.test.handler(async ({ context, input }) => {
      const routine = await ownedRoutine(context.actor, input.routineId);
      // A tree routine saved once as a graph keeps testing its live tree until it is published.
      const graph = routineGraphOf(routine, input.version);
      if (graph) {
        assertGraphReady(routine, graph, await usableBotIds(context.actor));
        const id = await startGraphRun(chainDeps(), {
          routine,
          graph,
          version: routine.liveVersion,
          test: true,
          event: await graphTestEvent(deps.prisma, routine, input.sample),
        });
        const row = await deps.prisma.routineChainRun.findUniqueOrThrow({ where: { id } });
        return chainRunView(row);
      }
      const live = RoutineStepsSchema.safeParse(routine.steps).data;
      const draft = RoutineStepsSchema.safeParse(routine.draftSteps).data;
      const steps =
        (input.version === "draft" ? (draft ?? live) : live) ??
        legacyRoutineChain({
          ...routine,
          thinkingLevel: routine.thinkingLevel as BotThinking,
        });
      await assertSteps(context.actor, steps, routine.emailSenders != null, true);
      const id = await startChainRun(chainDeps(), {
        routine,
        steps,
        version: routine.liveVersion,
        test: true,
        event: { kind: "test", text: input.sample || "A test run, started by hand." },
      });
      await deps.events.publishSpaceChange?.(context.actor.spaceId, "routines");
      const row = await deps.prisma.routineChainRun.findUniqueOrThrow({ where: { id } });
      return chainRunView(row);
    }),
    answer: authed.routines.answer.handler(async ({ context, input }) => {
      const outcome = await answerChainRun(chainDeps(), {
        ...input,
        userId: context.actor.userId,
      });
      const row = await deps.prisma.routineChainRun.findFirstOrThrow({
        where: {
          id: input.chainRunId,
          spaceId: context.actor.spaceId,
          userId: context.actor.userId,
        },
      });
      return { alreadyAnswered: outcome.alreadyAnswered, run: chainRunView(row) };
    }),
    chainRun: authed.routines.chainRun.handler(async ({ context, input }) => {
      const row = await deps.prisma.routineChainRun.findFirst({
        where: {
          id: input.chainRunId,
          spaceId: context.actor.spaceId,
          userId: context.actor.userId,
        },
      });
      if (!row) throw new ORPCError("NOT_FOUND");
      return chainRunView(row);
    }),
    chainRuns: authed.routines.chainRuns.handler(async ({ context, input }) => {
      await ownedRoutine(context.actor, input.routineId);
      const limit = input.limit ?? ROUTINE_CHAIN_RUNS_PAGE_SIZE;
      const rows = await deps.prisma.routineChainRun.findMany({
        where: {
          routineId: input.routineId,
          spaceId: context.actor.spaceId,
          ...(input.before ? { createdAt: { lt: new Date(input.before) } } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: limit + 1,
      });
      const page = rows.slice(0, limit);
      return {
        runs: page.map(chainRunView),
        next: rows.length > limit ? (page.at(-1)?.createdAt.toISOString() ?? null) : null,
      };
    }),
    waiting: authed.routines.waiting.handler(async ({ context }) => {
      // A tree run waits as a whole; a graph run runs while its Ask me nodes wait.
      const rows = await deps.prisma.routineChainRun.findMany({
        where: {
          spaceId: context.actor.spaceId,
          userId: context.actor.userId,
          OR: [{ status: "waiting" }, { status: "running", graph: { not: Prisma.AnyNull } }],
        },
        orderBy: { updatedAt: "desc" },
        take: 50,
        include: { routine: { select: { name: true, botId: true } } },
      });
      return rows.flatMap((row) => {
        const view = chainRunView(row);
        const waiting =
          view.graph && view.nodes ? graphRunWaiting(view.graph, view.nodes) : [view.waiting];
        return waiting.flatMap((item) =>
          item
            ? [
                {
                  routineId: row.routineId,
                  routineName: row.routine.name,
                  botId: row.routine.botId,
                  run: { ...view, waiting: item },
                },
              ]
            : [],
        );
      });
    }),
  };
}
