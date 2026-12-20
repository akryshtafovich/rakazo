const fieldName = (key: string) => {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : key;
};

const isPlain = (value: unknown) => value === null || typeof value !== "object";

function plain(value: unknown): string {
  if (value === null || value === undefined || value === "") return "none";
  if (typeof value === "boolean") return value ? "yes" : "no";
  return String(value);
}

/** One line for a value: a list of plain values joined, an object as its fields. */
function inline(value: unknown): string {
  if (isPlain(value)) return plain(value);
  if (Array.isArray(value)) return value.length ? value.map(inline).join(", ") : "none";
  const entries = Object.entries(value as Record<string, unknown>);
  return entries.length
    ? entries.map(([key, item]) => `${fieldName(key)}: ${inline(item)}`).join("; ")
    : "none";
}

function lines(value: unknown, indent: string): string[] {
  if (Array.isArray(value)) {
    if (value.length === 0 || value.every(isPlain)) return [`${indent}${inline(value)}`];
    return value.map((item) => `${indent}- ${inline(item)}`);
  }
  if (isPlain(value)) return [`${indent}${plain(value)}`];
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return [`${indent}none`];
  return entries.flatMap(([key, item]) => {
    const simple =
      isPlain(item) ||
      (Array.isArray(item) && (item.length === 0 || item.every(isPlain))) ||
      (!Array.isArray(item) && Object.keys(item as object).length === 0);
    return simple
      ? [`${indent}${fieldName(key)}: ${inline(item)}`]
      : [`${indent}${fieldName(key)}:`, ...lines(item, `${indent}  `)];
  });
}

/**
 * Text that is a JSON object or array, as readable lines ("Tickets: none") for a person to read
 * in the chat; any other text is returned as it is.
 */
export function readableJsonText(text: string): string {
  const trimmed = text.trim();
  if (!/^[[{]/.test(trimmed)) return text;
  let value: unknown;
  try {
    value = JSON.parse(trimmed);
  } catch {
    return text;
  }
  return lines(value, "").join("\n");
}
