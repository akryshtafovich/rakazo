# Proposal

## Why

Routines now run as chains of steps, but nothing on screen builds or follows them. Routines also
live inside each bot's panel, while a chain can use several bots, so a routine belongs to the
Space rather than to one bot. This change adds a Routines section to the web app: a list of every
routine, a builder for its steps, test runs, the owner's answers to "ask me" steps, and each
routine's run history.

## What Changes

- A Routines item in the left rail, under Drive, opens `/app/routines`.
- The home lists every routine the person can see in the Space: what still waits for their answer
  first, then each routine with its steps in brief, its last run and its on/off switch. New
  routine opens an empty builder.
- The builder shows the chain top to bottom, with a condition's Yes and No side by side. Pieces in
  a tray below (bot step, condition, ask me, send) are added at any point between steps. Choosing
  a step opens its settings beside the chain.
- The start of the chain sets a schedule or a start by hand. Other starts (webhook, GitHub, email,
  chat, a watched change) stay in the existing routine editor in the bot's chat, which the start
  step links to; that editor no longer offers the prompt of a routine made of steps.
- Edits save as the draft. Update makes the draft live, Discard drops it, and a new routine is
  turned on with its first Update.
- Test runs the draft on a sample and shows each step's result on the chain; send steps say what
  they would do.
- A run waiting for the owner shows its question and the result to approve, which the owner may
  edit before answering yes, or decline.
- History lists the routine's runs; choosing one shows its steps' results on the chain.
- The bot panel keeps one row that opens the Routines section filtered to that bot, instead of its
  routines list.
- The server gains one read: every routine the caller can see in the Space.

Out of scope: building by talking (the left talk column of the design), the phone, drag and drop.

## Capabilities

### New Capabilities

- `routines/routines-section`: the web Routines section: list, builder, tests, answers, history.

### Modified Capabilities

None.

## Impact

- `packages/contracts/src/routines/routines-rpc.ts`, `apps/api/src/routes/routines.ts`: the
  Space-wide list.
- `apps/web/src/pages/routines/space/`: the new section; `app-rail.tsx`, `App.tsx`: its route.
- `apps/web/src/lib/query/space-changes.ts`: the new reads refresh on the `routines` signal.
- `apps/web/src/pages/shell/bots/bot-panel.tsx`, the routine editor: the panel row and the hidden
  prompt.
