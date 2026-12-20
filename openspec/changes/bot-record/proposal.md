# Proposal

## Why

The Chats redesign shows each bot as one record: one status word, a "Needs you" group at the
top of the list, a plain line for the work a run did, a settings history that says where each
change came from, and a create dialog that starts with the bot's job. Today the server cannot
back any of that: the header and the panel compute different words from different inputs, the
roster does not say what a waiting bot wants or since when, `update_bot` changes leave an undo
card only for model and voice, settings keep no record of who changed what, steps read as tool
names ("Skill read"), a new bot's job never becomes its instructions, and routine bookkeeping
and raw JSON land in the chat.

## What Changes

- Every listed bot gains an optional `presence`: `state` (`ready`, `working`, `waiting`,
  `failed`), `since` (when that state began, for working and waiting) and `computerAsleep`, so
  every surface shows the same status from one server answer.
- Every listed bot gains an optional `needsYou` (`ask`, the pending question's text when there
  is one, and `since`, when it started waiting), so clients can put waiting bots first, oldest
  first. The existing roster signal already fires after the ask commits; no polling.
- A new `bot_changes` table records every settings change: the fields with before and after,
  when, and the source (`settings`, or `chat` with the asking message's id). `bots.changes`
  lists them, newest first; an instructions entry carries the version id `bots.restoreInstructions`
  restores.
- Every `update_bot` change on the bot itself leaves an undo card: profile and work settings
  join model and voice in `settingsUpdate`, and instructions written from chat (approved, or
  under "Never ask") leave an "Instructions updated" card with its undo version.
- A finished run's last steps block gains `summary`, a past-tense line with counts ("Read 3
  files and searched the web"). The same core functions give each step in plain words and a
  present-tense line for a live run; `presence.since` gives its elapsed time.
- `bots.create` accepts `job`, stored as the instructions; `bots.suggestName` suggests a name;
  the shape stays automatic. A bot created with instructions skips the intro turn that asks
  what it is for.
- Routine created, updated, enabled, disabled and deleted rows stop posting into the chat (a
  row that shows a webhook key, and "ended", stay). A routine that posts JSON into the chat
  posts it as readable lines instead.

All contract changes are optional fields and new procedures; no existing enum gains a value.

Out of scope: the web and mobile UI that shows these (the next change; web changes here only
keep it compiling), including the web's static "What do you want me on first?" heading, which
needs the bot's instructions in the chat list to hide, per-bot approval rules, tool
permissions, the approval card's wording and buttons (built in parallel), whether "Never ask"
applies instructions without asking, recording computer and sharing changes, undo for a
picture avatar or turned-off tools, and a model-written summary.

## Capabilities

### New Capabilities

- `bots/bot-record`: what the server says about a bot as one record: its status, whether it
  needs the owner, its settings history with sources and undo, its work summaries, how it is
  created, and what its chat leaves out.

### Modified Capabilities

None.

## Impact

- `packages/contracts`: optional `presence`, `needsYou`; `BotChangeSchema`; `bots.changes`,
  `bots.suggestName`; `CreateBotInput.job`; steps `summary`; wider `BotSettingsValuesSchema`.
- `packages/db`: migration adding `bot_changes`; roster reads; change recording in
  `commitBotUpdate`.
- `packages/core`: tool work words, name suggestions, readable JSON text.
- `packages/adapters`: `update_bot` cards and records, routine notices and sends.
- `apps/api`: bots routes, intro skip, space transfer table list.
