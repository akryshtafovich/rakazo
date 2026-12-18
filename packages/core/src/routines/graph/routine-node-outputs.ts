import type {
  RoutineChainEvent,
  RoutineNode,
  RoutineNodeOutput,
  RoutineStartTrigger,
} from "@rakazo/contracts";
import { routineAction } from "../actions/routine-actions.js";

/** Start's fields per trigger, as the editor names them. Every start also has `text`. */
const START_FIELDS: Record<RoutineStartTrigger, readonly RoutineNodeOutput[]> = {
  schedule: [{ path: "time", label: "Time" }],
  manual: [{ path: "input", label: "Input" }],
  webhook: [{ path: "body", label: "Body" }],
  git: [
    { path: "event", label: "Event" },
    { path: "title", label: "Title" },
    { path: "url", label: "Link" },
    { path: "body", label: "Details" },
  ],
  email: [
    { path: "from", label: "From" },
    { path: "subject", label: "Subject" },
    { path: "body", label: "Body" },
  ],
  chat: [
    { path: "from", label: "From" },
    { path: "text", label: "Message" },
  ],
  watch: [{ path: "summary", label: "What changed" }],
};
const START_TEXT: RoutineNodeOutput = { path: "text", label: "What started it" };

/** The fields of a git event or a message that only the event's own delivery knows. */
const EVENT_FIELDS = { git: ["event", "title", "url"], chat: ["from"] } as const;

/**
 * Start's output in a run: the event as text, and the fields its trigger declares that the event
 * carries. A field the event lacks is left out, so a reference to it fails the node that reads it
 * with a reason.
 */
export function routineStartOutput(event: RoutineChainEvent, at: Date): Record<string, string> {
  const { text } = event;
  const carried = (names: readonly string[]) =>
    Object.fromEntries(
      names.flatMap((name) => (event.fields?.[name] ? [[name, event.fields[name]]] : [])),
    );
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
      return { text, body: text };
    case "git":
      return { text, ...carried(EVENT_FIELDS.git), body: text };
    case "watch":
      return { text, summary: text };
    case "chat":
      return { text, ...carried(EVENT_FIELDS.chat) };
  }
}

/** How a routine can start, from its trigger columns; every routine can also run by hand. */
export function routineStartTriggers(routine: {
  crons: readonly string[];
  webhookEnabled: boolean;
  githubEnabled: boolean;
  messageProvider: string | null;
  emailSenders: string | null;
  watch: unknown;
}): RoutineStartTrigger[] {
  return [
    ...(routine.crons.length ? (["schedule"] as const) : []),
    ...(routine.webhookEnabled ? (["webhook"] as const) : []),
    ...(routine.githubEnabled ? (["git"] as const) : []),
    ...(routine.emailSenders != null ? (["email"] as const) : []),
    ...(routine.messageProvider ? (["chat"] as const) : []),
    ...(routine.watch != null ? (["watch"] as const) : []),
    "manual",
  ];
}

/**
 * A made-up event for a test of a routine that has not run yet, so Start holds every field its
 * first trigger declares and the steps after it can be tried.
 */
export function routineSampleEvent(trigger: RoutineStartTrigger): RoutineChainEvent {
  switch (trigger) {
    case "email":
      return {
        kind: "email",
        text: "A sample email to try the routine with.",
        email: { from: "sender@example.com", subject: "Sample email" },
      };
    case "git":
      return {
        kind: "git",
        text: "A sample pull request to try the routine with.",
        fields: {
          event: "pull_request",
          title: "Sample pull request",
          url: "https://example.com/pull/1",
        },
      };
    case "chat":
      return {
        kind: "chat",
        text: "A sample message to try the routine with.",
        fields: { from: "Sample sender" },
      };
    case "schedule":
      return { kind: "schedule", text: "A test of the scheduled run." };
    case "webhook":
      return { kind: "webhook", text: '{"sample": true}' };
    case "watch":
      return { kind: "watch", text: "A sample change to try the routine with." };
    case "manual":
      return { kind: "test", text: "A test run, started by hand." };
  }
}

const KIND_OUTPUTS = {
  bot: [{ path: "result", label: "Result" }],
  condition: [
    { path: "answer", label: "Answer" },
    { path: "reason", label: "Reason" },
  ],
  ask: [
    { path: "answer", label: "Answer" },
    { path: "text", label: "Approved text" },
  ],
  send: [{ path: "sent", label: "What was sent" }],
} as const satisfies Record<string, readonly RoutineNodeOutput[]>;

/**
 * The output fields a node declares, which references may name, with how the editor shows them.
 * Start declares the fields of the routine's triggers, and of a start by hand, which every
 * routine has. Null means any field: a connected app's tool declares none, so its references are
 * checked when it runs.
 */
export function routineNodeOutputs(
  node: RoutineNode,
  triggers: readonly RoutineStartTrigger[],
): readonly RoutineNodeOutput[] | null {
  if (node.kind === "start") {
    const all = [START_TEXT, ...START_FIELDS.manual, ...triggers.flatMap((t) => START_FIELDS[t])];
    return [...new Map(all.map((field) => [field.path, field])).values()];
  }
  if (node.kind === "action") return routineAction(node.tool)?.outputs ?? null;
  return KIND_OUTPUTS[node.kind];
}

/** The top-level fields of `routineNodeOutputs`; null means any field. */
export function routineNodeOutputFields(
  node: RoutineNode,
  triggers: readonly RoutineStartTrigger[],
): ReadonlySet<string> | null {
  const outputs = routineNodeOutputs(node, triggers);
  return outputs && new Set(outputs.map((output) => output.path.split(".")[0] ?? ""));
}

/**
 * What a test records for an action that would change something: an object of the fields the
 * catalog declares for its tool, each leaf its label in brackets, so later steps read something
 * where the real value would be. A connected app's tool declares none and gets an empty object.
 */
export function routineActionTestOutput(tool: string): Record<string, unknown> {
  const isObject = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object";
  const output: Record<string, unknown> = {};
  for (const { path, label } of routineAction(tool)?.outputs ?? []) {
    const keys = path.split(".");
    const leaf = keys.pop() ?? path;
    let into = output;
    for (const key of keys) {
      if (!isObject(into[key])) into[key] = {};
      into = into[key] as Record<string, unknown>;
    }
    if (!isObject(into[leaf])) into[leaf] = `[${label}]`;
  }
  return output;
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
