# Proposal

## Why

The routine canvas (`routine-canvas`) puts every setting of every step on the canvas at once:
about thirty selects, labels and fields, raw tool ids, a floating toolbar over each card, and a
runs drawer that covers the steps. A routine of six steps is hard to read, new steps land on top
of old ones, and a run says "Working…" or shows raw JSON where the owner wants to know what
happened. `routine-run-facts` made the server report what the canvas needs; this change uses it
to make the builder read first and edit second.

## What Changes

- A step on the canvas is one line: the bot's face or a kind icon, its name, and a one-line
  summary composed from its settings with the labels the server sends. Steps stay freely movable
  and connectable; ports are small, a Condition keeps its Yes and No ports, and the line after an
  Ask me reads "Yes".
- Selecting a step opens its settings in a side panel: the name, every field the card had, the
  reference picker ("Insert a result", earlier steps only), what the step passes on, Ask me first
  for actions that change something, and Duplicate and Delete in a menu.
- A step added on a line goes between its two ends and moves what is below down; a step added
  from the "+" under a step, or from the add menu, goes below the selected or last step and never
  on top of another. "Tidy up" lays the graph out top to bottom in layers and saves the positions.
  A routine with no saved layout opens tidied.
- The header holds the routine's name, an on/off switch with the next run ("On, next run Monday
  8:30") or "Off", Steps and Runs tabs, "Edited, not published" with Publish when the draft
  differs from what is live, Test, and a menu with Discard changes, Run now and Delete; the name is edited in place.
- The add-step menu starts with verbs ("Ask a bot to do something", "Ask me to approve", "Branch
  on a condition", "Send a message"), then actions grouped as the server groups them. Tools the
  server marks unavailable are listed under "Not connected yet", greyed, with Connect where the
  app has a page for that connection.
- A tool warning from the server shows as a small icon on its step and a notice in the panel;
  blocking issues keep the "N to fix" count and keep Publish, turning on and Test disabled.
- Test lists, from the graph and each tool's effect, which steps run for real, which wait for the
  owner, and which are only shown, not sent. Starting it runs the draft and opens the run.
- The Runs tab lists runs with date and time, what started them, how long they took and their
  status in words. A run opens on its own graph, read only, each step's state in words, and the
  panel shows the selected step's output, its failure, a test's preview, an Ask me waiting for an
  answer, or an action held for approval (Allow or Deny). Stop run and Run again sit in the run's
  header. The runs drawer and the run bar are removed.
- Removed from the screen: raw tool ids, the `{}` button, the floating toolbar over cards, the
  React Flow attribution, the zoom percentage and JSON output dumps.

Out of scope: mobile (keeps its read-only list), any server or contract change, building a
routine by talking, re-running from the failed step, and a fully automatic layout (the canvas
stays free).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `routines/routine-canvas`: compact steps, a settings panel, placement and Tidy up, the header,
  the add-step menu, test planning and the Runs tab.

## Impact

- `apps/web/src/pages/routines/space/`: the builder, its canvas, panels and run views.
- `apps/web/e2e/fixtures/`: a fixture page that draws the builder over invented data for
  screenshots.
- No server, contract or migration change. The routines chunk keeps its 95 kB budget.
