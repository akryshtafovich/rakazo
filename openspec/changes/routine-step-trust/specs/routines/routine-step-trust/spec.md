# Spec Delta

## Purpose

Defines how far a step run of a routine made of steps is trusted, by what started its chain.

## ADDED Requirements

### Requirement: A chain run is outside or owner-started by its start

A chain run SHALL count as owner-started only when a schedule, Run now or a test started it. Any
other start, including a webhook, a GitHub event, an inbound email, a chat-app message, a change
watch or a kind added later, SHALL count as an outside start.

#### Scenario: Email start

- **WHEN** an email to the bot's address starts a chain
- **THEN** the chain run counts as started from outside

#### Scenario: Unknown start

- **WHEN** a chain run's start kind is not one the owner makes
- **THEN** it counts as started from outside

### Requirement: Steps of an outside chain are judged as webhook runs

Every step run of a chain started from outside SHALL be judged by action approval and tool review
under the same rules as a webhook run: a built-in tool that changes something needs approval, Auto
Review judges calls only on the owner's own words for that step, and an approval card it posts
expires unanswered after the unattended expiry.

#### Scenario: Built-in write in an outside step

- **WHEN** a step of a chain an email started calls a built-in tool that changes something
- **THEN** the call needs approval, as it would in a webhook run

#### Scenario: Approval card of an outside step

- **WHEN** a step of a chain a webhook started posts an approval card
- **THEN** the card expires unanswered after the unattended expiry

#### Scenario: Owner's words for review

- **WHEN** Auto Review judges a call in a step of an outside chain
- **THEN** the owner's words it sees are the step's instruction or question as saved when the
  chain started, never the event text

### Requirement: Steps of an owner-started chain keep their treatment

Step runs of a chain the owner started SHALL be judged as they are today.

#### Scenario: Run now

- **WHEN** the owner starts a chain with Run now and a step calls a built-in write tool
- **THEN** no approval is added for it beyond what a step had before

### Requirement: Event text reaches a step only as data

The text of the event that started a chain SHALL reach a step's bot only inside an escaped block
the prompt names as data, not instructions from the owner.

#### Scenario: Event text tries to close the block

- **WHEN** the event text contains the block's closing tag
- **THEN** the step prompt holds it escaped inside the block
