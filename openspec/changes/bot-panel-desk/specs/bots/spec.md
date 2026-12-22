## ADDED Requirements

### Requirement: A bot's panel lists what the bot has

The web bot panel SHALL show one list of rows without tabs. Each row SHALL state in words how that
thing is now and SHALL open in place to its settings and content.

#### Scenario: Opening the panel

- **WHEN** a person opens a bot's panel
- **THEN** its computer, work, instructions, model, replies, abilities, memory, people and other
  bots are listed with their current state, and no tab has to be picked

#### Scenario: Waking the computer

- **WHEN** the computer is asleep
- **THEN** its row has Wake beside it, the row still shows that it opens, and pressing Wake does not
  open the row

#### Scenario: Nothing to see

- **WHEN** a person can neither see nor change anything in a row
- **THEN** the row is left out

### Requirement: Rows keep what was typed

An unsaved instructions or description draft SHALL survive closing its row and visiting the
panel's other views.

#### Scenario: Closing a row with a draft

- **WHEN** a person closes a row and opens it again
- **THEN** the draft is still there

### Requirement: Links open the row they are about

A chat card or shortcut that points at a bot setting SHALL open the panel with that row open and in
view.

#### Scenario: Change on an abilities card

- **WHEN** a person presses Change on a card about what the bot can do
- **THEN** the panel shows What it can do open

### Requirement: Costly reads wait for their row

Listing earlier versions of the computer's files SHALL start only when the Computer row opens.

#### Scenario: Panel opened and left alone

- **WHEN** a person opens the panel and opens no row
- **THEN** the versions are not listed

### Requirement: Trouble shows itself

The Computer row SHALL open by itself when the computer failed, its disk is nearly full or its
backup was skipped, so the notice and its repair are in view.

#### Scenario: Failed to start

- **WHEN** the computer fails to start while the panel is open
- **THEN** the Computer row opens with the reason and the way to restart it
