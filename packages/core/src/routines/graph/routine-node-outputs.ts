import type { RoutineChainEvent, RoutineNode, RoutineStartTrigger } from "@rakazo/contracts";
import { routineAction } from "../actions/routine-actions.js";

/** Start's fields per trigger. Every start also has `text`, the event as plain text. */
const START_FIELDS: Record<RoutineStartTrigger, readonly string[]> = {
  schedule: ["time"],
  manual: ["input"],
  webhook: ["body"],
  git: ["event", "title", "url", "body"],
  email: ["from", "subject", "body"],
  chat: ["from", "text"],
  watch: ["summary"],
};

/**
 * Start's output in a run: the event as text, and the fields its trigger declares that the event
 * carries. A field the event lacks (a git event's url) is left out, so a reference to it fails
 * the node that reads it with a reason.
 */
export function routineStartOutput(event: RoutineChainEvent, at: Date): Record<string, string> {
  const { text } = event;
  switch (event.kind) {
    case "schedule":
      return { text, time: at.toISOString() };
    case "manual":
    case "test":
      return { text, input: text };
    case "email":
      return event.email
        ? { text, from: event.email.from, subject: event.email.subject, body: text }
        : { text, body: text };
    case "webhook":
    case "git":
      return { text, body: text };
    case "watch":
      return { text, summary: text };
    case "chat":
      return { text };
  }
}

const KIND_FIELDS = {
  bot: ["result"],
  condition: ["answer", "reason"],
  ask: ["answer", "text"],
  send: ["sent"],
} as const;

/**
 * The top-level output fields a node declares, which references may name. Start declares the
 * fields of the routine's triggers, and of a start by hand, which every routine has. Null means
 * any field: a connected app's tool declares none, so its references are checked when it runs.
 */
export function routineNodeOutputFields(
  node: RoutineNode,
  triggers: readonly RoutineStartTrigger[],
): ReadonlySet<string> | null {
  if (node.kind === "start")
    return new Set([
      "text",
      ...START_FIELDS.manual,
      ...triggers.flatMap((trigger) => START_FIELDS[trigger]),
    ]);
  if (node.kind === "action") {
    const action = routineAction(node.tool);
    return action ? new Set(action.outputs.map((output) => output.path.split(".")[0] ?? "")) : null;
  }
  return new Set(KIND_FIELDS[node.kind]);
}

/** How much of a node's output a run keeps, as JSON characters. */
const ROUTINE_NODE_OUTPUT_MAX_CHARS = 20_000;
/** Below this, a cut string or list keeps nothing worth reading, so the field is dropped. */
const MIN_PART = 16;

/**
 * A node's output cut to fit what a run keeps: long strings are shortened and the trailing items
 * of lists and fields of objects dropped, in order, until the JSON fits. `truncated` says
 * whether anything was cut.
 */
export function capRoutineNodeOutput(
  output: unknown,
  maxChars = ROUTINE_NODE_OUTPUT_MAX_CHARS,
): { output: unknown; truncated: boolean } {
  if (output === undefined) return { output: null, truncated: false };
  if (JSON.stringify(output).length <= maxChars) return { output, truncated: false };
  let budget = maxChars;
  const shrink = (value: unknown): unknown => {
    const size = JSON.stringify(value)?.length ?? 4;
    if (size <= budget) {
      budget -= size;
      return value;
    }
    if (typeof value === "string") {
      // Escapes make the JSON longer than the text, so shrink until it fits.
      let cut = value.slice(0, Math.max(0, budget - 2));
      for (let over = JSON.stringify(cut).length - budget; over > 0 && cut; ) {
        cut = cut.slice(0, Math.max(0, cut.length - over));
        over = JSON.stringify(cut).length - budget;
      }
      budget -= JSON.stringify(cut).length;
      return cut;
    }
    if (Array.isArray(value)) {
      budget -= 2;
      const kept: unknown[] = [];
      for (const item of value) {
        if (budget < MIN_PART) break;
        budget -= 1;
        kept.push(shrink(item));
      }
      return kept;
    }
    if (value && typeof value === "object") {
      budget -= 2;
      const kept: Record<string, unknown> = {};
      for (const [key, item] of Object.entries(value)) {
        const cost = JSON.stringify(key).length + 2;
        if (budget < cost + MIN_PART) break;
        budget -= cost;
        kept[key] = shrink(item);
      }
      return kept;
    }
    budget -= 4;
    return null;
  };
  return { output: shrink(output), truncated: true };
}
