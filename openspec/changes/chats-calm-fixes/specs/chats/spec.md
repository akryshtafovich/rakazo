## ADDED Requirements

### Requirement: Approval cards never show a checker failure as the reason

When the automatic checker times out, fails or cannot sign in, the approval card SHALL show the
action and its address without the checker's message, and the action SHALL still wait for a person.

#### Scenario: Checker timed out on a new site

- **WHEN** a bot fetches a site it was not given and the checker times out
- **THEN** the card reads "Fetch <site>?" with the address, no "Checker" text, and Allow once, Always allow and Deny

#### Scenario: Checker asks with a reason

- **WHEN** the checker answers "ask" with a reason
- **THEN** the card shows that reason

### Requirement: Old routine bookkeeping rows stay out of chats

Chats SHALL leave out stored routine rows for created, updated, enabled, disabled and deleted, and
SHALL keep rows for a routine that ended or that carry a webhook key.

#### Scenario: A chat with an old "Created routine" row

- **WHEN** a chat holds a row written before these rows stopped posting
- **THEN** the chat does not show it

### Requirement: The bot panel header fits a long name

The bot panel header SHALL keep the Now and Settings tabs below the name and status for any name
length, and SHALL show the whole status.

#### Scenario: Two-line name with a sleeping computer

- **WHEN** a bot's name wraps to two lines and its computer is asleep, on the Settings tab
- **THEN** the tabs sit below "Waiting for you" and "Its computer is asleep" without overlapping
