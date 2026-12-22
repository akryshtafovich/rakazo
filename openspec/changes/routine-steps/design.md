# Design

## Context

A routine is one row in `routines` with one `prompt`. A timer claims the row in
`wakeRoutine` (`packages/adapters/src/runs/assembly/run-routines.ts`) and creates one `tasks` row
and one `runs` row with `trigger: "routine"`. An event (webhook, Git, email, chat message) does not
create a routine run: `deliverWebhookEvent` posts one user message to the bot that lists every
matched routine's prompt, so those runs carry no `routineId`.

The product already collects a run's result when it settles: the background helper
(`packages/adapters/src/tasks/background-helpers.ts`) is returned from `run-complete.ts`,
`run-fail.ts` and `run-lifecycle.ts`, guarded by `runs.botOutcomeReturnedAt`, and
`job-reconciler.ts` returns any outcome a crash left behind. Steps reuse that return path. They do
not reuse the helper's hidden thread: a bot step that needs an approval would ask where nobody
looks. A step runs in its bot's normal chat with the owner (`routineHomeThreadId`), as routine
runs do today, under a quiet trigger.

## Goals / Non-Goals

**Goals:** chains of bot, condition, ask-me and send steps; any of the owner's bots per step;
durable waits; at-most-once sends; draft and live versions; old routines unchanged.

**Non-Goals:** screens (later changes), building from words, the owner's own mailbox, loops,
parallel branches (a condition runs one branch), per-step retries beyond what runs already do.

## Decisions

### Storage

- `routines.steps jsonb NULL`: the live chain. `NULL` means a routine from before steps; it reads
  as one bot step built from `prompt`, `botId`, the model columns and `notify`, and keeps the old
  run path exactly. A routine gets `steps` only when it is saved through the new step RPCs.
- `routines.draftSteps jsonb NULL` and `routines.liveVersion int NOT NULL DEFAULT 0`. A routine
  created as a draft has `liveVersion = 0`, `active = false` and an empty `prompt`; Turn on and
  Update copy `draftSteps` to `steps`, increment `liveVersion` and clear `draftSteps` in one
  statement guarded by the version read, so two Updates cannot both win.
- `routine_chain_runs`: `id, spaceId, routineId, userId, botId, version, steps jsonb (snapshot of
  the chain it runs), state jsonb (per step: status, result, reason, startedAt, endedAt, runId),
  status (running | waiting | completed | failed | stopped | declined), test boolean, event jsonb
  (what started it: kind, summary text, and for email the message id and sender), waitingStepId,
  createdAt, updatedAt, finishedAt`. Indexes `(spaceId, routineId, createdAt desc)` and
  `(spaceId, userId, status)`. Row security like `routine_items`: a tenant policy and a system
  policy.
- `runs.routineChainRunId text NULL` and `runs.routineStepId text NULL`, indexed together, so a
  settled step run finds its chain run. All additions are nullable or defaulted: the previous
  release ignores them during a deploy.

Alternative considered: one table row per step. The chain snapshot and per-step state are always
read and written together under one row lock, so a json column on the chain run is simpler and
keeps advancing to one locked row.

### The chain model lives in core

`packages/core/src/routines/routine-chain.ts` holds pure functions with unit tests: the step
schema lives in contracts, and core has `legacyChain(routine)`, `validateChain`, and
`nextSteps(steps, state)`, which walks the chain from the top using recorded states and returns
the next step to start, or that the run waits, ends, or failed. Branches rejoin by default; a
branch marked `end` ends the run.

### Running a step

`packages/adapters/src/routines/chain/`:

- `startChainRun(deps, routine, event, { test })` inserts the chain run, then advances it.
- `advanceChainRun(deps, chainRunId)` locks the chain run row `FOR UPDATE`, asks `nextSteps`, and
  in the same transaction records the decision:
  - bot step or condition: in the step bot's chat with the owner (`routineHomeThreadId`), a task
    whose prompt
    comes from `routine-step.prompt.ts` (the step's instruction, the start event, and the earlier
    results), and a run with `trigger: "routine_step"`, `routineId`, `routineChainRunId`,
    `routineStepId`, the step's model pin, and `clientNonce routine-step:<chainRunId>:<stepId>`;
    a condition runs on the routine's own bot with a prompt that asks for Yes or No first;
  - ask-me step: sets the chain run to `waiting` with `waitingStepId`;
  - send step: records the step as sending; the delivery happens after commit (below);
  - end: sets the final status.
    After commit it wakes the new run, or delivers the send, and publishes the `routines` space
    change so clients re-read.
