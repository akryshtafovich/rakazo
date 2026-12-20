# Tasks

## 1. Status and list

- [x] 1.1 One status word from `presence` in header, row and panel; verify with a unit test of `botStatusWord` for each state and the fallback (`chat-header.test.tsx`).
- [x] 1.2 "Needs you" group, oldest first, and recency order elsewhere in `space-sidebar.ts`; verify in `space-sidebar.test.ts` (two waiting bots, none waiting).
- [x] 1.3 Roster rows as heading plus list, neutral selection, ask line, and the lone Space name, build hash and "Connect apps" removed; verify on the fixture screenshot (markup is static, no test).
- [x] 1.4 Row menu with six items and "+" with New bot and New group chat; verify on the fixture and by typecheck (static lists, no new test).

## 2. Transcript

- [x] 2.1 Work line from `summary` with live timer, plain steps, "Took" inside, failed runs open; verify in `ToolActivityDisclosure.test.tsx`.
- [x] 2.2 Remove the tool-activity preference and its toggle; verify by typecheck and the updated `tool-activity-view` tests.
- [x] 2.3 Remove "Copy id"; verify in `message-hover-actions.test.tsx`.

## 3. Approvals

- [x] 3.1 Email approval card with To, Subject, message, Edit in place sending `edited`, Send, Always for the bot, Don't send; verify in `OutgoingDraftCard.test.tsx`.
- [x] 3.2 "Always let <bot> <action>" on other approval cards with `ability`, folded line with Undo and Change; verify in `AskCard.test.tsx`.
- [x] 3.3 Decline reason through the composer; verify in `use-composer-actions.test.tsx` that Send answers `deny` with `reason`.
- [x] 3.4 Instruction card Update / Edit / Not now and folded "Instructions updated · Undo · Open"; verify in `AskCard.test.tsx`.

## 4. Bot settings

- [x] 4.1 "What <bot> can do" page with radio groups replacing the tools dropdown; verify in `bot-panel.test.tsx` (choose Allow calls `setAbility`).
- [x] 4.2 Settings order: instructions, four rows, tiles without the standing sentence; verify on the fixture screenshot.
- [x] 4.3 Instructions "Changes" list with source, See message and Restore; verify in `instruction-settings.test.tsx`.

## 5. Composer and create

- [x] 5.1 Composer without the model picker; call button in the chat header; verify by typecheck and `composer.test.tsx`.
- [ ] 5.2 Create dialog job-first with chips, suggested name, optional colour, Import; verify in `create-bot-dialog.test.tsx`.

## 6. Checks and screenshots

- [ ] 6.1 Static chats fixture under `apps/web/e2e/fixtures/` with list, transcript, approval, settings, abilities and create states; screenshots at 1440x900 in both themes.
- [ ] 6.2 Declutter pass from the screenshots; record element and colour counts before and after.
- [ ] 6.3 Vitest on touched files, `npx turbo check --concurrency=2`, biome on changed files, bundle budgets if checked.
