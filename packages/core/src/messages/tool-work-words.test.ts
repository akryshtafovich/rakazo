import { describe, expect, it } from "vitest";
import { humanizeToolName } from "./events.js";
import {
  completedRunBlocks,
  toolStepWords,
  toolWorkDoing,
  toolWorkSummary,
} from "./tool-work-words.js";

const step = (tool: string, count = 1) => ({ label: humanizeToolName(tool), count });

describe("tool work words", () => {
  it("sums work in past tense with counts, two kinds at most", () => {
    expect(toolWorkSummary([step("read_file", 2), step("web_search"), step("read_file")])).toBe(
      "Read 3 files and searched the web",
    );
    expect(
      toolWorkSummary([step("read_file"), step("web_search", 2), step("shell"), step("GMAIL_X")]),
    ).toBe("Read a file, searched the web 2 times and did 2 more steps");
  });

  it("counts work outside the catalog as steps", () => {
    expect(toolWorkSummary([step("GMAIL_FETCH_EMAILS", 2)])).toBe("Did 2 steps");
    expect(toolWorkSummary([])).toBeUndefined();
  });

  it("names a step in plain words and a live run in the present tense", () => {
    expect(toolStepWords(step("skill_read", 2))).toBe("Read 2 skills");
    expect(toolStepWords(step("GMAIL_FETCH_EMAILS"))).toBe("Gmail fetch emails");
    expect(toolWorkDoing([step("read_file"), step("web_search")])).toBe("Searching the web");
    expect(toolWorkDoing([step("GMAIL_FETCH_EMAILS")])).toBe("Working");
  });
});

describe("completedRunBlocks", () => {
  it("stamps the final steps block with wall-clock run duration and the run's work", () => {
    const text = { kind: "text" as const, text: "Then I checked it." };
    const blocks = [
      { kind: "steps" as const, steps: [{ label: "Read file", count: 1 }] },
      text,
      { kind: "steps" as const, steps: [{ label: "Run tests", count: 1 }] },
    ];

    expect(
      completedRunBlocks(
        blocks,
        new Date("2026-09-01T12:00:00.000Z"),
        new Date("2026-09-01T12:01:43.000Z"),
      ),
    ).toEqual([
      blocks[0],
      text,
      { ...blocks[2], durationMs: 103_000, summary: "Read a file and did 1 more step" },
    ]);
    expect(completedRunBlocks(blocks, null, new Date())[2]).toEqual({
      ...blocks[2],
      summary: "Read a file and did 1 more step",
    });
    expect(completedRunBlocks([text], null, new Date())).toEqual([text]);
  });
});
