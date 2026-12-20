import { describe, expect, it } from "vitest";
import { suggestBotName } from "./bot-name-pool.js";

describe("suggestBotName", () => {
  it("suggests the same name for the same job and skips names in use", () => {
    const job = "Keep the flat's papers in order";
    const first = suggestBotName(job, []);
    expect(suggestBotName(` ${job.toUpperCase()} `, [])).toBe(first);
    const next = suggestBotName(job, [first.toLowerCase()]);
    expect(next).not.toBe(first);
  });
});
