import { t } from "@lingui/core/macro";
import type {
  RoutineChainRun,
  RoutineNode,
  RoutineNodeOutput,
  RoutineNodeState,
} from "@rakazo/contracts";

/** How a node's state reads on its step: the words and what they mean for its look. */
type NodeRunWords = { text: string; tone: "done" | "failed" | "waiting" | "quiet" | "busy" };

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

/** A length of time in its two largest units: "30s", "2m 10s", "2h 10m". */
export function durationWords(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / SECOND));
  if (seconds < 60) return `${seconds}s`;
  if (ms < HOUR) {
    const rest = seconds % 60;
    return rest ? `${Math.floor(seconds / 60)}m ${rest}s` : `${Math.floor(seconds / 60)}m`;
  }
  const minutes = Math.floor(ms / MINUTE) % 60;
  return minutes ? `${Math.floor(ms / HOUR)}h ${minutes}m` : `${Math.floor(ms / HOUR)}h`;
}

export function spanWords(from: string | undefined, to: string | null | undefined) {
  return from && to ? durationWords(Date.parse(to) - Date.parse(from)) : null;
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/** "6 tickets" from a list under its label; one item drops the label's plural "s". */
function countOf(items: readonly unknown[], label: string) {
  const name = label.toLowerCase();
  return items.length === 1 ? `1 ${name.replace(/s$/, "")}` : `${items.length} ${name}`;
}

/** The first list a step's output holds, counted: "6 tickets". */
function outputCount(output: unknown, declared: readonly RoutineNodeOutput[] | null) {
  const fields = asRecord(output);
  if (!fields) return null;
  for (const [key, value] of Object.entries(fields))
    if (Array.isArray(value))
      return countOf(value, declared?.find((field) => field.path === key)?.label ?? key);
  return null;
}

/** A node's state on its step, in words; `finished` once the run ended. */
export function nodeRunWords(
  node: RoutineNode,
  state: RoutineNodeState | undefined,
  options: { finished: boolean; declared: readonly RoutineNodeOutput[] | null },
): NodeRunWords {
  const took = spanWords(state?.startedAt, state?.endedAt);
  switch (state?.status) {
    case undefined:
    case "pending":
      return { text: options.finished ? t`Not reached` : t`Not started`, tone: "quiet" };
    case "running":
      return { text: t`Working…`, tone: "busy" };
    case "waiting":
      return { text: t`Waiting for you`, tone: "waiting" };
    case "failed":
      return { text: took ? t`Failed after ${took}` : t`Failed`, tone: "failed" };
    case "declined":
      return { text: t`You said no`, tone: "done" };
    case "cancelled":
      return { text: t`Stopped`, tone: "quiet" };
    case "skipped":
      return { text: t`Skipped`, tone: "quiet" };
    case "blocked":
      return { text: t`Not reached`, tone: "quiet" };
    case "done": {
      if (state.preview || (state.stub && node.kind !== "action"))
        return { text: t`Previewed, not sent`, tone: "done" };
      if (state.stub) return { text: t`Not called in a test`, tone: "done" };
      const answer = asRecord(state.output)?.answer;
      if (node.kind === "ask") return { text: t`You said yes`, tone: "done" };
      if (node.kind === "condition" && typeof answer === "string")
        return { text: answer === "yes" ? t`Answered yes` : t`Answered no`, tone: "done" };
      const count = outputCount(state.output, options.declared);
      if (count) return { text: t`Done, ${count}`, tone: "done" };
      return { text: took ? t`Done in ${took}` : t`Done`, tone: "done" };
    }
  }
}

type OutputRow = { label: string; value: string };

const ITEM_NAME_KEYS = ["title", "name", "subject", "ref", "text", "url"];

/** One value of an output as text; a list as its count and the first few names in it. */
function valueWords(value: unknown, label: string): string | null {
  if (value == null || value === "") return null;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    const names = value
      .slice(0, 5)
      .map((item) => (typeof item === "string" ? item : itemName(item)))
      .filter(Boolean);
    return [countOf(value, label), ...names.map((name) => `• ${name}`)].join("\n");
  }
  return itemName(value) || null;
}

const itemName = (item: unknown) => {
  const fields = asRecord(item);
  const key = ITEM_NAME_KEYS.find((name) => typeof fields?.[name] === "string");
  return key ? String(fields?.[key]) : "";
};

/** A step's output as labelled rows, by the labels it declares, never as JSON. */
export function readableOutput(
  output: unknown,
  declared: readonly RoutineNodeOutput[] | null,
): OutputRow[] {
  if (typeof output === "string") return output ? [{ label: t`Result`, value: output }] : [];
  const fields = asRecord(output);
  if (!fields) return [];
  return Object.entries(fields).flatMap(([key, value]) => {
    const label = declared?.find((field) => field.path === key)?.label ?? key;
    const words = valueWords(value, label);
    return words === null ? [] : [{ label, value: words }];
  });
}

export function triggerWords(trigger: RoutineChainRun["trigger"]): string {
  switch (trigger) {
    case "schedule":
      return t`Schedule`;
    case "manual":
      return t`By hand`;
    case "test":
      return t`Test`;
    case "email":
      return t`Email`;
    case "webhook":
      return t`Webhook`;
    case "git":
      return t`Git`;
    case "chat":
      return t`Chat`;
    case "watch":
      return t`Watch`;
    default:
      return t`Run`;
  }
}

export function runStatusWords(status: RoutineChainRun["status"]): string {
  return {
    running: t`Running`,
    waiting: t`Waiting for you`,
    completed: t`Done`,
    failed: t`Failed`,
    stopped: t`Stopped`,
    declined: t`You said no`,
    skipped: t`Skipped`,
  }[status];
}
