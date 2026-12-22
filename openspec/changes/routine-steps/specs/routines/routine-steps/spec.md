# Spec Delta

## Purpose

Defines what a routine's chain of steps may contain, how the server checks a chain before saving
it, and how a routine made before steps existed reads as a chain.

## ADDED Requirements

### Requirement: A routine is a chain of steps after its start

A routine SHALL hold an ordered chain of steps that runs after its trigger fires. Each step is a
bot step, a condition, an ask-me step or a send step. The routine's existing triggers are its
start and are not a step in the chain.

#### Scenario: Chain saved in order

- **WHEN** the owner saves a routine with a bot step, a condition and a send step
- **THEN** reading the routine back returns the same steps in the same order with the same settings

### Requirement: A bot step names a bot the owner controls

A bot step SHALL carry an instruction, the bot that runs it and an optional model. The server
SHALL refuse a chain whose bot step names a bot the routine's owner cannot use, and SHALL refuse
an empty instruction.

#### Scenario: Another person's bot

- **WHEN** the owner saves a bot step that names a bot belonging to someone else
- **THEN** the save fails with a client error that names the step, and nothing is stored

#### Scenario: Empty instruction

- **WHEN** the owner saves a bot step whose instruction is blank
- **THEN** the save fails with a client error that names the step

### Requirement: A condition has two branches that meet again

A condition SHALL carry a yes-or-no question and two branches, Yes and No, each a chain of steps
that may be empty. After the chosen branch ends, the run SHALL continue with the step that
follows the condition. A branch MAY end the run instead of meeting again, when the owner marks it
so.

#### Scenario: Branches rejoin

- **GIVEN** a chain of condition C with branch Yes = [A] and branch No = [], followed by step S
- **WHEN** C answers No
- **THEN** the run skips A and continues with S

#### Scenario: Branch that ends the run

- **GIVEN** a condition whose No branch is marked to end the run
- **WHEN** the condition answers No
- **THEN** the run ends after the No branch, and the steps after the condition are skipped

### Requirement: An ask-me step carries a question

An ask-me step SHALL carry the question shown to the owner. It SHALL NOT be placed before the
first bot step, because there is nothing to approve yet.

#### Scenario: Ask-me first

- **WHEN** the owner saves a chain whose first step is an ask-me step
- **THEN** the save fails with a client error that says what the step is missing

### Requirement: A send step says where the result goes

A send step SHALL be one of: post in the owner's chat with the bot that did the last bot step,
email the owner, email whoever sent the email that started the run, or notify the owner. Email to
the sender SHALL be allowed only when the routine starts from email.

#### Scenario: Reply to sender without an email start

- **WHEN** the owner saves a send step that emails the sender on a routine started by a schedule
- **THEN** the save fails with a client error that names the step

### Requirement: Chains have limits

A chain SHALL contain at most 30 steps counted across all branches, and conditions SHALL nest at
most 3 deep. An instruction SHALL hold at most 8,000 characters and a question at most 500.

#### Scenario: Too many steps

- **WHEN** the owner saves a chain with 31 steps
- **THEN** the save fails with a client error that states the limit

### Requirement: A routine made before steps reads as one bot step

A routine stored before steps existed SHALL read as a chain of one bot step, run by the routine's
bot, with the routine's prompt as the instruction and its model, followed by the delivery its
notify setting chose. Its stored data SHALL NOT be rewritten to achieve this, and it SHALL keep
running exactly as before.

#### Scenario: Old routine opened

- **GIVEN** a routine with a prompt, a model and chat notify, saved before this change
- **WHEN** a client reads it
- **THEN** the routine has one bot step with that prompt, bot and model, then a send step to chat

#### Scenario: Old routine runs unchanged

- **GIVEN** the same routine
- **WHEN** its trigger fires
- **THEN** the bot receives the same prompt it received before this change and the result is
  delivered the same way
