import type { RoutineNodeStates } from "@rakazo/contracts";

/** `{{node_id}}` is a node's whole output; `{{node_id.field.path}}` one field, a number indexing a list. */
const REFERENCE = /\{\{\s*([A-Za-z0-9_-]{1,40})((?:\.[A-Za-z0-9_-]+)*)\s*\}\}/g;
const WHOLE_REFERENCE = new RegExp(`^${REFERENCE.source}$`);

type RoutineReference = { nodeId: string; path: string[] };

const toReference = (nodeId: string, path: string): RoutineReference => ({
  nodeId,
  path: path ? path.slice(1).split(".") : [],
});

/** Every reference in a value's strings, however deep, in the order they appear. */
export function routineReferences(value: unknown): RoutineReference[] {
  if (typeof value === "string")
    return [...value.matchAll(REFERENCE)].map((match) =>
      toReference(match[1] ?? "", match[2] ?? ""),
    );
  if (Array.isArray(value)) return value.flatMap(routineReferences);
  if (value && typeof value === "object") return Object.values(value).flatMap(routineReferences);
  return [];
}

/**
 * A text cut into its plain parts and its references, in order, so an editor can draw each
 * reference as a chip. `token` is the reference as written.
 */
export function splitRoutineReferences(
  text: string,
): ({ text: string } | (RoutineReference & { token: string }))[] {
  const parts: ({ text: string } | (RoutineReference & { token: string }))[] = [];
  let at = 0;
  for (const match of text.matchAll(REFERENCE)) {
    if (match.index > at) parts.push({ text: text.slice(at, match.index) });
    parts.push({ ...toReference(match[1] ?? "", match[2] ?? ""), token: match[0] });
    at = match.index + match[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

/** What references resolve against: the run's graph, for names, and its node states. */
type RoutineReferenceScope = {
  nodes: readonly { id: string; name: string }[];
  states: RoutineNodeStates;
};

type Resolved = { value: unknown } | { error: string };

/** How a reference reads to the owner and a bot: by the node's name, not its id. */
function referenceLabel(scope: RoutineReferenceScope, reference: RoutineReference): string {
  const name = scope.nodes.find((node) => node.id === reference.nodeId)?.name ?? reference.nodeId;
  return [name, ...reference.path].join(".");
}

/**
 * One reference's value. A skipped node, the other side of a condition before a merge, reads as
 * null, as does a field a test's stand-in lacks; a field that is not in a finished node's output
 * is an error naming both.
 */
function resolveReference(scope: RoutineReferenceScope, reference: RoutineReference): Resolved {
  const node = scope.nodes.find((item) => item.id === reference.nodeId);
  if (!node) return { error: "A step this refers to is not in this routine" };
  const state = scope.states[node.id];
  if (state?.status === "skipped") return { value: null };
  if (state?.status !== "done") return { error: `${node.name} has not finished` };
  let value: unknown = state.output ?? null;
  for (const [index, key] of reference.path.entries()) {
    const found = Array.isArray(value)
      ? /^\d+$/.test(key) && Number(key) < value.length
      : value !== null && typeof value === "object" && Object.hasOwn(value, key);
    if (!found && state.stub) return { value: null };
    if (!found) {
      const field = reference.path.slice(0, index + 1).join(".");
      const cut = state.truncated ? " (its output was too large and was cut)" : "";
      return { error: `${node.name} has no field '${field}'${cut}` };
    }
    value = (value as Record<string, unknown>)[key];
  }
  return { value: value ?? null };
}

const asText = (value: unknown) =>
  value === null || value === undefined
    ? ""
    : typeof value === "string"
      ? value
      : JSON.stringify(value);

/**
 * A value with every reference in its strings filled, however deep: an action's arguments, a
 * send's title and text, an Ask me's shown text. A string that is exactly one reference keeps
 * the value's type, so a list reaches a tool as a list. The first reference that does not
 * resolve is the error.
 */
export function fillRoutineReferences(
  value: unknown,
  scope: RoutineReferenceScope,
): { value: unknown } | { error: string } {
  let error: string | undefined;
  const resolve = (nodeId: string, path: string) => {
    const resolved = resolveReference(scope, toReference(nodeId, path));
    if ("error" in resolved) error ??= resolved.error;
    return "value" in resolved ? resolved.value : null;
  };
  const fill = (item: unknown): unknown => {
    if (typeof item === "string") {
      const whole = WHOLE_REFERENCE.exec(item.trim());
      if (whole) return resolve(whole[1] ?? "", whole[2] ?? "");
      return item.replace(REFERENCE, (_match, nodeId: string, path: string) =>
        asText(resolve(nodeId, path)),
      );
    }
    if (Array.isArray(item)) return item.map(fill);
    if (item && typeof item === "object")
      return Object.fromEntries(Object.entries(item).map(([key, inner]) => [key, fill(inner)]));
    return item;
  };
  const filled = fill(value);
  return error === undefined ? { value: filled } : { error };
}

/**
 * A bot's instruction or a condition's question, with each reference replaced by a marker that
 * names it (`[Find tickets.tickets]`) and its value handed back as data. Earlier results may
 * come from outside the owner's control, so they reach a bot as data blocks, never spliced into
 * what the owner told it to do.
 */
export function routineInstructionData(
  text: string,
  scope: RoutineReferenceScope,
): { text: string; data: { label: string; value: string }[] } | { error: string } {
  const data = new Map<string, string>();
  let error: string | undefined;
  const marked = text.replace(REFERENCE, (_match, nodeId: string, path: string) => {
    const reference = toReference(nodeId, path);
    const label = referenceLabel(scope, reference);
    const resolved = resolveReference(scope, reference);
    if ("error" in resolved) error ??= resolved.error;
    else data.set(label, asText(resolved.value));
    return `[${label}]`;
  });
  if (error !== undefined) return { error };
  return { text: marked, data: [...data].map(([label, value]) => ({ label, value })) };
}
