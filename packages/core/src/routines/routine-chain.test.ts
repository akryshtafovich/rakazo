import type { RoutineStep, RoutineStepStates } from "@rakazo/contracts";
import { describe, expect, it } from "vitest";
import {
  earlierRoutineResults,
  fillRoutineTemplates,
  legacyRoutineChain,
  nextRoutineStep,
  parseConditionAnswer,
  routineChainIssues,
  routineResultBefore,
} from "./routine-chain.js";

const bot = (id: string, instruction = `do ${id}`, botId = "bot-a"): RoutineStep => ({
  id,
  kind: "bot",
  botId,
  instruction,
  modelProvider: null,
  modelId: null,
  thinkingLevel: null,
});
const cond = (id: string, yes: RoutineStep[], no: RoutineStep[], ends = {}): RoutineStep => ({
  id,
  kind: "condition",
  question: "Needs a reply?",
  yes,
  no,
  yesEnds: false,
  noEnds: false,
  ...ends,
});
const done = (result = "ok") => ({ status: "done" as const, result });
const next = (steps: RoutineStep[], states: RoutineStepStates) => {
  const n = nextRoutineStep(steps, states);
  return n.kind === "start"
    ? `start ${n.step.id}`
    : "stepId" in n
      ? `${n.kind} ${n.stepId}`
      : n.kind;
};

describe("nextRoutineStep", () => {
  const chain = [
    bot("a"),
    cond("c", [bot("y")], []),
    { id: "s", kind: "send", to: "chat" } as const,
  ];

  it("runs steps in order", () => {
    expect(next(chain, {})).toBe("start a");
    expect(next(chain, { a: { status: "running" } })).toBe("busy a");
    expect(next(chain, { a: done() })).toBe("start c");
  });

  it("continues after a condition once its branch ends, skipping nothing it did not take", () => {
    expect(next(chain, { a: done(), c: done("Yes") })).toBe("start y");
    expect(next(chain, { a: done(), c: done("Yes"), y: done() })).toBe("start s");
    expect(next(chain, { a: done(), c: done("No"), y: { status: "skipped" } })).toBe("start s");
  });

  it("ends the run after a branch marked to end it", () => {
    const ending = [cond("c", [], [bot("n")], { noEnds: true }), bot("after")];
    expect(next(ending, { c: done("No"), n: done() })).toBe("completed");
    expect(next(ending, { c: done("Yes") })).toBe("start after");
  });

  it("waits, fails and stops on the owner's no where the step says so", () => {
    const ask = [bot("a"), { id: "q", kind: "ask", question: "Send?" } as const, bot("b")];
    expect(next(ask, { a: done(), q: { status: "waiting" } })).toBe("busy q");
    expect(next(ask, { a: done(), q: { status: "declined" } })).toBe("declined q");
    expect(next(ask, { a: { status: "failed" } })).toBe("failed a");
    expect(next(ask, { a: done(), q: done(), b: done() })).toBe("completed");
  });
});

describe("earlierRoutineResults", () => {
  it("hands on the results of the path taken, with the owner's edit", () => {
    const steps = [
      bot("read"),
      cond("c", [bot("write")], [bot("file")]),
      { id: "q", kind: "ask", question: "Send?" } as const,
      { id: "s", kind: "send", to: "email_sender" } as const,
    ];
    const states: RoutineStepStates = {
      read: done("They ask to move the call"),
      c: done("Yes"),
      write: done("Friday works"),
      file: { status: "skipped" },
      q: done("Friday at 10 works"),
    };
    expect(earlierRoutineResults(steps, states, "write").map((r) => r.result)).toEqual([
      "They ask to move the call",
    ]);
    expect(routineResultBefore(steps, states, "s")).toBe("Friday at 10 works");
  });
});

describe("routineChainIssues", () => {
  const context = { usableBotIds: new Set(["bot-a"]), startsFromEmail: false };

  it("names each step that cannot run", () => {
    const steps: RoutineStep[] = [
      { id: "q", kind: "ask", question: "Send?" },
      bot("blank", " "),
      bot("foreign", "do it", "bot-z"),
      { id: "s", kind: "send", to: "email_sender" },
    ];
    expect(routineChainIssues(steps, context).map((issue) => issue.stepId)).toEqual([
      "q",
      "blank",
      "foreign",
      "s",
    ]);
  });

  it("allows asking after a bot step on every path", () => {
    const steps = [
      cond("c", [bot("y")], [bot("n")]),
      { id: "q", kind: "ask", question: "Send?" } as const,
    ];
    expect(routineChainIssues(steps, context)).toEqual([]);
  });
});

describe("legacyRoutineChain", () => {
  it("reads an old routine as its bot running the prompt, then delivery", () => {
    const steps = legacyRoutineChain({
      botId: "bot-a",
      prompt: "Summarise my day",
      modelProvider: null,
      modelId: null,
      thinkingLevel: null,
      notify: true,
    });
    expect(steps.map((step) => step.kind)).toEqual(["bot", "send", "send"]);
    expect(steps[0]).toMatchObject({ botId: "bot-a", instruction: "Summarise my day" });
  });
});

describe("parseConditionAnswer", () => {
  it("reads the first word and refuses anything else", () => {
    expect(parseConditionAnswer("Yes. They ask a question.")).toEqual({
      yes: true,
      reason: "They ask a question.",
    });
    expect(parseConditionAnswer("**No** – an advert")?.yes).toBe(false);
    expect(parseConditionAnswer("Probably")).toBeNull();
  });
});

describe("fillRoutineTemplates", () => {
  const sources = { previous: '{"ticket":{"id":7,"title":"Fix login"}}', start: "New mail" };

  it("fills text, fields of a JSON result, and keeps a lone field's type", () => {
    expect(
      fillRoutineTemplates(
        {
          title: "Re: {{previous.ticket.title}} after {{start}}",
          id: "{{ previous.ticket.id }}",
          ticket: "{{previous.ticket}}",
          missing: "{{previous.nope}}",
          tags: ["{{start}}", 3],
        },
        sources,
      ),
    ).toEqual({
      title: "Re: Fix login after New mail",
      id: 7,
      ticket: { id: 7, title: "Fix login" },
      missing: "",
      tags: ["New mail", 3],
    });
  });

  it("reads no field from a result that is not JSON", () => {
    expect(
      fillRoutineTemplates("{{previous}} / {{previous.a}}", { previous: "plain", start: "" }),
    ).toBe("plain / ");
  });
});
