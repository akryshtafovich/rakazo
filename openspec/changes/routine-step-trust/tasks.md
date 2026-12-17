## 1. Policy

- [x] 1.1 `packages/core/src/runs/action-approval.ts`: `approvalTrigger(trigger, chainStart)` returns `webhook` for a `routine_step` run unless its chain start is a schedule, Run now or a test. Test: `action-approval.test.ts` cases for an email start, an unknown or missing start, an owner start, and a non-step trigger.

## 2. Run assembly and checks

- [x] 2.1 Load a step run's chain start and step once per attempt; put the judged trigger on `RunSource.approvalTrigger`, and for an outside step pass the step's saved instruction or question as the owner's words to the trust loaders. Test: none beyond 1.1 and 2.2; the loading is a lookup with no logic of its own. (`routines/chain/chain-step-trust.ts`)
- [x] 2.2 `run-tool-gate.ts` (built-in write gate, approval-card expiry) and `run-tool-review.ts` (owner's words only) use `ctx.source.approvalTrigger`. Test: `run-tool-gate.test.ts` case where an outside step's built-in write needs approval and an owner step's does not.

## 3. Prompt

- [x] 3.1 `routine-step.prompt.ts`: name the start block as data, not the owner's instructions. Test: `routine-step.prompt.test.ts` checks a closing tag in the event stays escaped inside the block.

## 4. Finish

- [x] 4.1 `npx turbo check`, the touched tests, `npx biome check`, `pnpm checks`.
