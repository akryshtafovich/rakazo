# Spec Delta

## Purpose

Defines what a routine graph may contain, what each node outputs, how a node refers to an earlier
node's output, how the server checks a graph, which actions are offered, and how a tree routine
reads as a graph.

## ADDED Requirements

### Requirement: A routine graph has one Start and no loops

A routine graph SHALL hold nodes and the lines between them. It SHALL have exactly one Start node,
no line into Start, no loop, and at most 40 nodes and 80 lines. The server SHALL refuse to save a
graph that breaks these rules.

#### Scenario: Two Start nodes

- **WHEN** a graph with two Start nodes is saved
- **THEN** the save fails and nothing is stored

#### Scenario: Loop

- **GIVEN** nodes A and B with lines A to B and B to A
- **WHEN** the graph is saved
- **THEN** the save fails with a message that the routine has a loop

#### Scenario: Too many nodes

- **WHEN** a graph with 41 nodes is saved
- **THEN** the save fails with a message that names the limit

### Requirement: Lines leave from ports that fit the node

A line SHALL leave a Condition from its Yes or No port, and any other node from its single port. Each
Condition port SHALL have at most one line. A line SHALL join two nodes of the same graph, and the
same line SHALL NOT appear twice.

#### Scenario: Two lines from one Yes port

- **WHEN** a graph has two lines from the same Condition's Yes port
- **THEN** the save fails

#### Scenario: Yes port on a bot

- **WHEN** a graph has a line from a Bot node's Yes port
- **THEN** the save fails

#### Scenario: Line to a missing node

- **WHEN** a line points to a node id that is not in the graph
- **THEN** the save fails

### Requirement: A draft may hold issues that block going live

The server SHALL save a draft graph that has issues, and SHALL list each issue with the node it
belongs to. Turn on, Update and Test SHALL be refused while any issue exists. Issues are: a node
Start cannot reach, a blank instruction, question, shown text, send text or tool, a bot the owner
cannot use, a reply to the sender in a routine that does not start from email, and a reference
that is not valid.

#### Scenario: Unreachable node

- **GIVEN** a graph with a Bot node that no line reaches
- **WHEN** its issues are listed
- **THEN** the Bot node has an issue saying it is not connected

#### Scenario: Blank instruction

- **WHEN** a Bot node's instruction is blank
- **THEN** that node has an issue asking what it should do

#### Scenario: Update with issues

- **WHEN** the owner presses Update on a draft with an issue
- **THEN** the server refuses with a client error and the live version is unchanged

### Requirement: Node names are unique in a routine

The server SHALL give every node a name unique in its routine, ignoring case. A blank name SHALL
become the kind's label, and a repeated name SHALL get " 2", " 3" in node order. Start SHALL be
named Start.

#### Scenario: Two bots named Atlas

- **WHEN** a graph with two nodes named "Atlas" is saved
- **THEN** they read back as "Atlas" and "Atlas 2"

### Requirement: Every node kind declares its output fields

Each node SHALL store its output as JSON, and SHALL declare the fields a later node may use: Start
the fields of the routine's triggers plus `text` and the manual `input`; Bot `result`; Condition
`answer` and `reason`; Ask me `answer` and `text`; Send `sent`; an Action the fields the actions
catalog declares for its tool, or any field for a tool the catalog does not list. An output larger
than 20,000 characters of JSON SHALL be cut and marked as cut.

#### Scenario: Ask me output keeps the owner's edit

- **GIVEN** an Ask me node that shows a draft and the owner edits it before answering yes
- **WHEN** the node finishes
- **THEN** its output `text` is the edited draft

#### Scenario: Large output

- **WHEN** an Action's result is larger than the cap
- **THEN** the stored output fits the cap and the node state says it was cut

### Requirement: References name an earlier node and a declared field

A field of a node MAY refer to an earlier node's output as `{{node_id.field.path}}`, or to its whole
output as `{{node_id}}`. A reference SHALL name an ancestor of the node, and a field that node
declares. References are stored by node id; editors show them by name.

#### Scenario: Reference to a later node

- **GIVEN** Bot A runs before Send B
- **WHEN** A's instruction refers to `{{B.sent}}`
- **THEN** A has an issue saying that B does not run before it

#### Scenario: Undeclared field

- **WHEN** a Send refers to `{{find.items}}` and `find` is a Find tickets action that declares `tickets`
- **THEN** the Send has an issue saying Find tickets has no field 'items'

### Requirement: References are filled when the node runs

When a node runs, references in an action's arguments, a send's title and text and an Ask me's shown
text SHALL be replaced by the values. A value that is the whole field keeps its type. References in
a bot's instruction or a condition's question SHALL be shown to the bot by name, with the values
given as separate data. A reference to a skipped node SHALL read as empty. A reference to a field
that is not in a done node's output SHALL fail the node with a reason that names the node and the
field.

#### Scenario: A list reaches a tool as a list

- **GIVEN** an argument whose whole value is `{{find.tickets}}`
- **WHEN** the action runs after Find tickets returned three tickets
- **THEN** the tool receives a list of three tickets

#### Scenario: Missing field at run time

- **WHEN** a node refers to `{{find.items}}` and Find tickets' output has no `items`
- **THEN** the node fails with the reason "Find tickets has no field 'items'"

#### Scenario: Skipped branch before a merge

- **GIVEN** a Condition whose Yes branch runs Bot A, and a Send after both branches that refers to `{{A.result}}`
- **WHEN** the Condition answers No
- **THEN** the Send runs with an empty value in place of the reference

### Requirement: Builtin actions come with labels and outputs

The server SHALL offer, for an Action node's bot, the builtin tools that bot has and its connected
apps' tools. Builtin tools in the actions catalog SHALL come with a label, a group, labels for their
main fields and their output fields. Connected-app tools SHALL come with their own names and schemas
and no declared outputs.

#### Scenario: Catalog outputs match the tool

- **WHEN** the catalog entry for `ticket_create` is read
- **THEN** it declares the output `ticket`, which the tool's result holds

#### Scenario: Tool the bot lacks

- **GIVEN** a bot with `web_search` turned off
- **WHEN** the client lists that bot's actions
- **THEN** `web_search` is not in the list

### Requirement: A tree routine opens as a graph

A routine saved before graphs SHALL read as a graph: Start, then its steps joined in order, a
condition's branches from its Yes and No ports meeting again at the step after it, laid out in
columns by depth and rows by order. Implicit inputs SHALL become references: `{{previous}}` to the
latest result before the step and `{{start}}` to the Start's `text`. It SHALL keep running as a tree
until it is saved as a graph.

#### Scenario: Branches meet again

- **GIVEN** a tree of Condition C with Yes = [A], No = [], then Send S
- **WHEN** it is read as a graph
- **THEN** the lines are Start to C, C Yes to A, C No to S and A to S

#### Scenario: Layout by depth

- **WHEN** a tree of three steps in a row is read as a graph
- **THEN** each node sits one column to the right of the one before, in the first row

### Requirement: Node positions are not part of a version

Node positions SHALL be stored apart from the graph and saved by their own request. Moving a node
SHALL NOT create or change a draft.

#### Scenario: Move a node on a live routine

- **WHEN** the owner moves a node of a routine that has no draft
- **THEN** the routine still has no draft and the new position reads back
