import type { MessageBlock } from "@rakazo/contracts";
import { toolNameFromLabel } from "./events.js";

/** One kind of work in plain words: what it reads like while it runs, and once done `n` times. */
type WorkWords = { doing: string; done: (n: number) => string };

const counted =
  (one: string, many: (n: number) => string) =>
  (n: number): string =>
    n === 1 ? one : many(n);
const once = (text: string) => () => text;
const times = (text: string) => counted(text, (n) => `${text} ${n} times`);

const READ_FILES: WorkWords = {
  doing: "Reading files",
  done: counted("Read a file", (n) => `Read ${n} files`),
};
const BROWSE: WorkWords = { doing: "Using the browser", done: once("Used the browser") };
const OWN_COMPUTER: WorkWords = { doing: "Using its computer", done: once("Used its computer") };
const YOUR_COMPUTER: WorkWords = { doing: "Using your computer", done: once("Used your computer") };
const MEMORY_SAVE: WorkWords = {
  doing: "Saving to memory",
  done: counted("Saved a note to memory", (n) => `Saved ${n} notes to memory`),
};
const MEMORY_READ: WorkWords = { doing: "Checking its memory", done: once("Checked its memory") };
const HISTORY: WorkWords = {
  doing: "Looking back through the chat",
  done: once("Looked back through the chat"),
};
const BOARD_READ: WorkWords = { doing: "Checking the board", done: once("Checked the board") };
const BOARD_WRITE: WorkWords = { doing: "Updating the board", done: once("Updated the board") };
const OTHER_BOT: WorkWords = {
  doing: "Talking to another bot",
  done: once("Talked to another bot"),
};
const CALL: WorkWords = {
  doing: "Calling",
  done: counted("Made a call", (n) => `Made ${n} calls`),
};

/** Built-in tools by name. Tools missing here are counted as steps. */
const CATALOG: Record<string, WorkWords> = {
  web_search: { doing: "Searching the web", done: times("Searched the web") },
  web_fetch: {
    doing: "Reading a web page",
    done: counted("Read a web page", (n) => `Read ${n} web pages`),
  },
  browser_navigate: BROWSE,
  browser_snapshot: BROWSE,
  browser_act: BROWSE,
  read_file: READ_FILES,
  list_files: { doing: "Looking through files", done: once("Looked through files") },
  write_file: {
    doing: "Writing a file",
    done: counted("Wrote a file", (n) => `Wrote ${n} files`),
  },
  attach_file: {
    doing: "Attaching a file",
    done: counted("Attached a file", (n) => `Attached ${n} files`),
  },
  shell: { doing: "Running a command", done: counted("Ran a command", (n) => `Ran ${n} commands`) },
  computer_observe: OWN_COMPUTER,
  computer_act: OWN_COMPUTER,
  user_computer_list: YOUR_COMPUTER,
  user_computer_shell: YOUR_COMPUTER,
  user_computer_observe: YOUR_COMPUTER,
  user_computer_act: YOUR_COMPUTER,
  skill_read: {
    doing: "Reading a skill",
    done: counted("Read a skill", (n) => `Read ${n} skills`),
  },
  read_email: { doing: "Checking your email", done: once("Checked your email") },
  send_email: {
    doing: "Sending an email",
    done: counted("Sent an email", (n) => `Sent ${n} emails`),
  },
  delete_email: {
    doing: "Deleting email",
    done: counted("Deleted an email", (n) => `Deleted ${n} emails`),
  },
  workspace_calendar: { doing: "Checking your calendar", done: once("Checked your calendar") },
  remember: MEMORY_SAVE,
  save_memory: MEMORY_SAVE,
  recall_memory: MEMORY_READ,
  read_memory_archive: MEMORY_READ,
  search_history: HISTORY,
  read_history: HISTORY,
  schedule_create: {
    doing: "Setting up a routine",
    done: counted("Set up a routine", (n) => `Set up ${n} routines`),
  },
  schedule_update: { doing: "Changing a routine", done: once("Changed a routine") },
  schedule_cancel: { doing: "Removing a routine", done: once("Removed a routine") },
  schedule_list: { doing: "Checking routines", done: once("Checked routines") },
  generate_image: {
    doing: "Making an image",
    done: counted("Made an image", (n) => `Made ${n} images`),
  },
  generate_video: {
    doing: "Making a video",
    done: counted("Made a video", (n) => `Made ${n} videos`),
  },
  render_plot: {
    doing: "Drawing a chart",
    done: counted("Drew a chart", (n) => `Drew ${n} charts`),
  },
  save_page: { doing: "Saving a page", done: counted("Saved a page", (n) => `Saved ${n} pages`) },
  ask_user: { doing: "Asking you", done: once("Asked you") },
  message_user: { doing: "Messaging you", done: once("Messaged you") },
  update_bot: { doing: "Changing its settings", done: once("Changed its settings") },
  run_subagent: {
    doing: "Asking a helper",
    done: counted("Asked a helper", (n) => `Asked ${n} helpers`),
  },
  message_bot: OTHER_BOT,
  handoff_to_bot: OTHER_BOT,
  board_tickets: BOARD_READ,
  ticket_get: BOARD_READ,
  ticket_create: BOARD_WRITE,
  ticket_update: BOARD_WRITE,
  ticket_comment: BOARD_WRITE,
  place_call: CALL,
  call_user: CALL,
  connect_app: { doing: "Connecting an app", done: once("Connected an app") },
};

