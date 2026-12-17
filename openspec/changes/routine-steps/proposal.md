# Proposal

## Why

A routine today is one prompt that one bot runs when a trigger fires. People want routines they
assemble from steps: one bot reads the email, a condition decides, another bot writes the reply,
the owner approves it, and the result goes out. Nothing in the engine can hand work from one bot
to another, branch, or wait for the owner, so a builder on screen would have nothing to run. This
change builds that engine first; the Routines section, building by talking and the phone come in
later changes on top of it.

## What Changes

- A routine holds a chain of steps instead of one prompt. Kinds of step: a bot step (any of the
  owner's bots, with its own instruction and model), a condition with Yes and No branches that
  meet again after it, an "ask me" step that waits for the owner, and a send step (chat, email to
  the owner or the sender, notification). The trigger stays as it is today and becomes the
  start of the chain.
- Every existing routine reads as a chain of one bot step with its current bot, prompt, model
  and notify setting, and keeps running unchanged. Nothing is rewritten in place.
- A run goes step by step. Each step's result is kept and handed to the next step. A condition
  runs one branch and marks the other as skipped. A failed step stops the run and records which
  step failed and why.
- An "ask me" step pauses the run in the database and lists it as waiting for the owner. Several
  runs can wait at once. The owner answers yes or no; yes resumes the run where it stopped, no
  ends it. A waiting run survives a server restart.
- A send step happens at most once per run, even when the run is retried or resumed twice.
- A test run walks the same chain on a sample event and never sends, posts, notifies or changes
  anything outside the run; send steps report what they would have done.
- A routine keeps a live version and a draft. Edits change the draft only; Update makes the draft
  live, Discard drops it. A new routine starts as a draft and is off until turned on. Runs always
  use the live version that was current when they started.
- Run history records, for every run, the version it ran and each step's state and result.

Out of scope for this change: any new screen (the Routines section, the builder and the phone
come in later changes), building a routine from words, reading the owner's own mailbox (email
still starts a routine only when mail reaches the bot's own address), more than one start per
routine beyond what triggers already allow, end dates, and loops.

## Capabilities

### New Capabilities

- `routines/routine-steps`: what a routine's chain may contain, how it is validated, and how a
  one-prompt routine reads as a chain.
- `routines/routine-step-runs`: how a run moves through the chain: results handed between steps,
  branches, waiting for the owner, failure, at-most-once sends, test runs, and run history.
- `routines/routine-versions`: draft and live versions of a routine: editing, Update, Discard,
  turning on, and which version a run uses.

### Modified Capabilities

None; no routine capability has a spec yet.

## Impact

- `packages/contracts/src/routines`: step and version schemas, RPC inputs and outputs for
  drafts, Update, Discard, answers and test runs.
- `packages/db`: new columns or tables for steps, versions, step runs and waits, written so the
  previous release keeps working beside them during a deploy.
- `packages/core/src/routines` and `packages/adapters/src/routines`, `packages/adapters/src/runs`:
  the step runner, the durable wait and resume, and at-most-once sends.
- `apps/api/src/routes/routines.ts`: handlers for the new RPCs and a narrow notification topic
  when a run starts or stops waiting.
- Existing web and mobile routine screens keep working on one-step routines; they gain no new UI
  in this change.
