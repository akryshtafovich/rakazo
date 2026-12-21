# Tasks

- [x] 1 Bot panel header flows its tabs below the name and wraps the status; verify on a live screenshot with a two-line name and a sleeping computer.
- [x] 2 Approval cards drop a failed checker's reason; verify in `executor-readonly-approval.test.ts` (judge error shows no "Checker", judge ask shows its reason).
- [x] 3 Hide stored routine created/updated/deleted rows; verify in `message-visibility.test.ts` (ended and webhook rows stay).
- [x] 4 Space before a failed step's label; verify by typecheck (markup only).
- [x] 5 Read the bot only for an own Allow; verify with `bot-abilities.postgres.test.ts`.
- [x] 6 Executor fixtures mock `chatGroup.findFirst` and `botAbilityRule.findMany`; verify with the whole `packages/adapters/src/runs` folder.
