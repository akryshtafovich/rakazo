# Proposal

## Why

A routine today is a tree of steps that runs one step at a time. People want routines that do
several things at once and then bring the results together: find today's tickets and search the
web side by side, have a bot write a brief from both, ask the owner, then send it. A tree cannot
say "these two run together and this one waits for both", a step cannot pick exactly which earlier
result it reads, and a bot's tools cannot run as steps of their own without a model. The run
engine also has gaps that a graph would make worse: a run that waits for the owner drops results
of steps that finish meanwhile, a failed step has no defined effect on other branches, and only
email sends have a durable backup.

This change makes a routine a graph of steps with explicit references between them, and an
engine that runs ready steps together, merges branches, and survives crashes at every step. The
web canvas that edits the graph is the next change (`routine-canvas`).

## What Changes

- A routine can hold a graph: steps (nodes) joined by lines (edges). Kinds of node: Start, Bot,
  Action (one of a bot's tools called without a model), Condition (a bot answers yes or no), Ask
  me (the owner approves or edits a text), and Send (chat, email to the owner or the sender,
  notification).
- Start is a view of the routine's triggers: triggers keep their columns and save path. What
  started the run is the Start node's output.
- Every node has a name, unique in its routine, and declares the output fields later nodes can
  use. A field of a node's input refers to an earlier node's output as `{{node_id.field.path}}`;
  the editor shows it by the node's name.
- Each node's output is stored as JSON. An Action's output is the tool's own result, so a later
  node can read `tickets` or `ticket.ref` directly. A reference to a field that is not there fails
  the node with a reason that names the node and the field.
- The engine starts every node whose incoming lines are all decided, several at once. A merge
  waits for all its incoming lines. A failed or declined node blocks what depends on it; branches
  that do not depend on it run to their end. Stop cancels the rest.
- Each node of a run has its own state, so an Ask me can wait while other branches finish. The
  owner answers one node of one run; an unanswered Ask me expires after 7 days as declined, and
  the owner gets a push notification when one starts waiting.
- Every step of the engine is one transaction with a keyed backup job, per run and per node, so a
  crash at any point is picked up and nothing is sent twice.
- At most 5 runs of one routine run at once; a further start is recorded as skipped with the
  reason.
- A catalog of builtin actions (tickets, collections, mail, calendar, pages, web, phone, groups)
  gives each tool a label, labels for its main fields and its output fields. Connected-app tools
  come unlabelled, with their own names and schemas. Only tools the node's bot has are offered.
- Existing tree routines open as a graph, converted on read with a simple layout, and keep running
  on the tree engine until they are saved as a graph.
- Node positions are stored apart from the routine's versions: moving a node never makes a draft.
- The server part of the unmerged tool step work (a fixed tool call through the approval gate,
  the `stepTools` read, test runs that describe writes) becomes the Action node.

Out of scope for this change: the canvas itself (`routine-canvas`), editing graphs on mobile
(mobile shows a graph routine as a read-only list of its steps in run order, with on/off, runs and
answers), rule-based conditions without a bot, loops, retrying one failed node (start a new run),
new triggers, removing the tree engine (a later change, marked with `compat-shim`), and marking
runs started by outside events as untrusted (`routine-step-trust`, a separate change this one
builds on).

## Capabilities

### New Capabilities

- `routines/routine-graph`: what a routine graph may contain, node outputs, references, names,
  validation, the actions catalog, conversion of tree routines, and layout.
- `routines/routine-graph-runs`: how a graph run moves: edge and node states, parallel branches,
  merges, failure, waiting for the owner, stop, the concurrency cap, durability and test runs.

### Modified Capabilities

- `routines/routine-versions`: a graph routine keeps draft and live versions of its graph; node
  positions are outside versions.

## Impact

- `packages/contracts/src/routines`: graph, node, edge, layout and node state schemas; structural
  validation; RPC inputs and outputs for graph drafts, layout, answers per node and stop.
- `packages/core/src/routines/graph` and `packages/core/src/routines/actions`: pure executor,
  references, issues, names, converter, layout and the actions catalog.
- `packages/db`: nullable `graph`, `draftGraph`, `graphLayout` on routines and `graph` on chain
  runs, readable beside the previous release.
- `packages/adapters/src/routines/chain` and `packages/adapters/src/runs/turn`: the graph engine,
  Action nodes, node jobs, expiry and stop.
- `apps/api/src/routes/routine-chains.ts`, `routines.ts`: graph handlers and views.
