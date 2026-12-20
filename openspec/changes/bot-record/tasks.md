# Tasks

No UI beyond keeping the web compiling and hiding the first-chat question for a bot that has a
job; the Chats redesign reads these fields next.

## 1. Contracts

- [ ] 1.1 Optional `presence` and `needsYou` on `BotSchema`, picked into `SpaceBotSchema`; `BotChangeSchema`; `bots.changes`, `bots.suggestName`; `CreateBotInput.job`; steps `summary`; profile and work keys in `BotSettingsValuesSchema`. No test: plain Zod fields.

## 2. Status and needs you

- [ ] 2.1 `botPresence` in core. Test: `bot-presence.test.ts` (each state, dismissed failure, computer asleep).
- [ ] 2.2 Roster reads add `presence` and `needsYou`. Test: `bot-record.postgres.test.ts` "reports a waiting bot's ask and presence".

## 3. Change record and undo

- [ ] 3.1 Migration and Prisma model `bot_changes`; space transfer lists it. Test: the transfer table check.
- [ ] 3.2 `recordBotChange` and `commitBotUpdate({ change })`; bots routes pass `settings`. Test: `bot-record.postgres.test.ts` "records a settings rename and a restore with their source".
- [ ] 3.3 `update_bot` records `chat` changes and posts one `settingsUpdate` card over every changed field; instruction writes post an undoable card and record. Test: `run-tools-fleet` test for the card; postgres record test for source.
- [ ] 3.4 `bots.changes` route. Test: same postgres test reads through the repository.

## 4. Run summaries

- [ ] 4.1 `tool-work-words.ts` in core. Test: `tool-work-words.test.ts`.
- [ ] 4.2 `completedRunBlocks` stamps `summary`. Test: existing `completedRunBlocks` test extended.

## 5. Create by job

- [ ] 5.1 `job` stored as instructions; intro skipped with instructions. Test: `bot-record.postgres.test.ts` "creates a bot by its job".
- [ ] 5.2 `suggestBotName` in core and `bots.suggestName`. Test: `bot-name-pool.test.ts`.
- [ ] 5.3 Web first chat hides the question when the bot has instructions. No test: one condition.

## 6. Transcript hygiene

- [ ] 6.1 Routine notices post only `ended` and webhook rows. Test: `routine-notice.test.ts` updated.
- [ ] 6.2 `readableJsonText` and its use in `postInRoutineChat`. Test: `readable-json.test.ts`.