- The `routine_step` trigger is quiet: non-conversational, reads no chat history, marks nothing
  unread and sends no finish notification. Approvals and questions still show in that chat.
- `settleChainStep(deps, run, outcome)` is called next to `returnHelperOutcome` in
  `run-complete.ts`, `run-fail.ts` and `run-lifecycle.ts` when `run.trigger === "routine_step"`,
  and by the reconciler for settled step runs with `botOutcomeReturnedAt IS NULL`. It claims
  `botOutcomeReturnedAt`, records the step's result (or, for a condition, Yes or No parsed from
  the first word; anything else fails the step), and calls `advanceChainRun`.

`routine_step` joins the non-conversational, background triggers: it sends no finish
notification, takes no steering, and reads no chat history.

### Sends happen at most once

A send step's delivery uses a key `routine-send:<chainRunId>:<stepId>`: email through
`sendBotEmailCore` with that `idempotencyKey`; chat by creating the bot message with that
`clientNonce` in the routine's home thread; a notification through `notifyRun` after the step is
recorded done. The step is marked done in the transaction that records the result, and the key
makes a replay a no-op. A test run never calls a sender; it records "would …" with the target.

### Durability

Following AGENTS.md: every `advanceChainRun` that leaves the run `running` records a keyed backup
job `routine.chain:<chainRunId>` in the same transaction, run-at the step's attempt timeout plus a
margin; success deletes it, a clean failure moves it to now. The job calls `advanceChainRun`,
which is idempotent: a step that already has a live run is left alone. A waiting chain run has no
job; the answer wakes it. Step runs themselves are ordinary runs and recover as runs do today.

### Answering

`routines.answer({ chainRunId, yes, result? })` checks the caller is the routine owner, and in one
transaction moves the chain run from `waiting` to `running` (yes, storing the edited result on the
ask-me step) or to `declined` (no), guarded by `status = 'waiting'`; a second answer finds no row
to update and returns `alreadyAnswered`. Then it advances. A waiting run never expires on its own
in this change; the routine's next occurrence does not supersede it.

### Starting chain routines

- Timer: `wakeRoutine` claims the routine as today; when `steps` is not null it calls
  `startChainRun` with the live chain instead of creating a task and run.
- Events: where inbound routines are matched (`storedRoutinesStartedBy`), routines with `steps`
  are split off and each starts its own chain run with the event; routines without `steps` keep
  going through `deliverWebhookEvent` unchanged.
- Failure pause and backoff count a failed chain run like a failed routine run; a test chain run
  counts toward nothing.

### Contracts and RPCs

`RoutineSchema` gains `steps` (always present: the live chain, or the one built from the prompt),
`draftSteps`, and `live` (whether a live version exists). New RPCs on `routinesRpc`: `saveDraft`,
`publish` (Update and Turn on), `discardDraft`, `createDraft`, `test`, `answer`, `chainRuns`
(history of one routine), and `waiting` (every waiting run of the caller across their bots).
Existing `create`, `update`, `testRun` and `history` keep their behavior for routines without
`steps`; `update` of `prompt` on a routine with `steps` is refused with a client error that says to
use steps.

## Risks / Trade-offs

- **Deploy window.** During a deploy the previous release may claim a routine that has `steps`
  and run its `prompt`. Chain routines can only be made through the new RPCs, which the previous
  release does not serve, and a draft-only routine is off, so the window only affects routines
  created after the new release is live and before the old one stops. Accepted.
- **A step waits behind an active run in its bot's chat**, as routine runs do today.
- **Test runs use real tools in bot steps**, as the spec says; the screen must say so.
- **Conditions cost a model call.** Accepted; a cheap model can be pinned on the step later.

## Migration Plan

1. Migration adds the columns, the table, its indexes and row security. Nothing is backfilled.
2. Release with the engine and RPCs; old routines are untouched.
3. Rollback: the previous release ignores the new columns and table. Chain routines stop running
   until the release returns; their rows stay.

## Open Questions

None that block this change. The Routines screens decide later how the waiting list and test
samples look.
