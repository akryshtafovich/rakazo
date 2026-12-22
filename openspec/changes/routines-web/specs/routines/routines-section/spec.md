# Spec Delta

## Purpose

Gives routines a section of their own on the web, where the owner builds a routine from steps,
tests it, answers its questions and reads its runs.

## ADDED Requirements

### Requirement: The section lists every routine in the Space

The Routines section SHALL list every routine the person can see in the Space, across all bots.
Runs waiting for the person's answer SHALL be listed above the routines. The list SHALL refresh
when the server signals a routine change, without polling.

#### Scenario: A run waits

- **GIVEN** a routine whose run waits at an "ask me" step
- **WHEN** the owner opens Routines
- **THEN** the run is listed first with its question, and answering it there resumes or ends it

### Requirement: The builder edits the draft

The builder SHALL save each change of steps as the routine's draft. Update SHALL make the draft
live, and for a routine that was never live it SHALL also turn the routine on. Discard SHALL drop
the draft of a live routine.

#### Scenario: Change a live routine

- **GIVEN** a live routine
- **WHEN** the owner changes a step
- **THEN** the builder says the routine has changes that are not live, and Update and Discard are
  offered

### Requirement: Steps are added between steps

The builder SHALL let the owner add a bot step, a condition, an "ask me" step or a send step at
any point of the chain, including inside a condition's branch, and remove or edit any step.

#### Scenario: Add a condition

- **WHEN** the owner adds a condition after the first step
- **THEN** the chain shows Yes and No branches that meet again after it

### Requirement: Tests show results on the chain

Test SHALL run the draft, or the live steps when there is no draft, on a sample the owner may
give, and SHALL show each step's state and result on the chain as the run moves.

#### Scenario: Test a routine with a send step

- **WHEN** the owner tests a routine that ends with a send step
- **THEN** the send step shows what it would have done, and nothing is sent

### Requirement: The bot panel points to the section

The bot panel SHALL NOT list routines; it SHALL offer one way into the Routines section filtered
to that bot.

#### Scenario: Open a bot's routines

- **WHEN** the owner opens Routines from a bot's panel
- **THEN** the section opens showing that bot's routines
