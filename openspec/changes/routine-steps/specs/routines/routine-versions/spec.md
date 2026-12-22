# Spec Delta

## Purpose

Keeps a routine's edits apart from the version that runs, so the owner can change a working
routine safely and nothing new starts acting before the owner turns it on.

## ADDED Requirements

### Requirement: Edits change the draft, not the live version

A routine SHALL have at most one live chain of steps and at most one draft chain. Saving changed
steps of a routine that has a live chain SHALL store them as the draft and SHALL NOT change what
its runs do. Its name and its start settings apply at once, as they do today.

#### Scenario: Edit a routine that is on

- **GIVEN** a routine that is on
- **WHEN** the owner changes a step's instruction and saves
- **THEN** the next run still uses the old instruction, and reading the routine shows that it has
  changes that are not live

### Requirement: Update makes the draft live

Update SHALL validate the draft, make it the live version and clear the draft. Runs that start
afterwards SHALL use it.

#### Scenario: Update

- **WHEN** the owner presses Update
- **THEN** the routine has no draft and the next run uses the changed instruction

### Requirement: Discard drops the draft

Discard SHALL delete the draft and leave the live version unchanged.

#### Scenario: Discard

- **WHEN** the owner discards a draft
- **THEN** reading the routine returns the live version with no pending changes

### Requirement: A new routine is an off draft until turned on

A newly created routine SHALL have only a draft and SHALL be off; no trigger SHALL start it.
Turning it on SHALL validate the draft, make it live and switch the routine on in one step.

#### Scenario: New routine does not run

- **GIVEN** a new routine whose schedule time has passed
- **WHEN** the owner has not turned it on
- **THEN** no run starts

#### Scenario: Turn on

- **WHEN** the owner turns on a new routine with a valid chain
- **THEN** it is on, has a live version and runs at its next trigger

### Requirement: Switching a routine on or off keeps its versions

Switching a routine with a live version off and on SHALL NOT change its live version or draft.

#### Scenario: Off and on

- **WHEN** the owner switches a routine off and back on
- **THEN** its live version and draft are the same as before

### Requirement: Clients that edit whole routines keep working

A client that saves a routine the way clients saved it before this change SHALL still work: the
save SHALL apply to the live version directly, as it does today, so existing screens behave the
same until they move to drafts.

#### Scenario: Existing editor saves

- **WHEN** the current web editor saves a changed prompt
- **THEN** the routine's live one-step chain uses the new prompt at its next run
