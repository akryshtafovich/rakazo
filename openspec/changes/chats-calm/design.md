# Design

## Context

Web renders the roster from `spaces.list` / `bots.list` (now with `presence` and `needsYou`), the
transcript from thread snapshots (steps blocks now carry `summary`), and approval cards from `ask`
blocks (now with `ability`). Answers go through `threads.answer`, which accepts `reason`, `edited`
and `alwaysFor: "bot"` and returns `ability` when it changed one. `bots.abilities`,
`bots.setAbility`, `bots.changes` and `bots.suggestName` exist.

## Decisions

- **Status word in one function.** `botStatusWord(bot, failed)` in `components/clay/chat-words.ts`
  reads `presence.state` and falls back to the run status for older servers. Header, row and panel
  call it. The activity words ("Thinking…", "On its computer") go: one word per state.
- **Needs you is a list concern.** `space-sidebar.ts` pulls bots with `needsYou` out of their
  groups into a leading group (`key: "needs-you"`), sorted by `since`. When it exists the next
  heading reads "Recent". Rows inside every other group are ordered by `updatedAt`, newest first;
  pinned tiles and sections stay. Because order is by recency, dragging within a list and
  Alt+Arrow reordering go; dragging into another section stays.
- **Work line.** `ToolActivityDisclosure` takes the block. Live: `toolWorkDoing(steps)` plus a
  timer from the message's `createdAt` (a `useNow` tick each second, only while live). Done:
  `summary ?? toolWorkSummary(steps)`. Steps use `toolStepWords`. These words come from core in
  English, as the server's labels already do. Thinking blocks stay hidden.
- **Approval answers.** `onAnswer` gains an options bag `{ reason, edited, alwaysFor }` passed
  straight to `threads.answer`. The email draft card is one `ApprovalDraftCard` that shows the
  values read-only until Edit. "Always" sends the bot's own draft (the server refuses `edited`
  with `always`), so it is hidden while editing.
- **Refusal reason through the composer.** Don't send stores a pending decline
  (`{ messageId, runId, botName }`) in a small store the composer reads. While set, the
  placeholder changes, the composer is focused, and Send answers the card with `deny` and
  `reason` instead of sending a message. "Just don't send" answers `deny` alone. Switching chats
  clears it.
- **Abilities page** reads `bots.abilities` and writes `bots.setAbility` with an optimistic level
  that rolls back on error. The settings row value lists the app names.
- **Changes list** reads `bots.changes` filtered to `instructions` changes. Restore uses the
  existing `bots.restoreInstructions` with the entry's `versionId`. See message navigates to
  the chat with the message id.
- **Composer.** The composer model picker, its preference toggle on web and its shortcuts go;
  the shared preference field stays for mobile. The voice-call button that replaced Send moves
  to the chat header.
- **Create bot.** The dialog drops the pocket preview and shape grid; a row of colour swatches
  stays optional. The name follows `bots.suggestName({ job })`, debounced, until typed. `job` is
  sent; `description` is not asked.

## Risks / Trade-offs

- Recency order removes manual ordering inside a list; people who sorted by hand lose that.
  Sections and pins remain for grouping.
- A refusal reason is not stored on the card, so after a reload the folded line no longer shows
  it (the bot did receive it).
- Undo after "always" knows the previous level only in the session that pressed it; after a reload
  Undo sets the action to Ask, which is what a card that asked implies.

## Needs server work (not done here)

- Keep the refusal `reason` on the answered ask block so the folded line can show it after reload.
- `bots.changes` for abilities and the computer and sharing settings (not recorded today).
- A plain-language live line per step is English-only from core; translated work words need a
  catalog the apps can translate.

## Declutter result

Conversation screen, counted like the review (rail, list header, list footer, chat header,
composer): persistent controls 22 → 18 (6, 4, 2→1, 2→3, 5→4); the call moved from the composer
to the header and the meetings button shows only where recording works. Words in the chrome that
are not content: "Personal", "Connect apps", "Rakazo · hash", the model name and thinking level,
then none. Hues in the chrome outside ink and grey: 2 → 1 (the unread dot); bot names over their
messages keep the bot's colour as before. Screenshots come from `apps/web/e2e/fixtures/chats-calm`
(`?view=chat|working|approval|always|declined|settings|abilities|create`, `&theme=light`).
