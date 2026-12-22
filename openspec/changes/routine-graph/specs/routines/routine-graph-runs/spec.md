# Spec Delta

## Purpose

Defines how a run of a routine graph moves: when nodes start, how branches, merges, failures and
answers spread, how a run ends or is stopped, how many runs may run at once, and how a run
survives a crash.

## ADDED Requirements

### Requirement: Ready nodes start together

A node SHALL start as soon as every line into it is decided, and several ready nodes SHALL start
at once. A line is live when its source is done (and, from a Condition, the answer equals the
port), skipped when its source was skipped or a Condition chose the other port, and blocked when
its source failed, was declined, blocked or cancelled. A node with any blocked line SHALL be
blocked; otherwise with any live line it SHALL start; otherwise it SHALL be skipped.

#### Scenario: Two branches in parallel

- **GIVEN** Start with lines to Find tickets and Search the web
- **WHEN** the run starts
- **THEN** both actions are running at the same time

#### Scenario: Merge waits for both

- **GIVEN** Find tickets and Search the web both lead to Bot Atlas
- **WHEN** Find tickets is done and Search the web is still running
- **THEN** Atlas has not started, and it starts once Search the web is done

#### Scenario: Condition skips the other side

- **WHEN** a Condition answers No
- **THEN** the node on its Yes port and every node reached only from it are skipped

### Requirement: A failure blocks only what depends on it

A failed or declined node SHALL block the nodes that depend on it. Nodes that do not depend on it
SHALL run to their end. A node that a blocked line reaches SHALL be blocked even when another line
into it is live.

#### Scenario: Sibling branch finishes

- **GIVEN** Start leads to A and B, and A fails
- **WHEN** B finishes
- **THEN** B is done, A's descendants are blocked, and the run is failed

#### Scenario: Merge after a failed branch

- **GIVEN** A and B both lead to M, and A fails while B is done
- **WHEN** the run is evaluated
- **THEN** M is blocked and never starts

### Requirement: The run's status is read from its nodes

A run SHALL be running while any node is pending, running or waiting. Once none is, it SHALL be
failed if any node failed, else stopped if any node was declined or cancelled, else completed.

#### Scenario: Declined Ask me

- **WHEN** the owner answers no to the only Ask me and nothing else is running
- **THEN** the run is stopped

### Requirement: Every run ends and does not depend on finishing order

For any graph the schema accepts and any outcomes of its nodes, a run SHALL end with no pending
node, each node SHALL start at most once and never while a line into it is undecided, and the final
state of every node SHALL be the same whatever order parallel nodes finished in.

#### Scenario: Random graphs

- **WHEN** random graphs of up to 20 nodes are run with random outcomes in random orders
- **THEN** properties P1 to P5 of the design hold for every one

### Requirement: Ask me waits per node and expires

An Ask me node SHALL wait for the owner while other branches keep running. The owner SHALL be
notified by push when it starts waiting. The owner SHALL answer one node of one run, yes with an
optional edited text, or no. An Ask me without an answer after 7 days SHALL be declined.

#### Scenario: Sibling finishes while Ask me waits

- **GIVEN** Start leads to Ask me A and Bot B
- **WHEN** B finishes while A is waiting
- **THEN** B's result is recorded and the run is still running

#### Scenario: Second answer

- **WHEN** the owner answers an Ask me node twice
- **THEN** the second answer reports already answered and changes nothing

#### Scenario: Expiry

- **WHEN** an Ask me node has waited 7 days
- **THEN** it is declined with the reason "No answer in 7 days"

### Requirement: Stop cancels the rest of a run

The owner SHALL be able to stop a running run. Stop SHALL cancel the node runs in progress, mark
every pending, running or waiting node cancelled, and end the run as stopped.

#### Scenario: Stop while two branches run

- **WHEN** the owner stops a run with two running nodes and one pending node
- **THEN** all three are cancelled and the run is stopped

### Requirement: At most five runs of a routine at once

A routine graph SHALL have at most 5 running runs. A further start SHALL be recorded as a skipped
run with the reason.

#### Scenario: Sixth start

- **GIVEN** 5 runs of a routine are running
- **WHEN** its trigger fires again
- **THEN** a skipped run is recorded with the reason and no node starts

### Requirement: Every step of a run survives a crash

Each change to a run SHALL be one transaction that locks the run before any node's run, records the
node states, and keeps one keyed backup job for the run and one per send, action and waiting Ask me.
A crash after a commit SHALL be picked up by the backup job. A node result delivered twice SHALL be
recorded once, and the second delivery SHALL move the run on if it had not moved yet. A send SHALL
happen at most once per run.

#### Scenario: Crash after commit before advance

- **GIVEN** a node's result was committed and the server stopped before starting the next node
- **WHEN** the run's backup job fires
- **THEN** the next node starts

#### Scenario: Same result twice

- **WHEN** the same node result is delivered twice
- **THEN** the node is recorded once and the next node starts once

#### Scenario: Two nodes settle at the same time

- **WHEN** two parallel nodes settle in concurrent transactions
- **THEN** both results are recorded and the merge after them starts once

### Requirement: A test run changes nothing outside the run

A test run SHALL run the draft graph, call only actions declared to read, and record for every
other action and every send what it would have done.

#### Scenario: Test with a write action

- **WHEN** a test run reaches a Create a ticket action
- **THEN** no ticket is created and the node's output says what it would have created

### Requirement: The previous release refuses graph routines

While the previous release runs beside this one during a deploy, a graph routine and a graph run
SHALL hold in `steps` a value the previous release cannot parse, so it fails loudly or skips it
and never runs or finishes it.

#### Scenario: Old worker claims a graph routine

- **WHEN** the previous release's timer claims a graph routine
- **THEN** its run fails to parse the steps and no node runs
