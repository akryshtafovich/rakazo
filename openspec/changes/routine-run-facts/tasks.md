# Tasks

Builds on `routine-graph`. No UI; the canvas change (`routine-canvas-compact`) reads these fields.

## 1. Contracts

- [ ] 1.1 Optional `approval`, `preview`, `expiresAt`, `notifiedAt` on `RoutineNodeStateSchema`; `trigger` and `failedNodeId` on `RoutineChainRunSchema`; `available`, `missing`, `effect` on `stepTools` items; code `tool` and `warning` on `RoutineGraphIssueSchema`. No test: plain Zod fields.

## 2. Held approvals

- [ ] 2.1 `runFixedToolCall` says when a pause is an approval; the turn records the node `waiting` with `approval.id` and publishes the signal. Test: `graph-runs.postgres.test.ts` "shows an action held for approval as waiting, answers it, and runs it on".
- [ ] 2.2 `graphActionCall` accepts the held node of its own run and the turn sets it `running` again before the call; lost-run repair covers held nodes. Test: same case.
- [ ] 2.3 `routines.answer` with a held Action's id answers its card (`allow`/`deny`) in the run's thread and wakes the run. Test: same case.

## 3. Previews and Ask me timing

- [ ] 3.1 Test Send keeps `stub` and `preview`. Test: `graph-runs.postgres.test.ts` "keeps what a test's send would have sent".
- [ ] 3.2 Stubbed write Action keeps `preview` from its fields. Test: the existing stand-in case extended with `preview`.
- [ ] 3.3 Ask me records `expiresAt` at start and `notifiedAt` after its notice; `notifyRun` says whether it handed one over. Test: the existing parallel-actions case asserts both.

## 4. Step tools

- [ ] 4.1 Move the five connection gates of `selectBuiltinToolsForRun` into one table that runs and `stepTools` read. Test: existing `run-tool-selection.test.ts` keeps passing (behavior unchanged).
- [ ] 4.2 `stepTools` returns `available`, `missing`, `effect`, and drops the catalog meta-tools. Test: `apps/api` routine routes Postgres test "says which step tools can run here".

## 5. Run facts and warnings

- [ ] 5.1 `chainRunView` adds `trigger` and `failedNodeId`. Test: `graph-runs.postgres.test.ts` failed-branch case asserts `failedNodeId`, a test run asserts `trigger: "test"`.
- [ ] 5.2 The editor read adds a `tool` warning per Action whose tool is unavailable; tests and Turn on ignore warnings. Test: the stepTools route test reads the editor view and tests the routine.

## 6. Finish

- [ ] 6.1 `npx turbo check`, lint, `pnpm checks`, the routines suites.
