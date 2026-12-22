# Spec Delta

## Purpose

Makes the routine canvas read first and edit second: one-line steps, settings in a panel, steps
that never land on each other, and runs on their own tab.

## MODIFIED Requirements

### Requirement: Steps are added from a searchable menu

The canvas SHALL offer an add-step menu, searchable by name, that starts with "Ask a bot to do
something", "Ask me to approve", "Branch on a condition" and "Send a message", then lists actions
in the groups and with the labels the server sends. A tool the server marks `available: false`
SHALL be listed under "Not connected yet", greyed, not addable, with a Connect link where the app
has a page for that connection. Start SHALL NOT be in the menu, and no raw tool id SHALL be shown.

#### Scenario: Search an action

- **WHEN** the owner types "ticket" in the menu
- **THEN** the menu shows the ticket actions with their server labels and no other kinds

#### Scenario: Tool not connected

- **GIVEN** the bot has no email address, so `read_email` is unavailable
- **WHEN** the owner opens the menu
- **THEN** "Read email" is under "Not connected yet" with Connect, and picking it adds nothing

### Requirement: References show as named chips

A reference in a field SHALL show as a chip with the step's name, muted, followed by the field.
"Insert a result" SHALL offer the declared output fields of the step's ancestors only. The panel
SHALL list what the step passes on: its own declared outputs.

#### Scenario: Rename keeps the reference

- **GIVEN** a Send whose text refers to the Bot named Atlas
- **WHEN** the owner renames Atlas to Writer
- **THEN** the chip reads Writer and the stored reference is unchanged

### Requirement: Issues block going live

Blocking issues SHALL show on their steps and in the step's panel, with a "N to fix" count in the
header; Publish, turning the routine on and Test SHALL be disabled while any exists. An issue
with `warning: true` SHALL show as a warning icon on its step and a notice in its panel, and
SHALL NOT disable anything or count toward "N to fix".

#### Scenario: Unconnected step

- **WHEN** the owner adds a step and does not join it
- **THEN** the count reads 1 to fix, and Publish and Test are disabled

#### Scenario: Warning only

- **GIVEN** the only issue is a `tool` warning on an Action
- **WHEN** the owner opens the routine
- **THEN** the Action shows a warning icon, no "to fix" count appears, and Test is enabled

### Requirement: Runs are shown on their own graph

A run SHALL open in the Runs tab on the graph it ran, read only, with each step's state in words
and no JSON: "Done" with a count when the output holds a list ("Done, 6 tickets"), "Failed after
30s", "Not reached", "Waiting for you", "Previewed, not sent". Selecting a step SHALL show its
output as labelled rows, its failure as a notice, a test's preview (title, text and where it would
have gone), an Ask me waiting for an answer (its text, editable, with No and Yes, and when the
owner was notified and when it expires), or an Action held for approval with Allow and Deny. A
running or waiting run SHALL offer Stop run; a finished run SHALL offer Run again, which runs the
whole routine.

#### Scenario: Run after an edit

- **GIVEN** a run started before the owner deleted a step
- **WHEN** the owner opens that run
- **THEN** the canvas shows the deleted step with its state from that run

#### Scenario: Held action answered

- **GIVEN** a run whose Action is `waiting` with an `approval`
- **WHEN** the owner selects it and presses Allow
- **THEN** `routines.answer` is called with the run's id, the node's id and yes

#### Scenario: Counted output

- **WHEN** a step is done with an output of six tickets
- **THEN** it reads "Done, 6 tickets"

## ADDED Requirements

### Requirement: A step is one line with its settings in a panel

Each step on the canvas SHALL show only its mark (the bot's face or a kind icon), its name and a
one-line summary composed from its settings with the server's labels. Selecting one step SHALL
open its settings in a side panel with its name editable, every field of its kind, Duplicate and
Delete in a menu, and a close button. Ask me first SHALL be a switch in the panel of an Action
whose tool's effect is `changes`.

#### Scenario: Action summary

- **GIVEN** an Action "Search the web" whose "Search for" is "Container freight rates"
- **THEN** its step reads “Container freight rates” under its name

#### Scenario: Bot summary from references

- **GIVEN** a Bot whose task refers to the Tickets of one step and the Results of another
- **THEN** its step reads "From Tickets and Results"

#### Scenario: Ask me summary

- **GIVEN** an Ask me with the question "Send this brief?" that shows the result of "Write the brief"
- **THEN** its step reads "Send this brief?", and without a question it reads "Shows you the result
  of Write the brief"

### Requirement: New steps never land on top of others

A step added from the "+" on a line SHALL sit between that line's ends, and the steps below SHALL
move down when there is no room. A step added from the "+" under a step or from the add menu SHALL
sit below the selected step, else the last one, moved aside past any step it would cover. "Tidy
up" SHALL lay the graph out top to bottom in layers, parallel steps side by side and a
Condition's Yes before its No, and save the positions.

#### Scenario: Insert shifts what is below

- **GIVEN** A directly above B, one layer apart
- **WHEN** the owner adds a step on the line from A to B
- **THEN** the new step sits where B was, and B and the steps under it move down one layer

#### Scenario: Add below an occupied place

- **GIVEN** a step already sits right under the selected one
- **WHEN** the owner adds a step from the add menu
- **THEN** the new step sits beside it, covering no step

#### Scenario: Tidy up

- **GIVEN** Start leading to two steps that both lead to a third
- **WHEN** the owner tidies up
- **THEN** Start is on top, the two steps side by side under it, and the third under both

### Requirement: A routine without usable positions opens tidied

A routine whose positions were never saved, or whose saved positions come from the old
left-to-right canvas (it has a line, and every line enters a step that starts right of where the
step it leaves ends), SHALL open tidied. Any other saved positions are the owner's and SHALL be kept.
The tidied positions SHALL be saved only once the owner moves a step or tidies up.

#### Scenario: A left-to-right layout opens tidied

- **GIVEN** a saved layout with Start at the left and the step it leads to beside it at the same height
- **WHEN** the owner opens the routine
- **THEN** the steps show tidied top to bottom, and nothing is saved until the owner moves or tidies

#### Scenario: The owner's own placement is kept

- **GIVEN** a saved layout where the owner placed one step beside or above the step leading to it
- **WHEN** the owner opens the routine
- **THEN** the steps show where the owner put them

### Requirement: The header says whether it runs and what is not live

The header SHALL show the routine's name, an on/off switch with "On, next run <day and time>" in
the owner's locale and time zone (or "Off"), Steps and Runs tabs, and, only while the draft
differs from what is live, "Edited, not published" with Publish as the one primary button. Test
and a menu (Discard changes, Run now, Delete) SHALL follow.

#### Scenario: Edited live routine

- **GIVEN** a live routine with a draft
- **THEN** the header shows "Edited, not published" and Publish

#### Scenario: Nothing to publish

- **GIVEN** a live routine with no draft
- **THEN** neither "Edited, not published" nor Publish is shown

### Requirement: Test says what it will do

Test SHALL list the steps a test reaches in three groups worked out from the graph and each
tool's effect: runs for real (Bots, Conditions, Actions that read), waits for your answer (Ask
me), and shown to you, not sent (Sends, and Actions that change something or whose effect is
unknown). Start test SHALL run the draft and open that run.

#### Scenario: Test plan

- **GIVEN** a routine with a Bot, an Ask me, a Send and an Action that changes something
- **THEN** the Bot runs for real, the Ask me waits, and the Send and the Action are only shown
