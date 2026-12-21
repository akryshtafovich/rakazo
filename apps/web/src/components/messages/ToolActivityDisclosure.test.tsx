// @vitest-environment jsdom

import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  LIVE_TOOL_STEP_WINDOW,
  ToolActivityDisclosure,
  ToolOnlyNarration,
  ToolSteps,
} from "./ToolActivityDisclosure";

/** The words a reader sees, with each element's text as its own word. */
const visibleText = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const OPEN_TRIGGER = /aria-expanded="true"/;
const reads = [
  { label: "read_file", count: 3 },
  { label: "web_search", count: 1 },
];

function stepsOf(n: number) {
  return Array.from({ length: n }, (_, i) => ({ label: `step-${i}`, count: 1 }));
}

describe("the work line", () => {
  it("says what a finished run did, folded, with its time inside", () => {
    const html = renderToStaticMarkup(
      <ToolActivityDisclosure live={false} block={{ steps: reads, durationMs: 12_000 }} />,
    );
    expect(html).toContain('aria-expanded="false"');
    expect(visibleText(html)).toContain("Read 3 files and searched the web");
    expect(visibleText(html)).toContain("Took 12s");
  });

  it("prefers the summary the server wrote", () => {
    const html = renderToStaticMarkup(
      <ToolActivityDisclosure
        live={false}
        block={{ steps: reads, summary: "Checked 3 sources" }}
      />,
    );
    expect(html).toMatch(/data-testid="tool-activity-line-text">Checked 3 sources</);
  });

  it("says what a live run is doing now with a timer from when it started", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-01T10:00:42Z"));
    try {
      const html = renderToStaticMarkup(
        <ToolActivityDisclosure live block={{ steps: reads }} startedAt="2026-03-01T10:00:00Z" />,
      );
      expect(visibleText(html)).toContain("Searching the web 0:42");
      expect(html).toContain('data-live="true"');
      expect(html).not.toMatch(OPEN_TRIGGER);
    } finally {
      vi.useRealTimers();
    }
  });

  it("opens itself when a step failed and marks that step", () => {
    const html = renderToStaticMarkup(
      <ToolActivityDisclosure
        live={false}
        block={{ steps: [{ label: "send_email", count: 1, outcomes: { failed: 1 } }] }}
      />,
    );
    expect(html).toMatch(OPEN_TRIGGER);
    expect(html).toContain('data-failed="true"');
    expect(visibleText(html)).toContain("Sent an email failed");
  });

  it("opens on click and keeps that choice while steps arrive", () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    const render = (live: boolean, n: number) =>
      flushSync(() =>
        root.render(<ToolActivityDisclosure live={live} block={{ steps: stepsOf(n) }} />),
      );
    const trigger = () => container.querySelector<HTMLButtonElement>("button[aria-expanded]");
    render(true, 2);
    flushSync(() => trigger()?.click());
    render(true, 3);
    expect(trigger()?.getAttribute("aria-expanded")).toBe("true");
    render(false, 3);
    expect(trigger()?.getAttribute("aria-expanded")).toBe("false");
    root.unmount();
  });
});

describe("ToolSteps", () => {
  it("lists only the last steps and counts the earlier ones when limited", () => {
    const steps = stepsOf(LIVE_TOOL_STEP_WINDOW + 3);
    const html = renderToStaticMarkup(<ToolSteps steps={steps} limit={LIVE_TOOL_STEP_WINDOW} />);
    expect(html).toContain("+3 earlier steps");
    for (const hidden of ["step-0<", "step-1<", "step-2<"]) expect(html).not.toContain(hidden);
    for (let i = 3; i < steps.length; i++) expect(html).toContain(`step-${i}<`);
  });

  it("names each step in plain words and keeps the raw label as its title", () => {
    const html = renderToStaticMarkup(<ToolSteps steps={[{ label: "read_file", count: 2 }]} />);
    expect(visibleText(html)).toBe("Read 2 files");
    expect(html).toContain('title="read_file"');
  });

  it("shows what the bot wrote before a step above it", () => {
    const html = renderToStaticMarkup(
      <ToolSteps
        steps={[
          { label: "Read calendar", count: 1 },
          { label: "Save event", count: 1, note: "The meeting is with **Anna**." },
        ]}
      />,
    );
    expect(visibleText(html)).toBe("Read calendar The meeting is with Anna . Save event");
    expect(html).toContain("<strong>Anna</strong>");
  });
});

describe("ToolOnlyNarration", () => {
  it("renders work lines between messages, not in a bubble, and skips thinking", () => {
    const html = renderToStaticMarkup(
      <ToolOnlyNarration
        live={false}
        blocks={[
          { kind: "thinking", text: "First check the guides." },
          { kind: "steps", steps: reads },
        ]}
      />,
    );
    expect(html.match(/data-testid="tool-activity-line"/g)).toHaveLength(1);
    expect(html).not.toContain("bg-muted");
    expect(visibleText(html)).not.toContain("guides");
  });
});

const read = vi.hoisted(() => vi.fn());
vi.mock("../../lib/query/space-rpc", () => ({
  useSpaceRpc: () => ({ threads: { codeModeActivity: read } }),
}));

it("fetches the run only when expanded and displays source as inert text", async () => {
  read.mockResolvedValue([
    {
      source: 'return "<img src=x>"',
      outcome: "returned",
      durationMs: 30,
      replay: false,
      inputBytes: 4000,
      outputBytes: 24,
      calls: [{ name: "read_file", status: "completed" }],
    },
  ]);
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  try {
    flushSync(() =>
      root.render(
        <ToolSteps
          message={{ id: "row", threadId: "thread" }}
          steps={[{ label: "Read", count: 1, viaCodeMode: true }]}
        />,
      ),
    );
    expect(read).not.toHaveBeenCalled();
    el.querySelector("button")!.click();
    await vi.waitFor(() => expect(el.textContent).toContain("Generated"));
    expect(read).toHaveBeenCalledWith({ threadId: "thread", messageId: "row" });
    el.querySelectorAll("button")[1]!.click();
    await vi.waitFor(() =>
      expect(el.querySelector("code")?.textContent).toBe('return "<img src=x>"'),
    );
    expect(el.querySelector("img")).toBeNull();
  } finally {
    root.unmount();
    el.remove();
    read.mockRestore();
  }
});