function wordsFor(label: string): WorkWords | undefined {
  return CATALOG[toolNameFromLabel(label).toLowerCase()];
}

type Step = { label: string; count: number };

/** One step in plain words, past tense; a tool outside the catalog keeps its label. */
export function toolStepWords(step: Step): string {
  return wordsFor(step.label)?.done(step.count) ?? step.label;
}

/** What a live run is doing now, from its newest step, in the present tense. */
export function toolWorkDoing(steps: readonly Step[]): string {
  const last = steps.at(-1);
  return (last && wordsFor(last.label)?.doing) ?? "Working";
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/**
 * A finished run's work in one past-tense line with counts, naming at most two kinds of work in
 * the order they first happened and counting the rest as steps: "Read 3 files and searched the
 * web", "Read a file, searched the web and did 2 more steps".
 */
export function toolWorkSummary(steps: readonly Step[]): string | undefined {
  const known = new Map<WorkWords, number>();
  let other = 0;
  for (const step of steps) {
    const words = wordsFor(step.label);
    if (words) known.set(words, (known.get(words) ?? 0) + step.count);
    else other += step.count;
  }
  const kinds = [...known];
  const named = kinds.slice(0, 2).map(([words, n]) => words.done(n));
  other += kinds.slice(2).reduce((total, [, n]) => total + n, 0);
  if (other > 0) {
    const noun = other === 1 ? "step" : "steps";
    named.push(named.length ? `did ${other} more ${noun}` : `did ${other} ${noun}`);
  }
  if (named.length === 0) return undefined;
  const [first, ...rest] = named.map((part, index) => (index === 0 ? part : lowerFirst(part)));
  const line = rest.length
    ? `${[first, ...rest.slice(0, -1)].join(", ")} and ${rest.at(-1)}`
    : (first as string);
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/**
 * Stamps the final tool block with the run's work in one plain line and one turn-level
 * wall-clock duration.
 */
export function completedRunBlocks(
  blocks: MessageBlock[],
  startedAt: Date | null,
  completedAt: Date,
): MessageBlock[] {
  const index = blocks.findLastIndex((block) => block.kind === "steps");
  if (index < 0) return blocks;
  const durationMs = startedAt ? completedAt.getTime() - startedAt.getTime() : Number.NaN;
  const timed = Number.isFinite(durationMs) && durationMs >= 0;
  const summary = toolWorkSummary(
    blocks.flatMap((block) => (block.kind === "steps" ? block.steps : [])),
  );
  return blocks.map((block, blockIndex) =>
    blockIndex === index && block.kind === "steps"
      ? {
          ...block,
          ...(timed ? { durationMs: Math.round(durationMs) } : {}),
          ...(summary ? { summary } : {}),
        }
      : block,
  );
}
