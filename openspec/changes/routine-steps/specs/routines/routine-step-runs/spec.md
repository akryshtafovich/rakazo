# Spec Delta

## Purpose

Defines how a routine run moves through its chain of steps: what each step receives and records,
how branches, waiting for the owner and failures behave, and what a test run may not do.

## ADDED Requirements

### Requirement: Steps run in order and hand on their results

A run SHALL start the first step as soon as the trigger fires and start each next step as soon as
the previous one finishes. Each bot step SHALL receive the event that started the run and the
results of the steps before it in this run.

#### Scenario: Handoff between bots

- **GIVEN** a chain where bot A summarises an email and bot B writes a reply
- **WHEN** the run reaches bot B
- **THEN** bot B's input contains the email and bot A's summary

### Requirement: Every step's state and result are recorded

For each step a run SHALL record one state: waiting to start, running, done, skipped, waiting for
the owner, answered no, or failed, with the step's result text or failure reason and when it
started and ended.

#### Scenario: Finished run

- **WHEN** a three-step run finishes
- **THEN** its history lists three steps, each done, each with its result and times

### Requirement: A condition records its answer and runs one branch

A condition SHALL be answered Yes or No from the results so far, and the run SHALL record the
answer with a one-line reason. Steps in the branch not taken SHALL be recorded as skipped. A
condition that cannot be answered SHALL fail the run.

#### Scenario: Branch not taken

- **WHEN** a condition answers Yes
- **THEN** every step in its No branch is recorded as skipped

### Requirement: An ask-me step waits for the owner

When a run reaches an ask-me step it SHALL stop, record that it waits for the owner with the
question and the result to approve, and publish a signal so open clients re-read. Several runs of
one routine MAY wait at the same time, each on its own.

#### Scenario: Two emails waiting

- **WHEN** two emails start the same routine and both runs reach its ask-me step
- **THEN** the routine lists two waiting runs, each with its own email and draft

### Requirement: The owner's answer resumes or ends the run

The owner SHALL answer a waiting run yes or no, and MAY edit the result being approved before
answering yes. Yes SHALL continue the run from the step after the ask-me step using the edited
result; no SHALL end the run as answered no. Only the routine's owner SHALL be able to answer.

#### Scenario: Edited draft is sent

- **WHEN** the owner edits the waiting reply and answers yes
- **THEN** the send step sends the edited text

#### Scenario: Answer no

- **WHEN** the owner answers no
- **THEN** the run ends, no later step runs, and the history shows the run was stopped by the owner

#### Scenario: Someone else answers

- **WHEN** a person who is not the owner answers a waiting run
- **THEN** the answer is refused and the run keeps waiting

### Requirement: A waiting run outlives the server

A waiting run and every unfinished step SHALL be kept durably, so a restart or deploy loses
neither. A step interrupted by a restart SHALL be picked up again, and an answer given after a
restart SHALL resume the run normally.

#### Scenario: Restart while waiting

- **GIVEN** a run waiting for the owner
- **WHEN** the server restarts and the owner then answers yes
- **THEN** the run continues from the step after the ask-me step

### Requirement: A run answered twice resumes once

Answering a run that is no longer waiting SHALL change nothing and SHALL tell the caller the run
was already answered.

#### Scenario: Double answer

- **WHEN** the owner answers yes from two devices at once
- **THEN** the run resumes once and the second answer reports it was already answered

### Requirement: A send step takes effect at most once per run

A send step SHALL deliver at most once per run, even when the step is retried, the run is
resumed twice or the server restarts during delivery.

#### Scenario: Retry after delivery

- **GIVEN** a send step that emailed the result and then the server restarted before recording it
- **WHEN** the step is picked up again
- **THEN** no second email is sent and the step is recorded as done

### Requirement: A failed step stops the run and says why

When a step fails after its retries, the run SHALL stop, record which step failed and why, and
leave the steps after it not started. The routine's existing failure pause and backoff rules
SHALL keep applying to the run as a whole.

#### Scenario: Disconnected tool

- **WHEN** a bot step fails because a tool it needs is disconnected
- **THEN** the run is recorded as failed at that step with the reason, and later steps do not run

### Requirement: A test run's send steps never deliver

The owner SHALL be able to test a routine's draft or live version on a sample event. A test run
SHALL go through the same steps, but its send steps SHALL only record what they would have done.
A test run SHALL NOT count toward failure pauses and SHALL NOT appear in run history. An ask-me
step in a test SHALL wait for the owner like a real run.

#### Scenario: Test reaches send

- **WHEN** a test run reaches a send step that emails the sender
- **THEN** no email is sent and the step records "would email" with the recipient

### Requirement: Bot steps in a test keep the bot's own rules

A bot step in a test run SHALL run with the same tools and approval rules the bot has in a real
run, and the test SHALL tell the owner so before it starts.

#### Scenario: Bot with a tool that acts

- **GIVEN** a bot step whose bot may post to an outside service only after approval
- **WHEN** a test run reaches that step and the bot tries to post
- **THEN** the post waits for the owner's approval exactly as it would in a real run

### Requirement: A run uses one version from start to end

A run SHALL use the version of the chain that was live when it started, even if the routine is
updated while the run waits, and its history SHALL record which version that was.

#### Scenario: Update while waiting

- **GIVEN** a run waiting for the owner
- **WHEN** the owner updates the routine and then answers yes
- **THEN** the run finishes with the steps of the version it started with
