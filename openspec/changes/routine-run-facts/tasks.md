# Tasks

Builds on `routine-graph`. No UI; the canvas change (`routine-canvas-compact`) reads these fields.

## 1. Contracts

- [x] 1.1 Optional `approval`, `preview`, `expiresAt`, `notifiedAt` on `RoutineNodeStateSchema`; `trigger` and `failedNodeId` on `RoutineChainRunSchema`; `available`, `missing`, `effect` on `stepTools` items; code `tool` and `warning` on `RoutineGraphIssueSchema`. No test: plain Zod fields.

## 2. Held approvals

- [x] 2.1 `runFixedToolCall` says when a pause is an approval; the turn records the node `waiting` with `approval.id` and publishes the signal. Test: `graph-runs.postgres.test.ts` "shows an action held for approval as waiting, answers it, and runs it on".
- [x] 2.2 `graphActionCall` accepts the held node of its own run and the turn sets it `running` again before the call; lost-run repair covers held nodes. Test: same case.
- [x] 2.3 `routines.answer` with a held Action's id answers its card (`allow`/`deny`) in the run's thread and wakes the run. Test: same case.

## 3. Previews and Ask me timing

- [x] 3.1 Test Send keeps `stub` and `preview`. Test: `graph-runs.postgres.test.ts` "keeps what a test's send would have sent, and tells the owner an Ask me waits".
- [x] 3.2 Stubbed write Action keeps `preview` from its fields. Test: the existing stand-in case extended with `preview`.
- [x] 3.3 Ask me records `expiresAt` at start and `notifiedAt` after its notice; `notifyRun` says whether it handed one over. Test: the parallel-actions case asserts `expiresAt`; the test-send case asserts `notifiedAt`.

## 4. Step tools

- [x] 4.1 Move the five connection gates of `selectBuiltinToolsForRun` into one table that runs and `stepTools` read. Test: existing `run-tool-selection.test.ts` keeps passing (behavior unchanged).
- [x] 4.2 `stepTools` returns `available`, `missing`, `effect`, and drops the catalog meta-tools. Test: `packages/testkit/src/product/routine-graph.postgres.test.ts` "says which step tools can run here, and warns of one that cannot without blocking"; meta-tool filtering in `step-tools.test.ts`.

## 5. Run facts and warnings

- [x] 5.1 `chainRunView` adds `trigger` and `failedNodeId`. Test: `graph-runs.postgres.test.ts` failed-branch case asserts `trigger` and `failedNodeId`; the test-send case asserts `trigger: "test"`.
- [x] 5.2 The editor read adds a `tool` warning per Action whose tool is unavailable; tests and Turn on ignore warnings. Test: the same testkit case reads the editor view and tests the routine.

## 6. Finish

- [x] 6.1 `npx turbo check`, lint, `pnpm checks`, the routines suites.
