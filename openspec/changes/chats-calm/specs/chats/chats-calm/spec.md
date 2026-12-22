# Spec Delta

## Purpose

How the web and desktop chats screen orders chats, shows each bot's status and work, asks for
approvals, shows and changes what a bot can do, records changes and creates a bot.

## ADDED Requirements

### Requirement: Waiting chats lead the list

The chat list SHALL show a "Needs you" group above every other chat while at least one bot in the
list has `needsYou`, ordered by `needsYou.since`, oldest first. Each of its rows SHALL show the
bot's ask, or "Waiting for you" when there is none. The other chats SHALL follow under "Recent",
newest first.

#### Scenario: Two bots wait

- **WHEN** Juno has waited since 9:40 and Atlas since 9:42
- **THEN** the list shows "Needs you" with Juno then Atlas, then "Recent" with the rest

#### Scenario: Nobody waits

- **WHEN** no bot has `needsYou`
- **THEN** neither "Needs you" nor "Recent" is shown and the chats are listed newest first

#### Scenario: Ask text

- **WHEN** a waiting bot's `needsYou.ask` is "Send this email to Lena?"
- **THEN** its row's second line reads "Send this email to Lena?"

### Requirement: List markup and selection

Each group in the chat list SHALL be a heading followed by a list. The selected row SHALL use a
neutral surface, and the bot's colour SHALL mark only an unread chat.

#### Scenario: Group markup

- **WHEN** "Needs you" is shown
- **THEN** it is a heading followed by a list whose items are the waiting chats

### Requirement: One status word

The chat header, the chat row and the bot panel SHALL show the same word for a bot, from
`presence.state`: Ready, Working, Waiting for you or Could not finish. Without `presence` the
word SHALL come from the run status as before. The panel SHALL add "its computer is asleep" when
`presence.computerAsleep` is true.

#### Scenario: Same word everywhere

- **WHEN** a bot's `presence.state` is `waiting`
- **THEN** the header, the row and the panel all read "Waiting for you"

#### Scenario: Asleep computer

- **WHEN** a ready bot's `presence.computerAsleep` is true
- **THEN** the panel reads "Ready · its computer is asleep" and the header reads "Ready"

### Requirement: Work line

Each run's tool work SHALL show as one line. While the run is live the line SHALL say what it is
doing in the present tense with the elapsed time. When done it SHALL show the steps block's
`summary`, or a summary made from its steps when the server sent none. The line SHALL always show.

#### Scenario: Finished run

- **WHEN** a finished steps block has `summary` "Read 4 emails and checked your calendar"
- **THEN** the transcript shows that line, closed

#### Scenario: Live run

- **WHEN** a live run's newest step is reading files and it began 4 seconds ago
- **THEN** the line reads "Reading files" with "0:04"

### Requirement: Opened work steps

Opening the work line SHALL list each step in plain words and end with "Took <duration>" when
the block has `durationMs`. A steps block with a failed step SHALL start open.

#### Scenario: Open the line

- **WHEN** the person opens a finished line whose block took 9 seconds
- **THEN** the steps show in plain words and the list ends with "Took 9s"

#### Scenario: Failed run

- **WHEN** a steps block has a step with failed outcomes
- **THEN** its line starts open

### Requirement: Answered cards fold

An answered approval SHALL show as one line naming the outcome and what it was for.

#### Scenario: Sent email

- **WHEN** an email approval to lena@example.com was approved
- **THEN** it shows one line "Sent · Email to lena@example.com"

### Requirement: No raw ids

The message menu SHALL NOT offer "Copy id".

#### Scenario: Message menu

- **WHEN** the person opens a message's menu
- **THEN** there is no "Copy id" item

### Requirement: Email approval shows the email

An approval card for an email SHALL show To, Subject and the message, with Send as the primary
button and Don't send. Edit SHALL make the draft editable in place, and Send then SHALL answer
`allow` with the draft as `edited`.

#### Scenario: Edit then send

- **WHEN** the person presses Edit, changes the subject and presses Send
- **THEN** the answer is `allow` with `edited` holding the new subject

