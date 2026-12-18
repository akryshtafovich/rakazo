# Proposal

## Why

A routine made of steps runs each step as a bot run with the `routine_step` trigger. The guards
against text someone else wrote are keyed to the `webhook` trigger: a built-in tool that changes
something asks first in a webhook run, Auto Review judges a webhook run's calls only on the
owner's own words, and an approval card a webhook run posts expires unanswered. A chain started
by a webhook, a GitHub event, an inbound email, a chat-app message or a change watch carries that
same outside text into every step, yet its steps get none of these guards. A message to the
bot's address could ask a step to change the bot's memory or instructions, and the step's own
task, which holds the message, would count as the owner's request.

## What Changes

- A chain run already stores what started it (`startEvent.kind`). A start the owner made (a
  schedule, Run now, a test on a sample they typed) is owner-started; every other kind, including
  any kind added later, is an outside start.
- Every step run of a chain an outside event started is judged by action approval and tool review
  exactly as a webhook run is today: built-in writes ask first, Auto Review sees only the owner's
  words (the step's instruction or question, as saved when the chain started), and its approval
  cards expire like any unattended run's. No new policy: the step is judged under the `webhook`
  trigger by the existing checks.
- The step prompt says plainly that the block holding what started the run is data, not the
  owner's instructions. The event text already sits escaped inside that block.
- Steps of chains the owner started keep their current treatment.

No schema change: the flag is read from the chain run's stored start event.

Out of scope: tool selection for steps (which tools a step is offered), bot-management and
owner-settings tools in steps (a step is refused them today and still is), schedule and change
watch starts of chains (not wired yet; the rule already covers them when they are), the Ask me
step's own expiry, and webhook-specific wording in progress messages and memory recall.

## Capabilities

### New Capabilities

- `routines/routine-step-trust`: how much a step run of a routine is trusted, by what started its
  chain.

### Modified Capabilities

None.

## Impact

- `packages/core/src/runs/action-approval.ts`: which chain starts are the owner's, and the trigger
  a run is judged under.
- `packages/adapters/src/runs/assembly`: the run's judged trigger and, for an outside step, the
  owner's words, loaded once per attempt.
- `packages/adapters/src/runs/tools/run-tool-gate.ts`, `run-tool-review.ts`: use the judged
  trigger.
- `packages/adapters/src/routines/chain/routine-step.prompt.ts`: one sentence of framing.
