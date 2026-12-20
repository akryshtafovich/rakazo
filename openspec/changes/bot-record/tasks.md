# Tasks

No UI beyond keeping the web compiling; the Chats redesign reads these fields next.

## 1. Contracts

- [x] 1.1 Optional `presence` and `needsYou` on `BotSchema`, picked into `SpaceBotSchema`; `BotChangeSchema`; `bots.changes`, `bots.suggestName`; `CreateBotInput.job`; steps `summary`; profile and work keys in `BotSettingsValuesSchema`. No test: plain Zod fields.

## 2. Status and needs you

- [x] 2.1 `botPresence` in core. Test: `bot-presence.test.ts` (each state, dismissed failure, computer asleep).
- [x] 2.2 Roster reads add `presence` and `needsYou`. Test: `bot-record.postgres.test.ts` "reports a waiting bot's ask and presence".

## 3. Change record and undo

- [x] 3.1 Migration and Prisma model `bot_changes`; space transfer lists it. Test: the transfer table check.
- [x] 3.2 `recordBotChange` and `commitBotUpdate({ change })`; bots routes pass `settings`. Test: `bot-record.postgres.test.ts` "records a settings rename and a restore with their source".
- [x] 3.3 `update_bot` records `chat` changes and posts one `settingsUpdate` card over every changed field; approved instruction writes record. Test: `run-tools-fleet.test.ts` "ownSettingsCard"; postgres record test for source.
- [x] 3.4 `bots.changes` route. Test: same postgres test reads through the repository.
- [x] 3.5 Instructions from `update_bot` are always held for a person, Never ask included. Test: `executor-readonly-approval.test.ts` "only proposes instructions in a %s run, and sets them once the owner presses Update".

## 4. Run summaries

- [x] 4.1 `tool-work-words.ts` in core. Test: `tool-work-words.test.ts`.
- [x] 4.2 `completedRunBlocks` stamps `summary`. Test: existing `completedRunBlocks` test extended.

## 5. Create by job

- [x] 5.1 `job` stored as instructions; intro skipped with instructions. Test: `bot-record.postgres.test.ts` "creates a bot by its job".
- [x] 5.2 `suggestBotName` in core and `bots.suggestName`. Test: `bot-name-pool.test.ts`.

## 6. Transcript hygiene

- [x] 6.1 Routine notices post only `ended` and webhook rows. Test: `routine-notice.test.ts` updated.
- [x] 6.2 `readableJsonText` and its use in `postInRoutineChat`. Test: `readable-json.test.ts`.
