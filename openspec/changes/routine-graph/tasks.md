## 1. Contracts (done in the first half)

- [x] 1.1 `packages/contracts/src/routines/routine-graph.ts`: node, edge, graph, layout and node state schemas, caps, structural checks (one Start, ports, one line per Condition port, dangling and duplicate lines, cycles), `routineGraphOrder`, `ROUTINE_GRAPH_STEPS_SENTINEL`. Test: `routine-graph.test.ts` for each structural refusal and the sentinel failing the tree schema.
- [x] 1.2 `routinesRpc.stepTools` output gains optional `label`, `group`, `fields`, `outputs`. No test: plain Zod.

## 2. Core (done in the first half)

- [x] 2.1 `packages/core/src/routines/graph/routine-graph-run.ts`: edge states, `nextRoutineNodes`, `routineGraphRunStatus`, `routineNodesToCancel`. Test: `routine-graph-run.test.ts` (one case per scenario of "Ready nodes start together", "A failure blocks only what depends on it", the status rules) and `routine-graph-run.property.test.ts` (P1 to P5).
- [x] 2.2 `routine-node-outputs.ts`: declared fields per kind and per trigger, `capRoutineNodeOutput`. Test: `routine-references.test.ts` covers the cap.
- [x] 2.3 `routine-references.ts`: parse, `fillRoutineReferences` (type kept for a whole reference, skipped node empty, missing field error), `routineInstructionData`. Test: `routine-references.test.ts`.
- [x] 2.4 `routine-graph-issues.ts`: `routineGraphIssues` (reachability, blanks, bots, reply to sender, references) and `dedupeRoutineNodeNames`. Test: `routine-graph-issues.test.ts`.
- [x] 2.5 `routine-graph-convert.ts`: `routineGraphFromChain` and `routineGraphLayout`. Test: `routine-graph-convert.test.ts` (rejoin, branch that ends, `{{previous}}` and `{{start}}` rewritten, layout by depth, legacy one-prompt routine).
- [x] 2.6 `packages/core/src/routines/actions/routine-actions.ts`: the catalog. No test in core: it is data. Whether entries match the real tools needs their schemas, which live in adapters, so that check is task 4.6; the issues tests cover the catalog's declared outputs.

Contracts keep `RoutineGraphLayoutSchema` unexported until the server reads it (the
unreferenced-exports check); export it with its first use. `RoutineNodeStateSchema` is exported
since 4.1.

## 3. Storage (server half)

- [x] 3.1 One migration: nullable `routines.graph`, `routines.draftGraph`, `routines.graphLayout`, `routine_chain_runs.graph`. No backfill. Test: none beyond the postgres suites below; the migration only adds nullable columns.
- [x] 3.2 Chain run status accepts `skipped` for a start refused by the cap; `RoutineChainRunSchema` gains `graph` and node states for graph runs. No test: plain Zod.

## 4. Engine (server half)

