import { ORPCError } from "@orpc/server";
import type { RoutineChainDeps } from "@rakazo/adapters";
import { chainRunView, routineToolWarnings, stopChainRun } from "@rakazo/adapters";
import type { Actor, RoutineChainEvent, RoutineGraph, RoutineStep } from "@rakazo/contracts";
import {
  RoutineChainEventSchema,
  RoutineGraphLayoutSchema,
  RoutineGraphSchema,
  RoutineStepsSchema,
} from "@rakazo/contracts";
import {
  ClientError,
  dedupeRoutineNodeNames,
  legacyRoutineChain,
  routineGraphFromChain,
  routineGraphIssues,
  routineGraphLayout,
  routineNodeOutputs,
  routineSampleEvent,
  routineStartTriggers,
} from "@rakazo/core";
import type { PrismaClient } from "@rakazo/db";
import {
  Prisma,
  safeIsSpaceOwner,
  THREAD_LOCK_TRANSACTION_OPTIONS,
  visibleBotWhere,
} from "@rakazo/db";
import { cancelThreadRuns, finishThreadStop } from "../threads/thread-stop.js";
import type { RouterContext } from "./context.js";

/** A routine row as its owner reads it for editing. */
type RoutineRow = Awaited<ReturnType<PrismaClient["routine"]["findFirstOrThrow"]>>;
type BotThinking = Extract<RoutineStep, { kind: "bot" }>["thinkingLevel"];

/** Whether a routine is edited as a graph: it has a live graph or a draft one. */
export function isGraphRoutine(routine: RoutineRow): boolean {
  return routine.graph != null || routine.draftGraph != null;
}

/** The graph a routine runs or will run: its draft for `draft`, else the live one. */
export function routineGraphOf(
  routine: RoutineRow,
  version: "draft" | "live",
): RoutineGraph | null {
  const draft = RoutineGraphSchema.safeParse(routine.draftGraph).data;
  const live = RoutineGraphSchema.safeParse(routine.graph).data;
  return (version === "draft" ? (draft ?? live) : live) ?? null;
}

/** The bots a member may put in a routine, and a routine of theirs may run. */
export async function usableBotIdsOf(
  prisma: PrismaClient,
  member: { spaceId: string; userId: string },
): Promise<ReadonlySet<string>> {
  const isOwner = await safeIsSpaceOwner(prisma, member);
  const bots = await prisma.bot.findMany({
    where: {
      spaceId: member.spaceId,
      archivedAt: null,
      ...visibleBotWhere(member.userId, isOwner),
    },
    select: { id: true },
  });
  return new Set(bots.map((bot) => bot.id));
}

/** Refuses a graph that may not go live, run or be tested, naming its first issue. */
export function assertGraphReady(
  routine: Parameters<typeof routineStartTriggers>[0],
  graph: RoutineGraph,
  usableBotIds: ReadonlySet<string>,
): void {
  const issues = routineGraphIssues(graph, {
    usableBotIds,
    triggers: routineStartTriggers(routine),
  });
  const first = issues[0];
  if (!first) return;
  const name = graph.nodes.find((node) => node.id === first.nodeId)?.name ?? "A step";
  const more = issues.length > 1 ? ` (and ${issues.length - 1} more to fix)` : "";
  throw new ClientError("BAD_REQUEST", `${name}: ${first.message}${more}`);
}

/**
 * The event a test of a graph starts from: the owner's sample, else what started the routine's
 * last real run, else a sample of its first trigger, so Start holds the fields its steps read.
 */
export async function graphTestEvent(
  prisma: PrismaClient,
  routine: RoutineRow,
  sample: string | undefined,
): Promise<RoutineChainEvent> {
  if (sample) return { kind: "test", text: sample };
  const last = await prisma.routineChainRun.findFirst({
    where: { routineId: routine.id, test: false },
    orderBy: { createdAt: "desc" },
    select: { startEvent: true },
  });
  const event = RoutineChainEventSchema.safeParse(last?.startEvent).data;
  if (event) return event;
  const [trigger] = routineStartTriggers(routine);
  return routineSampleEvent(trigger ?? "manual");
}

/** What the routine editor reads to tell which built-ins a bot's steps can run here. */
export function toolConnectionDeps(deps: RouterContext["deps"]) {
  return {
    prisma: deps.prisma,
    inboundEmailDomain: deps.env.inboundEmailDomain,
    emailSend: Boolean(deps.botEmail),
    phoneCalls: deps.phoneCalls,
    deploymentLabs: deps.env.deploymentLabs,
  };
}

