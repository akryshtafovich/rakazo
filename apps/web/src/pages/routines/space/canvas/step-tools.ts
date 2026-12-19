import { useQuery } from "@tanstack/react-query";
import { useSpaceQueries } from "../../../../lib/query/query";
import { toolLabel } from "../step-look";

/** One tool a bot can call as a step, as `routines.stepTools` sends it. */
export type StepTool = {
  name: string;
  description: string;
  readOnly?: boolean;
  app: boolean;
  inputSchema: Record<string, unknown>;
  label?: string;
  group?: string;
  fields?: { name: string; label: string }[];
  available?: boolean;
  missing?: "connection";
  effect?: "reads" | "changes";
};

export type JsonSchema = {
  type?: string | string[];
  description?: string;
  enum?: unknown[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
};

/** The tools `botId` can call as a step; nothing is asked for while there is no bot. */
export function useStepTools(botId: string | null) {
  const queries = useSpaceQueries();
  return useQuery({
    ...queries.routines.stepTools.queryOptions({ input: { botId: botId ?? "" } }),
    staleTime: 5 * 60_000,
    enabled: Boolean(botId),
  });
}

/** How a tool reads in the menu and on its step: the catalog's label, else its own name. */
export function actionLabel(tool: Pick<StepTool, "name" | "label">): string {
  return tool.label ?? toolLabel(tool.name);
}

/** An input or option name as words: `ownerBotId` reads "Owner bot id". */
export function nameLabel(name: string): string {
  const words = name.replaceAll(/[_-]+/g, " ").replaceAll(/([a-z])([A-Z])/g, "$1 $2");
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}
