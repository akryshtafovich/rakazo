import type { RoutineGraph, RoutineNodeOutput } from "@rakazo/contracts";
import { routineGraphOrder } from "@rakazo/contracts";
import { routineGraphAncestors, splitRoutineReferences } from "@rakazo/core";

/** Each node's declared output fields; null means any field may be named. */
export type NodeOutputs = (nodeId: string) => readonly RoutineNodeOutput[] | null | undefined;

type ReferenceChoice = {
  nodeId: string;
  name: string;
  /** One entry per field, or the whole output when the node declares none. */
  fields: { token: string; label: string }[];
};

/** What `{}` offers in a step's field: the outputs of the steps that run before it, in run order. */
export function referenceChoices(
  graph: RoutineGraph,
  nodeId: string,
  outputs: NodeOutputs,
): ReferenceChoice[] {
  const ancestors = routineGraphAncestors(graph).get(nodeId) ?? new Set<string>();
  const order = routineGraphOrder(graph) ?? graph.nodes.map((node) => node.id);
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  return order.flatMap((id) => {
    const node = byId.get(id);
    if (!node || !ancestors.has(id)) return [];
    const declared = outputs(id);
    const fields = declared
      ? declared.map((field) => ({ token: `{{${id}.${field.path}}}`, label: field.label }))
      : [{ token: `{{${id}}}`, label: "" }];
    return [{ nodeId: id, name: node.name, fields }];
  });
}

export type ReferencePart =
  | { text: string }
  | { token: string; name: string; field: string; known: boolean };

/** A field's text as plain parts and named references, for drawing each reference as a chip. */
export function referenceParts(
  text: string,
  graph: Pick<RoutineGraph, "nodes">,
  outputs: NodeOutputs,
): ReferencePart[] {
  return splitRoutineReferences(text).map((part) => {
    if ("text" in part) return part;
    const node = graph.nodes.find((item) => item.id === part.nodeId);
    if (!node) return { token: part.token, name: "", field: part.path.join("."), known: false };
    const path = part.path.join(".");
    const field = outputs(node.id)?.find((output) => output.path === path)?.label ?? path;
    return { token: part.token, name: node.name, field, known: true };
  });
}