export function routineGraphRoutes(
  ctx: RouterContext,
  helpers: {
    ownedRoutine: (actor: Actor, routineId: string) => Promise<RoutineRow>;
    usableBotIds: (actor: Actor) => Promise<ReadonlySet<string>>;
    chainDeps: () => RoutineChainDeps;
  },
) {
  const { deps, authed } = ctx;
  const { ownedRoutine, usableBotIds, chainDeps } = helpers;

  /** A tree routine's steps as a graph, named by their bots. */
  async function treeGraph(routine: RoutineRow, steps: RoutineStep[]): Promise<RoutineGraph> {
    const bots = await deps.prisma.bot.findMany({
      where: { spaceId: routine.spaceId },
      select: { id: true, name: true },
    });
    return routineGraphFromChain(steps, {
      botId: routine.botId,
      botNames: new Map(bots.map((bot) => [bot.id, bot.name])),
    });
  }

  /** The routine as the canvas edits it; a tree routine reads converted. */
  async function editorView(actor: Actor, routine: RoutineRow) {
    const treeSteps =
      RoutineStepsSchema.safeParse(routine.steps).data ??
      legacyRoutineChain({ ...routine, thinkingLevel: routine.thinkingLevel as BotThinking });
    const treeDraft = RoutineStepsSchema.safeParse(routine.draftSteps).data;
    const graph =
      RoutineGraphSchema.safeParse(routine.graph).data ?? (await treeGraph(routine, treeSteps));
    const draftGraph =
      RoutineGraphSchema.safeParse(routine.draftGraph).data ??
      (treeDraft ? await treeGraph(routine, treeDraft) : null);
    const current = draftGraph ?? graph;
    const triggers = routineStartTriggers(routine);
    const stored = RoutineGraphLayoutSchema.safeParse(routine.graphLayout).data ?? {};
    return {
      routineId: routine.id,
      graph,
      draftGraph,
      layout: { ...routineGraphLayout(current), ...stored },
      issues: [
        ...routineGraphIssues(current, { usableBotIds: await usableBotIds(actor), triggers }),
        ...(await routineToolWarnings(toolConnectionDeps(deps), routine.spaceId, current)),
      ],
      outputs: Object.fromEntries(
        current.nodes.map((node) => {
          const outputs = routineNodeOutputs(node, triggers);
          return [node.id, outputs && [...outputs]];
        }),
      ),
      live: routine.steps == null || routine.liveVersion > 0,
      version: routine.liveVersion,
    };
  }

  return {
    graph: authed.routines.graph.handler(async ({ context, input }) =>
      editorView(context.actor, await ownedRoutine(context.actor, input.routineId)),
    ),
    saveGraph: authed.routines.saveGraph.handler(async ({ context, input }) => {
      const routine = await ownedRoutine(context.actor, input.routineId);
      // The live tree, or prompt, keeps running until the graph is published.
      await deps.prisma.routine.update({
        where: { id: routine.id },
        data: {
          draftGraph: dedupeRoutineNodeNames(input.graph) as Prisma.InputJsonValue,
          draftSteps: Prisma.DbNull,
        },
      });
      await deps.events.publishSpaceChange?.(context.actor.spaceId, "routines");
      return editorView(context.actor, await ownedRoutine(context.actor, routine.id));
    }),
    saveLayout: authed.routines.saveLayout.handler(async ({ context, input }) => {
      const routine = await ownedRoutine(context.actor, input.routineId);
      await deps.prisma.routine.update({
        where: { id: routine.id },
        data: { graphLayout: input.layout as Prisma.InputJsonValue },
      });
      await deps.events.publishSpaceChange?.(context.actor.spaceId, "routines");
      return { ok: true as const };
    }),
    stopChainRun: authed.routines.stopChainRun.handler(async ({ context, input }) => {
      const { actor } = context;
      const where = { id: input.chainRunId, spaceId: actor.spaceId, userId: actor.userId };
      if (!(await deps.prisma.routineChainRun.findFirst({ where, select: { id: true } })))
        throw new ORPCError("NOT_FOUND");
      const { runIds } = await stopChainRun(chainDeps(), {
        chainRunId: input.chainRunId,
        userId: actor.userId,
      });
      const runs = await deps.prisma.run.findMany({
        where: { id: { in: runIds }, spaceId: actor.spaceId },
        select: { id: true, botId: true, threadId: true, routineId: true },
      });
      for (const run of runs) {
        if (!run.routineId) continue;
        const target = { kind: "bot" as const, botId: run.botId, threadId: run.threadId };
        const scope = { routineId: run.routineId, runId: run.id };
        const stopped = await deps.prisma.$transaction(
          cancelThreadRuns(actor, target, undefined, scope),
          THREAD_LOCK_TRANSACTION_OPTIONS,
        );
        await finishThreadStop(deps, actor, target, stopped);
      }
      return chainRunView(await deps.prisma.routineChainRun.findFirstOrThrow({ where }));
    }),
  };
}
