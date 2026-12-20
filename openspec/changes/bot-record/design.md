# Design

## Context

The roster comes from `readBotViews` (`bots.list`, `bots.get`) and `listSpaceBotsForSpaces`
(`spaces.list`) in `packages/db/src/bots/bot-repository.ts`. Both already read each bot's active
runs and latest run. Settings writes go through `commitBotUpdate`, except the `update_bot`
profile write (`updateOwnBotFromTool`) and its instruction write (`commitOwnInstructions`).
Instruction versions live in `bots.instructionHistory` (20 kept) and `bots.restoreInstructions`
already restores one. Steps blocks carry humanized tool names as labels; the label is also the
key that matches calls to steps, so it cannot change. Apps re-read the roster on a content-free
signal that fires after any event in a chat of theirs (`followRosterChanges`), which posting an
ask and changing a run's status both write.

## Decisions

- **Presence is computed, not stored.** A pure function in `@rakazo/core` maps the primary active
  run, the undismissed run error and the computer to `{ state, since, computerAsleep }`. The
  active-run selection adds `startedAt`/`createdAt` for `since`. Whether a computer runs on the
  user's machine is decided by its kind in adapters, so `createRepos` takes a
  `computerRestsAway(kind)` predicate from the API; without one only `desktop` counts as the
  user's machine. A private bot's member computers are not read (it reports no `computerAsleep`).
- **`state` is a new field, not a new value.** `status` and `threadStatus` keep their values for
  old clients; `presence` is optional and parsed with a catch so a future value cannot break a
  roster.
- **Needs you reads the waiting run's messages.** For bots whose primary run waits, one query
  reads that run's newest bot messages (the same scan the answer path uses) and takes the first
  pending ask: its text, first line, at most 140 characters, and its message time.
- **One table for the record.** `bot_changes` (`id`, `spaceId`, `botId`, `changes` JSONB,
  `source`, `messageId`, `runId`, `userId`, `versionId`, `createdAt`), tenant-scoped like
  `bot_members`, cascading with the bot. `commitBotUpdate` takes an optional `change` source:
  with one it reads the recorded fields before and after inside its transaction and writes the
  diff. The two `update_bot` writes that bypass it record through the same helper. A picture
  colour is recorded as `"image"` rather than its data.
- **Undo reuses `settingsUpdate`.** `BotSettingsValuesSchema` gains the profile and work fields,
  so web and mobile undo (which spread `before` into `bots.update` with `expectedSettings`) work
  unchanged. `update_bot` builds one before/after over everything it changed. Turned-off tools
  stay out: turning one back on is a permission the other change owns.
- **Instructions are proposed, never applied by the run.** Instructions outlast the run, so a
  prompt injection that rewrote them would stay in effect until someone noticed; undo afterwards
  is not enough. `prepareOwnBotUpdate` always holds the change with `personAnswers`, which the
  gate treats as mandatory and keeps at "ask" under "Never ask". The handler refuses any
  instruction write that did not come through an approved hold.
- **Summaries are deterministic.** `packages/core/src/messages/tool-work-words.ts` keeps a
  catalog keyed by built-in tool name (looked up from the label). `finalizeRun` stamps `summary`
  on the last steps block beside `durationMs`. Clients use the same module for steps and the
  live line. Strings are English like the existing labels and cards.
- **Names come from a pool.** `packages/core/src/bots/bot-name-pool.ts` lists short names; the
  job's hash picks a start, and names the caller's bots already use are skipped.
- **Readable JSON.** `readableJsonText` in core turns a JSON object or array into "Key: value"
  lines (nested lists as items, empty as "none"); `postInRoutineChat` uses it.

## Risks / Trade-offs

- An installed mobile app from before this change strips the new `settingsUpdate` keys, so its
  Undo on a rename card sends nothing and shows Restored. New apps work; the card still says
  what changed.
- The needs-you scan adds one query per roster read, only when a bot waits.
- Instruction text is stored twice (version history and change record); entries are small next
  to the 20 versions already kept.

## Migration Plan

`20270209000000_bot_changes` only creates a table; the previous release never reads it.
