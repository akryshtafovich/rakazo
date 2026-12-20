/** Short names a new bot is offered; product data, in no particular order. */
const BOT_NAME_POOL = [
  "Juno",
  "Atlas",
  "Pip",
  "Wren",
  "Moss",
  "Iris",
  "Otto",
  "Nova",
  "Fern",
  "Milo",
  "Luna",
  "Basil",
  "Cleo",
  "Remy",
  "Sage",
  "Tova",
  "Kit",
  "Ada",
  "Rowan",
  "Hazel",
  "Ivo",
  "Nell",
  "Orla",
  "Quill",
] as const;

function hash(text: string): number {
  let value = 0;
  for (const char of text) value = (value * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return value;
}

/**
 * A name for a new bot: the same job starts at the same place in the pool, and names already
 * taken (ignoring case) are skipped while the pool lasts.
 */
export function suggestBotName(job: string, taken: readonly string[]): string {
  const used = new Set(taken.map((name) => name.trim().toLowerCase()));
  const start = hash(job.trim().toLowerCase()) % BOT_NAME_POOL.length;
  for (let offset = 0; offset < BOT_NAME_POOL.length; offset++) {
    const name = BOT_NAME_POOL[(start + offset) % BOT_NAME_POOL.length]!;
    if (!used.has(name.toLowerCase())) return name;
  }
  return BOT_NAME_POOL[start]!;
}
