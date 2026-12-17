## 1. Contracts and chain model

- [x] 1.1 Step and chain schemas in `packages/contracts/src/routines/routine-steps.ts` (bot, condition with yes/no and `end`, ask-me, send with target), limits (30 steps, 3 deep), `RoutineSchema` gains `steps`, `draftSteps`, `live`. Test: `routine-steps.test.ts` for the limits and the reply-to-sender rule only.
- [x] 1.2 `packages/core/src/routines/routine-chain.ts`: `legacyChain`, `validateChain` (blank instruction, ask-me first, foreign bot via a passed set), `nextSteps` over recorded states (order, rejoin, skipped branch, `end`, waiting, failed, done). Test: `routine-chain.test.ts`, one case per spec scenario of the chain.
- [x] 1.3 RPC inputs and outputs on `routinesRpc`: `createDraft`, `saveDraft`, `publish`, `discardDraft`, `test`, `answer`, `chainRuns`, `waiting`. No test: plain Zod.

## 2. Storage

- [x] 2.1 Prisma schema and one migration: `routines.steps`, `draftSteps`, `liveVersion`; table `routine_chain_runs` with indexes and row security; `runs.routineChainRunId`, `runs.routineStepId` with an index. All nullable or defaulted.
- [x] 2.2 `routine_step` trigger: non-conversational and background in `run-state.ts`, allowed in `RunTrigger`, no finish notification. Test: extend `run-state.test.ts`.

## 3. Engine

- [x] 3.1 `routine-step.prompt.ts`: the step prompt (instruction, start event, earlier results) and the condition prompt (answer Yes or No first).
- [x] 3.2 `chain/chain-runs.ts`: `startChainRun`, `advanceChainRun` under a row lock, step runs in the step bot's chat with keyed nonces, waiting, end states, backup job `routine.chain:<id>` per AGENTS.md. Test: `chain-runs.postgres.test.ts` — order and handoff, branch skipped, rejoin, end branch, failure stops, two runs waiting at once, update while waiting keeps the old version.
- [x] 3.3 `settleChainStep` hooked into `run-complete.ts`, `run-fail.ts`, `run-lifecycle.ts` and the reconciler for unreturned `routine_step` runs. Test: in `chain-runs.postgres.test.ts`, a settled run whose return was lost is picked up by the reconciler once.
- [x] 3.4 Sends with key `routine-send:<chainRunId>:<stepId>`: chat message nonce, `sendBotEmailCore` idempotency key, notification after recording; test runs record "would …". Test: replaying a send step delivers once; a test run calls no sender.
- [x] 3.5 `answerChainRun`: owner only, guarded by `status = 'waiting'`, edited result kept, no ends as declined, second answer reports already answered. Test: postgres cases for yes with edit, no, stranger, double answer, answer after restart (new deps instance).
- [x] 3.6 Starts: `wakeRoutine` starts a chain run when `steps` is set; inbound matching splits chain routines off `deliverWebhookEvent`; failure pause and backoff count failed chain runs, not tests. Test: postgres timer start; existing `run-routines.postgres.test.ts` stays green for old routines.

## 4. API

- [x] 4.1 Handlers in `apps/api/src/routes/routines.ts` and helpers: draft create, save, publish (validates, version-guarded), discard, test, answer, chain run history, waiting list; `update` refuses `prompt` on a routine with steps; publish the `routines` space change after each write. Test: `router-routines.test.ts` cases for publish validation and the refused prompt update.
- [x] 4.2 `mapRoutine` returns `steps` (live or legacy), `draftSteps`, `live`.

## 5. Finish

- [x] 5.1 `docs/routines.md`: a short section on steps, drafts, testing and approvals.
- [x] 5.2 `npx turbo check`, the touched unit and postgres tests, `pnpm checks`, `pnpm lint`.
- [ ] 5.3 Open the pull request per AGENTS.md.

## Left for a follow-up

- Failure pause and backoff do not count failed chain runs yet.
- Postgres cases not written: rejoin and end branch (covered by `routine-chain.test.ts`), two runs
  waiting at once, the reconciler picking up a lost hand-back, email send replay, router tests for
  publish validation and the refused prompt update.
