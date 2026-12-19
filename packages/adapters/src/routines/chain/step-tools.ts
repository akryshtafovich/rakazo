import type { ConnectorTool } from "@rakazo/adapter-kit";
import type { RoutineGraph, RoutineGraphIssue } from "@rakazo/contracts";
import { routineAction } from "@rakazo/core";
import type { PrismaClient } from "@rakazo/db";
import type { ToolConnections } from "../../runs/tools/tool-connections.js";
import { botToolConnections, toolConnectionMissing } from "../../runs/tools/tool-connections.js";
import { toolEffect } from "../../runs/turn/run-tool-step.js";
import { builtinAgentTools } from "../../tools/builtin.tool-definition.js";
import { isLazyCatalogControlRoute } from "../../tools/lazy-tool-catalog.js";

type ConnectionDeps = Parameters<typeof botToolConnections>[0];
type StepBot = { id: string; spaceId: string; userId: string };

/**
 * The tools a bot can call as a routine step, its own and then its connected apps', with whether
 * each can run here and whether it reads or changes something. A connected app's catalog tools
 * (search, load, execute) only reach its other tools, so they are left out.
 */
export async function routineStepTools(
  deps: ConnectionDeps,
  bot: StepBot & { disabledBuiltinTools: readonly string[] },
  apps: readonly ConnectorTool[],
) {
  const connections = await botToolConnections(deps, bot);
  const off = new Set(bot.disabledBuiltinTools);
  const own = builtinAgentTools.filter((tool) => !off.has(tool.name));
  const appTools = apps.filter((tool) => !tool.batch && !isLazyCatalogControlRoute(tool.route));
  return [
    ...own.map((tool) => ({ tool, app: false })),
    ...appTools.map((tool) => ({ tool, app: true })),
  ].map(({ tool, app }) => {
    const action = app ? undefined : routineAction(tool.name);
    const missing = app ? undefined : toolConnectionMissing(tool.name, connections);
    const effect = toolEffect(tool.name, app ? tool : undefined);
    return {
      name: tool.name,
      description: tool.description,
      readOnly: tool.explicitApproval ? false : tool.readOnly,
      app,
      inputSchema: tool.inputSchema,
      ...(action
        ? {
            label: action.label,
            group: action.group,
            fields: [...action.fields],
            outputs: [...action.outputs],
          }
        : {}),
      available: missing === undefined,
      ...(missing !== undefined ? { missing: "connection" as const } : {}),
      ...(effect ? { effect } : {}),
    };
  });
}

/**
 * A warning on each Action whose built-in its bot cannot run here, so the editor says so before a
 * run. A warning never stops the routine from going live: the owner may connect it later.
 */
export async function routineToolWarnings(
  deps: ConnectionDeps & { prisma: PrismaClient },
  spaceId: string,
  graph: RoutineGraph,
): Promise<RoutineGraphIssue[]> {
  const actions = graph.nodes.flatMap((node) =>
    node.kind === "action" && node.tool ? [node] : [],
  );
  if (!actions.length) return [];
  const bots = await deps.prisma.bot.findMany({
    where: { spaceId, id: { in: [...new Set(actions.map((node) => node.botId))] } },
    select: { id: true, spaceId: true, userId: true },
  });
  const connections = new Map<string, ToolConnections>(
    await Promise.all(
      bots.map(async (bot) => [bot.id, await botToolConnections(deps, bot)] as const),
    ),
  );
  return actions.flatMap((node): RoutineGraphIssue[] => {
    const found = connections.get(node.botId);
    const missing = found && toolConnectionMissing(node.tool, found);
    return missing ? [{ nodeId: node.id, code: "tool", message: missing, warning: true }] : [];
  });
}
