import { i18n } from "@lingui/core";
import type { RoutineNode } from "@rakazo/contracts";
import { beforeAll, describe, expect, it } from "vitest";
import { blankNode } from "../canvas/canvas-edit";
import { durationWords, nodeRunWords, readableOutput } from "./run-words";

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

const find: RoutineNode = blankNode("action", { botId: "b1", tool: "board_tickets" }, "find");
const send: RoutineNode = blankNode("send", { botId: "b1" }, "send");
const ask: RoutineNode = blankNode("ask", { botId: "b1" }, "ask");
const declared = [{ path: "tickets", label: "Tickets" }];
const words = (node: RoutineNode, state: Parameters<typeof nodeRunWords>[1], finished = true) =>
  nodeRunWords(node, state, { finished, declared }).text;

describe("a step's state in words", () => {
  it("counts a list it found instead of showing it", () => {
    const tickets = [{ title: "A" }, { title: "B" }, { title: "C" }];
    expect(words(find, { status: "done", output: { tickets } })).toBe("Done, 3 tickets");
    expect(words(find, { status: "done", output: { tickets: [{}] } })).toBe("Done, 1 ticket");
  });

  it("says how long a step took when there is nothing to count", () => {
    const span = { startedAt: "2026-12-18T08:30:02Z", endedAt: "2026-12-18T08:30:32Z" };
    expect(words(find, { status: "done", output: {}, ...span })).toBe("Done in 30s");
    expect(words(find, { status: "failed", ...span })).toBe("Failed after 30s");
  });

  it("tells a preview, a wait, a no and a step never reached apart", () => {
    const preview = { text: "Brief", to: "your chat" };
    expect(words(send, { status: "done", stub: true, preview })).toBe("Previewed, not sent");
    expect(words(ask, { status: "waiting" })).toBe("Waiting for you");
    expect(words(ask, { status: "done", output: { answer: "yes" } })).toBe("You said yes");
    expect(words(ask, { status: "declined" })).toBe("You said no");
    expect(words(send, undefined)).toBe("Not reached");
    expect(words(send, undefined, false)).toBe("Not started");
  });
});

it("shows an output as labelled rows, a list as its count and names", () => {
  const rows = readableOutput(
    { tickets: [{ title: "Label printing fails" }, { title: "Pick list" }], empty: "" },
    declared,
  );
  expect(rows).toEqual([
    { label: "Tickets", value: "2 tickets\n• Label printing fails\n• Pick list" },
  ]);
});

it("writes durations in their two largest units", () => {
  expect(durationWords(41_000)).toBe("41s");
  expect(durationWords(130_000)).toBe("2m 10s");
  expect(durationWords(2 * 3_600_000 + 600_000)).toBe("2h 10m");
});