### Requirement: Always for this bot

When an approval card offers "always" and names an `ability`, the card SHALL show
"Always let <bot> <action in lower case>", which answers `always` with `alwaysFor: "bot"`. The
folded line SHALL then say the bot can now do it without asking and offer Undo, which sets the
ability back to its previous level, and Change, which opens "What <bot> can do".

#### Scenario: Always send email

- **WHEN** Juno's card names the "Send email" ability and the person presses "Always let Juno send email"
- **THEN** the answer carries `alwaysFor: "bot"` and the folded line offers Undo and Change

#### Scenario: Card without ability

- **WHEN** an approval card has no `ability`
- **THEN** no "Always let" button shows

### Requirement: Refusal reason

After Don't send the composer placeholder SHALL read "Tell <bot> why, or what to do instead", and
the next message SHALL be sent as the denial with that text as `reason`. "Just don't send" SHALL
deny without a reason. The composer SHALL stay usable while any card waits.

#### Scenario: Reason from the composer

- **WHEN** the person presses Don't send and then sends "Wait until Monday"
- **THEN** the card is answered `deny` with `reason` "Wait until Monday" and no other message is sent

### Requirement: What a bot can do

Bot settings SHALL have a "What <bot> can do" page listing each app with its actions, each with an
Off / Ask / Allow radio group named after the action. Choosing a level SHALL set it through
`bots.setAbility`. A reader who cannot edit SHALL see the levels disabled. It replaces the
"Disable a tool" dropdown.

#### Scenario: Set an action

- **WHEN** the person chooses Allow for "Send email"
- **THEN** `bots.setAbility` is called with that action and `allow`, and the radio shows Allow

### Requirement: Instruction change card

A proposed instructions change SHALL show "Update my instructions?" with the change and the
buttons Update, Edit and Not now. Once applied it SHALL fold to "Instructions updated" with Undo
and Open. Any other settings change from chat SHALL fold to a line with Undo.

#### Scenario: Not now

- **WHEN** the person presses Not now
- **THEN** the card is answered `deny`

### Requirement: Instruction history

The instructions page SHALL list "Changes" from `bots.changes` for the instructions field, newest
first, each saying where it came from ("In chat" with a link to the message, or "In settings")
and when, with Restore for entries that carry a version.

#### Scenario: Change from chat

- **WHEN** an instructions change has source `chat` and a message id
- **THEN** its entry reads "In chat, <when> · See message", and See message opens that message

### Requirement: Composer

The composer SHALL hold attach, the message, dictation and Send, and SHALL NOT show a model
picker. Calling SHALL be a button in the chat header.

#### Scenario: Empty draft

- **WHEN** the draft is empty
- **THEN** Send shows disabled and no call button replaces it

### Requirement: Bot settings read first

Bot settings SHALL show the instructions as text first, then rows for What it can do, Model, Who
can use it and Memory, then the tiles. The tiles SHALL show no standing explainer sentence.

#### Scenario: Open settings

- **WHEN** the person opens a bot's settings
- **THEN** the instructions come first and no "Tap to change" sentence shows

### Requirement: Create a bot from its job

The new bot dialog SHALL ask "What should it do?" first, focused, as its only required field, with
template chips that fill it. Name SHALL come second, filled from `bots.suggestName` until the
person types one. The colour SHALL be optional and there SHALL be no shape picker. Create SHALL
send the job as `job` and open the new chat with focus in the composer. Import SHALL be offered in
the dialog.

#### Scenario: Create from a job

- **WHEN** the person types a job and presses Create without touching Name
- **THEN** the bot is created with that `job` and the suggested name, and the new chat opens

#### Scenario: Job required

- **WHEN** the job is empty
- **THEN** Create is disabled

### Requirement: Short menus

A chat row's menu SHALL have six items: Pin, Mark as unread, Snooze, Move to, Archive and Delete.
The "+" menu SHALL have New bot and New group chat.

#### Scenario: Plus menu

- **WHEN** the person opens "+"
- **THEN** it offers exactly New bot and New group chat
