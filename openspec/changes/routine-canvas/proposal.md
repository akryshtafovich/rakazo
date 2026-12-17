# Proposal

## Why

`routine-graph` makes a routine a graph of steps that run in parallel and merge, but the web
builder still draws a vertical chain with a tray, which cannot show two branches that meet again.
This change replaces the builder with a canvas: steps are added from a searchable menu, placed
freely, joined by lines, set up on their cards, tested, and followed run by run.

## What Changes

- The routine builder in the Routines section becomes a canvas (`@xyflow/react`, MIT), loaded only
  with the routines page.
- Start is fixed on the canvas and shows the routine's triggers, edited where they are today.
- "Add step" opens a searchable menu: Work (Bot; Action with the catalog groups and the bot's
  connected apps), Flow (Condition, Ask me), Finish (Send). Action labels, field labels and output
  fields come from the server; connected-app tools show their own names.
- Lines are drawn from a port to a card. Dropping a line on empty canvas adds a step there and
  joins it. A "+" on a line inserts a step. Steps can be deleted and duplicated. Undo and redo
  (Cmd+Z, Shift+Cmd+Z), fit and zoom.
- A field that refers to an earlier step shows the reference as a chip with that step's name.
  `{}` in a field inserts a reference to a field an ancestor declares.
- Issues from the server show on their cards with a "N to fix" count; Turn on, Update and Test are
  disabled while any exists.
- Moving a step saves its position on its own and never creates a draft.
- Test runs the draft; the canvas then shows that run's graph with each step's state and output.
  The runs drawer opens any run on its own graph, read only.
- An Ask me waiting in a run is answered on its card (and in the bot's chat and push, as today).

Out of scope: canvas editing on mobile (mobile shows a graph routine as a read-only list of steps
in run order with on/off, runs and answers, from what the server sends), building by talking,
the server engine (`routine-graph`), and comments or groups on the canvas.

## Capabilities

### New Capabilities

- `routines/routine-canvas`: the web canvas for building, testing and following routine graphs.

### Modified Capabilities

- `routines/routines-section`: the builder is the canvas instead of the vertical chain.

## Impact

- `apps/web/src/pages/routines/space/`: canvas, cards, add-step menu, reference chips, run view;
  the vertical builder files it replaces are removed.
- `apps/web/package.json`: `@xyflow/react`, lazy loaded; the bundle size budget for the routines
  chunk.
- No server or contract change beyond `routine-graph`.
