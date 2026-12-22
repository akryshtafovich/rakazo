# Spec Delta

## Purpose

Defines the facts a routine graph run, its node states and the step tool list report to the
editor, so the canvas shows what the server knows and nothing else.

## ADDED Requirements

### Requirement: An Action held for approval waits

An Action node whose call needs the owner's approval SHALL be `waiting` with `approval.id`, the
id of the approval card's message, while the card is unanswered. `routines.answer` with the
node's id SHALL answer that card: yes allows the call once, no denies it. Once the card is
answered, by `routines.answer` or in the chat, the node SHALL be `running` again and then end as a
run of its call does.

#### Scenario: Held, then allowed

- **GIVEN** a graph run whose Action asks first
- **WHEN** its call pauses for approval
- **THEN** the node is `waiting` with `approval.id` set to the card's message id
- **WHEN** the owner answers yes through `routines.answer` with the node's id
- **THEN** the node runs again and ends `done`

#### Scenario: Held, then denied

- **WHEN** the owner answers no to a held Action
- **THEN** the call is not made and the node ends as a denied call does today

### Requirement: A test keeps what would have gone out

In a test run, a Send node SHALL end `done` with `stub: true` and `preview` holding the filled
`title` (when not blank), `text`, and `to`: "your chat", "a push to you", "your email", or the
sender's address ("the sender's email" when unknown). A write Action a test does not call SHALL
also record `preview`, with `text` listing the fields it would have been called with and `to` the
action's label.

#### Scenario: Test Send keeps its text

- **GIVEN** a Send to the chat whose text refers to Start's text
- **WHEN** the routine is tested
- **THEN** the node is done with `stub: true` and `preview` `{ text: <filled text>, to: "your chat" }`, and nothing was posted

#### Scenario: Stubbed write Action keeps its fields

- **WHEN** a test reaches an Action that changes something
- **THEN** its state has `stub: true` and a `preview` naming the fields it would have sent

### Requirement: Ask me says when it gives up

A waiting Ask me node SHALL record `expiresAt`, 7 days after it started, and `notifiedAt` once the
owner was notified that it waits.

#### Scenario: Waiting Ask me timing

- **WHEN** a run reaches an Ask me node
- **THEN** its state has `expiresAt` 7 days after `startedAt`
- **AND** `notifiedAt` once the notification was handed over

### Requirement: Step tools say whether they can run here

Each tool `routines.stepTools` returns SHALL carry `available`. A built-in that needs something
this install or bot has not connected SHALL be `available: false` with `missing: "connection"`,
decided by the same rules that offer it to a run. A tool SHALL carry `effect` `reads` or
`changes` when it is known, by the rule a test uses to decide whether to call it. The internal
connector catalog tools (search, load and execute) SHALL NOT be returned.

#### Scenario: No email address

- **GIVEN** a bot with no email address
- **WHEN** the owner lists its step tools
- **THEN** `read_email` is `available: false` with `missing: "connection"`, and `web_search` is available with `effect: "reads"`

#### Scenario: Catalog tools hidden

- **GIVEN** a connected app that offers its tools through a catalog
- **WHEN** the owner lists step tools
- **THEN** none of the catalog's search, load or execute tools is in the list

### Requirement: A run says how it started and where it failed

Every run SHALL carry `trigger`: `test` for a test run, otherwise the kind of event that started
it (`schedule`, `manual`, `webhook`, `git`, `email`, `chat`, `watch`). A run with a failed node
SHALL carry `failedNodeId`, the first failed node in run order.

#### Scenario: Failed scheduled run

- **GIVEN** a run started by its schedule whose Bot node failed
- **WHEN** the owner reads the run
- **THEN** `trigger` is `schedule` and `failedNodeId` is that Bot node's id

#### Scenario: Test run

- **WHEN** the owner reads a test run
- **THEN** `trigger` is `test`

### Requirement: Unavailable tools warn without blocking

The editor's issues SHALL include, for each Action node whose tool is unavailable for its bot, an
issue with code `tool`, `warning: true` and a readable message. A warning SHALL NOT stop the
routine from being turned on, updated or tested.

#### Scenario: Warning on an unavailable tool

- **GIVEN** a draft with an Action that posts to a group, on a bot in no group
- **WHEN** the owner opens the routine
- **THEN** the issues include a `tool` warning on that node
- **AND** the routine can still be tested
