import { describe, expect, it } from "vitest";
import { botPresence, computerIsAsleep } from "./bot-presence.js";

const at = new Date("2026-12-01T09:00:00.000Z");

describe("botPresence", () => {
  it("is waiting from when the ask was posted, working from when the run started", () => {
    const asked = new Date("2026-12-01T09:05:00.000Z");
    expect(
      botPresence({
        activeRun: { status: "waiting_input", startedAt: at },
        runErrorId: null,
        waitingSince: asked,
      }),
    ).toEqual({ state: "waiting", since: asked.toISOString() });
    expect(
      botPresence({ activeRun: { status: "queued", createdAt: at }, runErrorId: null }),
    ).toEqual({ state: "working", since: at.toISOString() });
  });

  it("fails only while the failure is not put away, and carries the computer", () => {
    expect(botPresence({ activeRun: undefined, runErrorId: "r1" }).state).toBe("failed");
    expect(botPresence({ activeRun: undefined, runErrorId: null, computerAsleep: true })).toEqual({
      state: "ready",
      computerAsleep: true,
    });
  });
});

describe("computerIsAsleep", () => {
  const remote = () => false;
  it("rests when stopped or suspended, never on the user's own machine", () => {
    expect(computerIsAsleep({ state: "suspended", kind: "x" }, remote)).toBe(true);
    expect(computerIsAsleep({ state: "running", kind: "x" }, remote)).toBe(false);
    expect(computerIsAsleep({ state: "stopped", kind: "desktop" }, () => true)).toBe(false);
    expect(computerIsAsleep(null, remote)).toBeUndefined();
  });
});
