import type { RoutineGraph, RoutineNode, RoutineStartTrigger } from "@rakazo/contracts";
import { routineNodeOutputFields } from "./routine-node-outputs.js";
import { routineReferences } from "./routine-references.js";

type RoutineGraphIssue = {
  nodeId: string;
  code: "unreachable" | "blank" | "bot" | "email_sender" | "reference";
  message: string;
};

/** Every node each node descends from, through the lines into it. */
function ancestorsOf(graph: RoutineGraph): Map<string, Set<string>> {
  const parents = new Map<string, string[]>(graph.nodes.map((node) => [node.id, []]));
  for (const edge of graph.edges) parents.get(edge.to)?.push(edge.from);
  const ancestors = new Map<string, Set<string>>();
  const visit = (id: string): Set<string> => {
    const known = ancestors.get(id);
    if (known) return known;
    const found = new Set<string>();
    ancestors.set(id, found);
    for (const parent of parents.get(id) ?? []) {
      found.add(parent);
      for (const above of visit(parent)) found.add(above);
    }
    return found;
  };
  for (const node of graph.nodes) visit(node.id);
  return ancestors;
}

/** The fields of a node that may hold references, with what a blank one is missing. */
function referringFields(node: RoutineNode): { value: unknown; blank?: string }[] {
  switch (node.kind) {
    case "start":
      return [];
    case "bot":
      return [{ value: node.instruction, blank: "Say what this step should do" }];
    case "action":
      return [{ value: node.tool, blank: "Pick the action this step takes" }, { value: node.args }];
    case "condition":
      return [{ value: node.question, blank: "Say what this condition checks" }];
    case "ask":
      return [
        { value: node.show, blank: "Say what to show for approval" },
        { value: node.question, blank: "Say what to ask" },
      ];
    case "send":
      return [{ value: node.title }, { value: node.text, blank: "Say what to send" }];
  }
}

/**
 * What stops a saved graph from going live or being tested. A draft may hold these; each names
 * its node, so the editor shows it on the card. Which bots the owner may use and how the
 * routine starts are the server's to know.
 */
export function routineGraphIssues(
  graph: RoutineGraph,
  context: { usableBotIds: ReadonlySet<string>; triggers: readonly RoutineStartTrigger[] },
): RoutineGraphIssue[] {
  const issues: RoutineGraphIssue[] = [];
  const ancestors = ancestorsOf(graph);
  const start = graph.nodes.find((node) => node.kind === "start");
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  for (const node of graph.nodes) {
    const add = (code: RoutineGraphIssue["code"], message: string) =>
      issues.push({ nodeId: node.id, code, message });
    if (node.kind !== "start" && start && !ancestors.get(node.id)?.has(start.id))
      add("unreachable", "Connect this step to the routine");
    if ("botId" in node && !context.usableBotIds.has(node.botId))
      add("bot", "This bot is not one you can use");
    if (node.kind === "send" && node.to === "email_sender" && !context.triggers.includes("email"))
      add("email_sender", "Only a routine that starts from email can reply to the sender");
    for (const field of referringFields(node)) {
      if (field.blank && typeof field.value === "string" && !field.value.trim())
        add("blank", field.blank);
      for (const reference of routineReferences(field.value)) {
        const target = byId.get(reference.nodeId);
        if (!target) {
          add("reference", "This refers to a step that is not in this routine");
          continue;
        }
        if (!ancestors.get(node.id)?.has(target.id)) {
          add("reference", `${target.name} does not run before this step`);
          continue;
        }
        const field = reference.path[0];
        const declared = routineNodeOutputFields(target, context.triggers);
        if (field !== undefined && declared && !declared.has(field))
          add("reference", `${target.name} has no field '${field}'`);
      }
    }
  }
  return issues;
}

const KIND_NAMES: Record<RoutineNode["kind"], string> = {
  start: "Start",
  bot: "Bot",
  action: "Action",
  condition: "Condition",
  ask: "Ask me",
  send: "Send",
};

/**
 * Names unique in the graph, ignoring case: a blank name takes its kind's, and a repeat gets
 * " 2", " 3" in node order. Start is always Start. Run by the server on save.
 */
export function dedupeRoutineNodeNames(graph: RoutineGraph): RoutineGraph {
  const taken = new Set(["start"]);
  const nodes = graph.nodes.map((node) => {
    if (node.kind === "start") return { ...node, name: KIND_NAMES.start };
    const wanted = node.name.trim() || KIND_NAMES[node.kind];
    let name = wanted;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${wanted.slice(0, 55)} ${n}`;
    taken.add(name.toLowerCase());
    return { ...node, name };
  });
  return { ...graph, nodes };
}
