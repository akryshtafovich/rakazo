import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import type { RoutineGraph, RoutineNode } from "@rakazo/contracts";
import { splitRoutineReferences } from "@rakazo/core";
import type { NodeOutputs } from "./canvas-refs";
import type { JsonSchema, StepTool } from "./step-tools";
import { nameLabel } from "./step-tools";

type SummaryContext = {
  graph: Pick<RoutineGraph, "nodes">;
  outputs: NodeOutputs;
  /** The Action's tool as the server lists it, for its field order and options. */
  tool?: StepTool | undefined;
};

const MAX_VALUES = 3;

const firstLine = (text: string) => text.trim().split("\n")[0]?.trim() ?? "";
const quoted = (text: string) => `“${text}”`;
const listed = (items: readonly string[]) =>
  new Intl.ListFormat(i18n.locale || "en", { type: "conjunction" }).format(items);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * What the references in a text name, each once: the output's label, else the step's name, or
 * always the step's name with `byStep`.
 */
function referredTo(text: string, context: SummaryContext, byStep = false): string[] {
  const names = splitRoutineReferences(text).flatMap((part) => {
    if ("text" in part) return [];
    const path = part.path.join(".");
    const label = context.outputs(part.nodeId)?.find((output) => output.path === path)?.label;
    const node = context.graph.nodes.find((item) => item.id === part.nodeId);
    return label && !byStep ? [label] : node ? [node.name] : [];
  });
  return [...new Set(names)];
}

/** One filled input of an Action as words: an option as its name, free text in quotes. */
function argWords(value: unknown, schema: JsonSchema | undefined, context: SummaryContext) {
  if (typeof value === "number") return String(value);
  if (typeof value !== "string" || !value.trim()) return null;
  const refs = referredTo(value, context);
  if (refs.length) return listed(refs);
  if (schema?.enum?.includes(value)) return nameLabel(value);
  return quoted(firstLine(value));
}

function actionSummary(node: Extract<RoutineNode, { kind: "action" }>, context: SummaryContext) {
  const schema = context.tool?.inputSchema as JsonSchema | undefined;
  const named = (context.tool?.fields ?? []).map((field) => field.name);
  const names = [...new Set([...named, ...Object.keys(node.args)])];
  const values = names
    .map((name) => argWords(node.args[name], schema?.properties?.[name], context))
    .filter((words): words is string => words !== null)
    .slice(0, MAX_VALUES);
  if (values.length) return values.join(", ");
  return node.askFirst && context.tool?.effect === "changes" ? t`Asks you first` : "";
}

/**
 * The one line under a step's name: what it works from or on, in words, from its settings and
 * the labels the server sends. Empty while the step says nothing yet.
 */
export function stepSummary(node: RoutineNode, context: SummaryContext): string {
  switch (node.kind) {
    case "start":
      return "";
    case "bot": {
      const refs = referredTo(node.instruction, context);
      return refs.length ? t`From ${listed(refs)}` : firstLine(node.instruction);
    }
    case "action":
      return actionSummary(node, context);
    case "condition":
      return firstLine(node.question);
    case "ask": {
      // Its question is often its name too; then it says whose work it shows.
      const question = firstLine(node.question);
      if (question && question !== node.name) return question;
      const refs = referredTo(node.show, context, true);
      return refs.length ? t`Shows you ${listed(refs)}` : question;
    }
    case "send": {
      const refs = referredTo(node.text, context);
      return refs.length ? capital(listed(refs)) : firstLine(node.text);
    }
  }
}