- [x] 4.1 `chain/graph-runs.ts` (done except the cap and its test): `startGraphRun` (lock the routine row, cap of 5, Start state done with its output from the event, snapshot the graph, sentinel in `steps`), `advanceGraphRun` (lock chain run row, `nextRoutineNodes`, start each node by kind, write `routineGraphRunStatus`, replace job `routine.chain:<id>` at the longest attempt timeout plus margin, delete it when the run ends). Test: `graph-runs.postgres.test.ts` cases: parallel start, merge waits for both, sibling finishes while another node waits, merge after a failed branch, cap refusal recorded as skipped.
- [x] 4.2 Settle a node: lock chain run first, then claim the `runs` row; accept while the run is `running`; a second delivery of a settled node re-runs the advance. Store bot output `{ result }`, condition `{ answer, reason }` (fail on no clear answer), action the tool payload object through `capRoutineNodeOutput`. Fix `settleChainStep` lock order for tree runs too. Test: postgres cases "same result delivered twice" and "two parallel nodes settle in concurrent transactions".
- [x] 4.3 Backup jobs: `routine.chain` handler re-evaluates graph runs; `routine.chain` with a `nodeId`, keyed `routine.node:<runId>:<nodeId>`, for sends (Ask me expiry is 4.8). Test: postgres case "crash after commit before advance" (commit a settle without advancing, run the job handler, next node starts).
- [x] 4.4 Prompts in `routine-step.prompt.ts`: bot and condition nodes get the instruction from `routineInstructionData` with each value and the start event as data blocks. Say in the PR whether an eval ran.
- [x] 4.5 Action nodes (done except the test-run case): `runFixedToolCall` returns the payload object; arguments from `fillRoutineReferences` (a reference error fails the node with its reason); `askFirst` forces an approval; tests describe writes as `Would run <label> with <arguments>`. Test: extend `chain-runs.postgres.test.ts` tool cases to a graph action, and a test run that does not call a write tool.
- [x] 4.6 `stepTools` adds catalog `label`, `group`, `fields`, `outputs` for builtin tools. Test: an adapters test that every catalog entry names a builtin tool and only fields in its input schema (`builtinAgentTools`).
- [ ] 4.7 Sends (done except the replay test): text and title from `fillRoutineReferences`, key `routine-send:<chainRunId>:<nodeId>`, output `{ sent }`. Test: replaying a send node delivers once.
- [x] 4.8 Ask me (waiting per node and `answerGraphNode` done; push, expiry, RPC and their tests open): waiting per node, push notification, 7 day expiry through the node job, `answer({ chainRunId, nodeId, yes, text? })` guarded per node. Test: postgres cases yes with edit (output `text`), no, double answer, expiry.
- [x] 4.9 `stopRun`: cancel node runs, mark `routineNodesToCancel` cancelled, status stopped. Test: postgres case stop with two running and one pending node.
- [ ] 4.10 Starts (done for timer, events and run by hand; the test covers a run written as the timer writes it, not the timer itself): timer, events and run-by-hand start a graph run when `graph` is set; tree routines unchanged. Test: postgres timer start of a graph routine; existing tree tests stay green.

## 5. API (server half)

- [x] 5.1 Handlers (built as `saveGraph` and `stopChainRun`): `saveGraphDraft` (schema, `dedupeRoutineNodeNames`, draft only), `publish` and `test` refuse while `routineGraphIssues` is not empty (client error listing them), `saveLayout` (no draft, no version), `stopRun`, `answer` with `nodeId`; create a routine as a graph with the sentinel in `steps`. Test: `router-routines.test.ts` cases for publish refused with issues and layout save without a draft.
- [x] 5.2 `routineView` adds `graph` (live graph, or the tree converted by `routineGraphFromChain`), `draftGraph`, `graphLayout` (stored, else `routineGraphLayout`); `steps` for a graph routine is its nodes in run order as flat steps for older mobile builds. Test: a router case that a tree routine reads with a converted graph.
- [x] 5.3 Waiting list includes graph runs with a waiting node. Test: postgres case with two Ask me nodes waiting in one run.

## 6. Finish

- [ ] 6.1 `docs/routines.md`: graphs, references, parallel runs, Stop and the cap.
- [ ] 6.2 `npx turbo check`, the touched unit and postgres tests, `pnpm checks`, `pnpm lint`.

## Notes from the server half

- 4.1 cap test: `graph-runs.postgres.test.ts` "records a sixth start ... as skipped".
- 4.5 test-run case: `graph-runs.postgres.test.ts` covers the stand-in output and its references.
- 4.6 test: `adapters/src/routines/chain/routine-actions.test.ts`.
- 4.8 and 4.9 tests: postgres cases for answering one of two waiting nodes, expiry and Stop.
- 5.1 to 5.3 tests: `testkit/src/product/routine-graph.postgres.test.ts` through the API (publish
  refused with issues, layout without a draft, a tree read as a graph, the waiting list per node,
  answer by node and without one, Stop). The router unit tests mock Prisma, so these run on
  Postgres instead.
- Still open: 4.7 (send replay test), 6.1 (docs).
