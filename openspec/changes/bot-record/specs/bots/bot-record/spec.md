# Spec Delta

## Purpose

Defines what the server reports about a bot as one record, so the chat list, the chat header
and the bot panel agree: its status, whether it waits on the owner, where each settings change
came from and how to undo it, what its runs did in plain words, how it is created, and what its
chat leaves out.

## ADDED Requirements

### Requirement: One status per bot

`bots.list`, `bots.get` and the bots in `spaces.list` SHALL carry `presence.state`: `waiting`
while the bot's primary active run waits for input or a takeover, `working` while it is queued,
leased or running, `failed` while its latest run failed and the failure was not put away, and
`ready` otherwise. `presence.since` SHALL be when a working or waiting state began.
`presence.computerAsleep` SHALL be true only when the bot's own remote computer is stopped or
suspended.

#### Scenario: Ready with its computer asleep

- **GIVEN** a bot with no active run and a stopped remote computer
- **WHEN** the owner lists bots
- **THEN** its presence is `{ state: "ready", computerAsleep: true }`

#### Scenario: Working, then waiting

- **WHEN** the bot's run is running
- **THEN** its state is `working` with `since` set
- **WHEN** the run posts a question and waits for input
- **THEN** its state is `waiting`

### Requirement: Needs you is a roster fact

While a bot's primary active run waits on the owner, its listed row SHALL carry `needsYou` with
`since`, when the pending ask was posted (or the run started waiting, without one), and `ask`,
the pending ask's text in one line when there is one. Otherwise `needsYou` SHALL be absent. The
roster signal that follows the ask's commit SHALL be the only notice; clients do not poll.

#### Scenario: A pending approval

- **GIVEN** a run waiting on an approval card "Send this email?"
- **WHEN** the owner lists bots
- **THEN** the bot's `needsYou.ask` is "Send this email?" and `needsYou.since` is the card's time

#### Scenario: Answered

- **WHEN** the card is answered and the run goes on
- **THEN** the bot has no `needsYou`

### Requirement: Every settings change is recorded with its source

Every change to a bot's name, description, instructions, look colour, notifications, daily
check-ins, model, thinking level, voice, read aloud, reply mode, group chat settings, memory
scope, conversation mode, fleet settings or turned-off tools SHALL add one entry listing each
changed field with its value before and after, when, and its source: `settings` for a change
through the bots API, `chat` for a change `update_bot` made, with the id of the message that
started the run when there is one. A write that changes nothing SHALL add no entry. An entry that
changed the instructions SHALL carry the id of the stored version holding the text before it.
`bots.changes` SHALL list a bot's entries newest first to anyone who may edit the bot.

#### Scenario: Changed in settings

- **WHEN** the owner renames a bot in settings
- **THEN** `bots.changes` lists `{ field: "name", before, after }` with source `settings`

#### Scenario: Changed in chat

- **WHEN** a bot turns read aloud on through `update_bot` in a run started by a message
- **THEN** the entry has source `chat` and that message's id

#### Scenario: Restore an instructions entry

- **GIVEN** an instructions entry with `versionId`
- **WHEN** the owner restores that version with `bots.restoreInstructions`
- **THEN** the instructions are the entry's `before` and a new `settings` entry records it

### Requirement: Every update_bot change on itself can be undone from the chat

An `update_bot` call that changes the bot's own name, description, colour, notifications, daily
check-ins, model, thinking level, voice, read aloud, reply mode, group chat settings or memory
scope SHALL post one answered "Settings updated" card whose `settingsUpdate` holds every changed
field before and after, so undo writes `before` back while `after` still holds. A picture avatar
and turned-off tools are not in the card.

#### Scenario: Rename undone

- **WHEN** the bot renames itself from chat
- **THEN** the card's `settingsUpdate` is `{ before: { name: old }, after: { name: new } }`
- **WHEN** the owner presses Undo
- **THEN** the old name is back

### Requirement: Instruction changes from chat are proposals

An `update_bot` call that changes the bot's own instructions SHALL store nothing. It SHALL hold
the change on the approval card with its diff, in every approval mode including "Never ask",
and neither an allow rule nor Auto Review SHALL apply it. The instructions SHALL change only when
a person approves the card, and that write SHALL be recorded with source `chat`.

#### Scenario: Instructions proposed

- **WHEN** a run calls `update_bot` with new instructions
- **THEN** the stored instructions are unchanged and the run waits on the approval card
- **WHEN** the owner presses Update
- **THEN** the instructions are the proposed text

### Requirement: Run work reads in plain words

A finished run's last steps block SHALL carry `summary`, a past-tense line naming at most two
kinds of work with counts, built from a catalog of built-in tools without a model call ("Read 3
files and searched the web"). Work outside the catalog SHALL be counted as steps. Shared code
SHALL give each step in plain words and a present-tense line for the newest step of a live run.

#### Scenario: Past tense with counts

- **GIVEN** steps read file ×3 then web search ×1
- **THEN** the summary is "Read 3 files and searched the web"

#### Scenario: Unknown work

- **GIVEN** steps only from an app connector
- **THEN** the summary counts them ("Did 2 steps")

#### Scenario: Live line

- **GIVEN** a live run whose newest step is a web search
- **THEN** the present-tense line is "Searching the web"

### Requirement: A bot is created by its job

`bots.create` SHALL accept `job`; when the instructions are empty it SHALL store the trimmed
job as the instructions. Without `avatarFamily` the server SHALL pick the shape. `bots.suggestName`
SHALL return a short name, the same for the same job, that none of the caller's bots in the
Space already has while the pool lasts. A bot created with instructions SHALL get no intro turn
asking what it is for.

#### Scenario: Job becomes instructions

- **WHEN** the owner creates a bot with `job` "Keep the flat's papers in order"
- **THEN** its instructions are that text and no intro run is queued

#### Scenario: Name suggestion

- **WHEN** the owner asks twice for a name for the same job
- **THEN** both answers are the same name, not one of their bots' names

### Requirement: The chat keeps bookkeeping out

Creating, editing, turning on or off, or deleting a routine SHALL post no row in the chat,
except a row that offers a webhook key. A routine that ends on its own still posts its row. A
routine that posts a JSON object or array into the chat SHALL post it as readable lines, with an
empty list read as "none".

#### Scenario: Routine created

- **WHEN** a bot creates a routine without a webhook
- **THEN** no message is added to the chat

#### Scenario: JSON result posted

- **WHEN** a routine posts `{"tickets":[]}` to the chat
- **THEN** the message reads "Tickets: none"
