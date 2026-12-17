import type { RoutineStep } from "@rakazo/contracts";
import { describe, expect, it } from "vitest";
import { blankStep, insertStep, removeStep, updateStep } from "./chain-edit";

const bot = (id: string) => blankStep("bot", "b1", id);

describe("chain edits", () => {
  const condition: RoutineStep = {
    ...(blankStep("condition", "b1", "c1") as Extract<RoutineStep, { kind: "condition" }>),
    yes: [bot("y1")],
    no: [],
  };
  const steps = [bot("a"), condition, bot("z")];

  it("inserts into a branch of a nested condition and leaves the rest alone", () => {
    const next = insertStep(steps, { conditionId: "c1", branch: "no", index: 0 }, bot("n1"));
    const changed = next[1] as Extract<RoutineStep, { kind: "condition" }>;
    expect(changed.no.map((step) => step.id)).toEqual(["n1"]);
    expect(changed.yes.map((step) => step.id)).toEqual(["y1"]);
    expect(next[0]).toBe(steps[0]);
  });

  it("removes and updates a step inside a branch", () => {
    const removed = removeStep(steps, "y1")[1] as Extract<RoutineStep, { kind: "condition" }>;
    expect(removed.yes).toEqual([]);
    const updated = updateStep(steps, "y1", (step) => ({ ...step, instruction: "Read it" }));
    const branch = updated[1] as Extract<RoutineStep, { kind: "condition" }>;
    expect(branch.yes[0]).toMatchObject({ id: "y1", instruction: "Read it" });
  });
});
