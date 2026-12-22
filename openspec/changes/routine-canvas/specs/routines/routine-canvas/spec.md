# Spec Delta

## Purpose

Defines the web canvas that builds, tests and follows a routine graph.

## ADDED Requirements

### Requirement: Steps are added from a searchable menu

The canvas SHALL offer an "Add step" menu, searchable by name, grouped as Work (Bot, Action), Flow
(Condition, Ask me) and Finish (Send). Actions SHALL list the catalog groups and the connected-app
tools of the action's bot, with labels the server sends. Start SHALL NOT be in the menu.

#### Scenario: Search an action

- **WHEN** the owner types "ticket" in the menu
- **THEN** the menu shows the ticket actions with their server labels and no other kinds

### Requirement: Lines join steps and follow the graph rules

The owner SHALL draw a line from a step's port to another step. The canvas SHALL refuse a line that
would close a loop, a second line from a Condition port, and a line into Start. Dropping a line on
empty canvas SHALL open the menu and join the added step. A "+" on a line SHALL insert a step
between its ends.

#### Scenario: Loop refused

- **GIVEN** A leads to B
- **WHEN** the owner draws a line from B to A
- **THEN** no line is added

#### Scenario: Insert on a line

- **WHEN** the owner adds a Bot with the "+" on the line from A to B
- **THEN** the lines are A to the Bot and the Bot to B

### Requirement: Edits can be undone

Adding, deleting, duplicating, joining and editing steps SHALL be undoable with Cmd+Z and redoable
with Shift+Cmd+Z, and the draft SHALL be saved after each change.

#### Scenario: Undo a delete

- **WHEN** the owner deletes a step and presses Cmd+Z
- **THEN** the step and its lines are back

### Requirement: References show as named chips

A reference in a field SHALL show as a chip with the referred step's name and field. `{}` SHALL offer
the declared output fields of the step's ancestors only.

#### Scenario: Rename keeps the reference

- **GIVEN** a Send whose text refers to the Bot named Atlas
- **WHEN** the owner renames Atlas to Writer
- **THEN** the chip reads Writer and the stored reference is unchanged

### Requirement: Issues block going live

Issues the server lists SHALL show on their steps with a "N to fix" count. Turn on, Update and Test
SHALL be disabled while any issue exists.

#### Scenario: Unconnected step

- **WHEN** the owner adds a step and does not join it
- **THEN** the step shows its issue, the count reads 1 to fix, and Update is disabled

### Requirement: Moving a step is not an edit

Moving a step SHALL save its position without creating a draft.

#### Scenario: Move on a live routine

- **WHEN** the owner moves a step of a routine with no draft
- **THEN** no Update or Discard appears

### Requirement: Runs are shown on their own graph

After Test, and when a run is opened from the runs drawer, the canvas SHALL show that run's graph,
read only, with each step's state and output. An Ask me waiting in that run SHALL be answerable on
its card.

#### Scenario: Run after an edit

- **GIVEN** a run started before the owner deleted a step
- **WHEN** the owner opens that run
- **THEN** the canvas shows the deleted step with its state from that run

### Requirement: Tree routines open on the canvas

A routine saved before graphs SHALL open on the canvas as the graph the server converts, and SHALL
become a graph routine only when the owner changes it.

#### Scenario: Open a tree routine

- **WHEN** the owner opens a routine with a condition saved before graphs
- **THEN** the canvas shows its steps with the condition's branches meeting again, and no draft exists
