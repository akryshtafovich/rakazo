# Proposal

## Why

The routine canvas is being redesigned (`routine-canvas-compact`) so the owner can see what a
routine will do and what each run did. The canvas must not show anything the server does not
know, and today the server leaves out several facts it needs: an Action held for approval reads
as "Working…", a test drops the text a Send would have sent, an Ask me does not say when it gives
up, the tool picker offers tools this install cannot run, and the run list cannot say how a run
started or where it failed.

## What Changes

- An Action node whose call waits for the owner's approval is `waiting` with `approval: { id }`
  (the approval card's message id) instead of `running`. `routines.answer` with that node's id
  answers the approval: yes allows the call once, no denies it. Once answered the node runs on
  and ends as it does today.
- In a test run, a Send node records `stub: true` and `preview: { title?, text, to }`, the text it
  would have sent and a readable destination; a stubbed write Action records the same `preview`
  with the fields it would have been called with.
- A waiting Ask me node records `expiresAt` (when it is declined unanswered) and `notifiedAt`
  (when the owner was notified, if they were).
- Each item `routines.stepTools` returns gains `available` and, when false,
  `missing: "connection"`, and `effect: "reads" | "changes"` where it is known. A built-in that
  needs something this install or bot has not connected (the bot's email address, sending mail,
  the calendar, phone calling, a group to post to) is unavailable, decided by the same table the
  run uses to offer tools. The internal connector catalog tools are no longer returned.
- `RoutineChainRun` gains `trigger` (what started it, `test` for a test) and `failedNodeId` (the
  first node that failed).
- The editor's graph issues include a warning on each Action node whose tool is unavailable,
  marked `warning: true`; a warning never blocks Turn on, Update or Test.

All contract changes add optional fields, except one new issue `code` value (`tool`), which only
the editor read reaches and which no client validates or branches on.

Out of scope: any web or mobile UI (the next change), step summary lines (the canvas composes
them from labels the server already sends), "Run again from the failed step", tree (non-graph)
routine runs beyond the two new run fields, and making phone calls available to routine steps.

## Capabilities

### New Capabilities

- `routines/routine-run-facts`: what a graph run, its nodes and the step tool list tell the
  editor beyond the run engine itself.

### Modified Capabilities

None; `routines/routine-graph-runs` keeps its behavior and this adds to what it reports.

## Impact

- `packages/contracts/src/routines/`: optional fields on node states, runs, step tools and graph
  issues.
- `packages/adapters/src/routines/chain/`: graph runs record approvals, previews and Ask me
  timing; run views carry `trigger` and `failedNodeId`.
- `packages/adapters/src/runs/`: the routine tool step reports an approval pause and its preview;
  the tool selection's connection gates become one table both runs and the editor read.
- `apps/api/src/routes/routine-chains.ts`, `routine-graphs.ts`: `stepTools` availability and
  issue warnings.
- No migration.
