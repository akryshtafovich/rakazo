# Design

## Context

The tree engine (`openspec/changes/routine-steps`) stores a routine's chain in `routines.steps`,
freezes it into `routine_chain_runs.steps` when a run starts, and records one state per step in
`routine_chain_runs.state`. `nextRoutineStep` in `packages/core/src/routines/routine-chain.ts`
walks the tree and returns one step to start. `advanceChainRun` and `settleChainStep` in
`packages/adapters/src/routines/chain/chain-runs.ts` apply it under a row lock. Three things in it
do not carry over to a graph:

- the run has one `waiting` status and one `waitingStepId`, and `settleChainStep` drops a result
  when the run is not `running`, so a branch that finishes while another waits is lost;
- `settleChainStep` claims the step's `runs` row before it locks the chain run row, the reverse of
  `advanceChainRun`, so two settles can deadlock once nodes run in parallel;
- only an email send has a backup job, keyed by run, so a second job would replace the first.

The branch `routine-tool-steps` adds a tool step (`runFixedToolCall`), argument templates
(`{{previous}}`, `{{start}}`) and the `routines.stepTools` read. This change keeps the tool call
and the read, and replaces the templates with references.

## Goals / Non-Goals

**Goals:** a graph format with explicit references; an executor whose behaviour is fixed by five
properties a test checks on random graphs; per-node state; durable transitions; tree routines that
keep working and open in the new editor; a previous release that refuses graph routines loudly.

**Non-Goals:** the canvas, mobile editing, loops, rule conditions, retrying a node.

## Decisions

### Graph format

`packages/contracts/src/routines/routine-graph.ts`:

```ts
RoutineGraph = { nodes: RoutineNode[]; edges: RoutineEdge[] }
RoutineEdge  = { id; from; port: "out" | "yes" | "no"; to }
RoutineNode  = { id; name; kind, ...config }
  start
  bot        botId, instruction, modelProvider, modelId, thinkingLevel
  action     botId, tool, args (JSON, strings may hold references), askFirst
  condition  botId, question
  ask        show, question
  send       to: chat | email_owner | email_sender | notify, title, text
RoutineGraphLayout = Record<nodeId, { x; y }>
```

Node ids match `[A-Za-z0-9_-]{1,40}`, so a reference never needs quoting and tree step ids (`s` and
eight letters or digits) are valid node ids as they are. Caps: 40 nodes, 80 edges, 8,000
characters for an instruction, a text, a `show` or an action's arguments, 500 for a question, 60
for a name, 200 for a title.

Two levels of checking, because a draft must save while the owner is still building it:

- **The schema refuses** what no editor sends: not exactly one Start, duplicate node or edge ids,
  an edge to or from a node that is not there, an edge into Start, a self-loop, the same line twice,
  `yes`/`no` from a node that is not a condition, `out` from a condition, two edges from one
  condition port, a cycle, and anything past the caps. The canvas refuses a connection that would
  close a loop, so a cycle can only come from a broken client.
- **Issues** (`routineGraphIssues` in core) block Turn on, Update and Test but not saving a draft:
  a node Start cannot reach, a blank instruction, question, `show`, send text or tool, a bot the
  owner cannot use, reply-to-sender without an email trigger, and every reference to a node that is
  not there, is not an ancestor, or has no such field. Each issue names its node, so the canvas
  shows it on the card.

Names: the server runs `dedupeRoutineNodeNames` on save. A blank name takes the kind's label
(Start, Bot, Action, Condition, Ask me, Send); a repeated name, compared without regard to case,
gets " 2", " 3" in node order. Start is always named Start.

### Node outputs

Declared in core (`routineNodeOutputFields`), stored as JSON on the node's state:

| Kind      | Output                                                                                                                                                                                                                                               |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| start     | `text` (the event as plain text, as the tree engine gives every step), plus per trigger: schedule `time`; manual `input`; webhook `body`; git `event`, `title`, `url`, `body`; email `from`, `subject`, `body`; chat `from`, `text`; watch `summary` |
| bot       | `result`                                                                                                                                                                                                                                             |
| action    | the tool's result object; the catalog declares its fields; a connected-app tool declares none, so any field is accepted on save and checked when the node runs                                                                                       |
| condition | `answer` (`"yes"` or `"no"`), `reason`                                                                                                                                                                                                               |
| ask       | `answer` (`"yes"`), `text` (the shown text as the owner left it)                                                                                                                                                                                     |
| send      | `sent` (one line: what was sent, or for a test what would have been)                                                                                                                                                                                 |

Decided here: Start declares the union of the fields of the routine's triggers plus `manual`
(every routine can run by hand and be tested). A run started by a trigger that lacks a referenced
field fails the referring node with a reason, like any missing field. Start also declares `text`
because a tree routine's steps always got the event as text; without it a converted routine would
lose that input.

A large output is cut to 20,000 characters of JSON by `capRoutineNodeOutput`, which shortens
strings and drops trailing list items and fields, and the state records `truncated: true`. A
reference into the cut part fails with a reason that says the output was cut.

### References

`{{node_id}}` is the node's whole output; `{{node_id.field.path}}` is a field, and a number
segment indexes a list (`{{find.tickets.0.title}}`). In core (`routine-references.ts`):

- `fillRoutineReferences(value, scope)`: for action arguments, a send's title and text and an
  Ask me's `show`. Walks strings at any depth. A string that is exactly one reference keeps the
  value's type, so a list reaches the tool as a list; otherwise the value is written into the
  string (text as is, anything else as JSON).
- `routineInstructionData(text, scope)`: for a bot's instruction and a condition's question. Each
  reference becomes a marker with the node's name, `[Find tickets.tickets]`, and the values come
  back as separate data entries that the prompt puts in data blocks. Decided here: the content of
  earlier steps may come from outside (an email, a web page), and `routine-step-trust` requires
  outside content to reach a bot as data, never spliced into its instruction.
- A reference to an ancestor that was skipped (the other side of a condition before a merge)
  reads as empty: `""` in text, `null` as a whole value. Decided here: a merge after a condition
  is the way to rejoin branches, and the step after it must be able to name the branch that did
  not run. A started node's ancestors are always done or skipped: a failed ancestor would have
  blocked it.
- A missing field on a done node is an error: `Find tickets has no field 'items'`.
- `{{previous}}` and `{{start}}` are not read in a graph; the converter rewrites them.

Bot and condition nodes also get the start event as a data block, as tree steps do today.

### Executor

`packages/core/src/routines/graph/routine-graph-run.ts`, pure over `(graph, states)`.

Node states: `pending | running | waiting | done | skipped | blocked | failed | declined |
cancelled`; a node with no state is pending.

| Source node                          | Edge `out` | Edge `yes` / `no` (from a condition)                    |
| ------------------------------------ | ---------- | ------------------------------------------------------- |
| done                                 | live       | live when `output.answer` equals the port, else skipped |
| skipped                              | skipped    | skipped                                                 |
| failed, declined, blocked, cancelled | blocked    | blocked                                                 |
| pending, running, waiting            | unresolved | unresolved                                              |

`nextRoutineNodes(graph, states)` goes through the nodes once in topological order on a working
copy. A pending node whose incoming edges are all resolved resolves: any blocked → `block`; else
any live → `start`; else → `skip`. Start, with no incoming edges, is started; any other node without incoming edges (only a draft
has one) is skipped rather than run. Skipped
and blocked nodes are written to the copy before their descendants are looked at, so one call
returns the whole cascade: `{ start, skip, block }`, node ids in topological order. The caller
records them in one transaction.

`routineGraphRunStatus(graph, states)`, read after the caller applied the transitions: `running`
while any node is pending, running or waiting; else `failed` if any failed; else `stopped` if any
was declined or cancelled; else `completed`. It is derived and never a gate: a result is accepted
while the run is `running`.

`routineNodesToCancel(graph, states)`: the nodes Stop marks cancelled (pending, running, waiting).

Properties, each a fast-check test on random DAGs of up to 20 nodes with random outcomes and random
finishing orders (`routine-graph-run.property.test.ts`):

- **P1** every run ends: when no node is running or waiting and `nextRoutineNodes` returns
  nothing, no node is pending.
- **P2** a node starts at most once.
- **P3** final node states do not depend on the order in which parallel nodes finished.
- **P4** a node never starts while one of its incoming edges is unresolved.
- **P5** a started node has at least one live incoming edge and no blocked one, so the descendants
  of a blocked or skipped node start only when another live path reaches them.

### Storage and compat with the previous release

Routines: nullable `graph`, `draftGraph`, `graphLayout`. Chain runs: nullable `graph`.

Decided here: chain runs reuse `state` for node states (`Record<nodeId, RoutineNodeState>`, the
shape chosen by `graph` being set) instead of a new `node_state` column. Every reader in the
previous release (`lockChain`, `chainRunView`, `routineToolStepCall`, `resumeChainSend`) parses
`steps` before it reads `state`, so the sentinel below makes it stop before it can misread the
state; states and graph are always read and written together under one row lock; and there is no
column to drop later. `runs.routineStepId` holds the node id.

For a graph run, and for a routine whose live version is a graph, `steps` holds the sentinel
`[{"id":"graph","kind":"graph"}]` (`ROUTINE_GRAPH_STEPS_SENTINEL`): written when a routine is
created as a graph, and when a graph first goes live on a tree routine (until then its tree keeps
running and the graph is only `draftGraph`, which the previous release ignores). The previous
release then:

- timer start: sees `steps` set, creates a chain run, and its advance throws when parsing `steps`
  (loud, logged, nothing runs). An empty array was rejected as a sentinel: the old `nextRoutineStep`
  would read it as completed;
- event start: `safeParse` fails and the routine is skipped, without running;
- `routines.run` by hand: `RoutineStepsSchema.parse` throws, the client sees an error;
- `routineView`: reads the routine as a one-prompt routine with an empty prompt and refuses
  prompt edits (`steps != null`);
- jobs: `routine.chain` for a graph run throws in `resumeChainSend` and is retried, so the new
  release's worker takes it; `routine.node` is unknown to it and is retried the same way.

The new release reads `graph` first: a routine with `graph` set runs as a graph; otherwise
`steps` (or the prompt) is the tree, converted on read by
`routineGraphFromChain` with `routineGraphLayout`, and runs on the tree engine until saved as a
graph. API views add `graph`, `draftGraph`, `graphLayout` and keep `steps` (for a graph routine,
its nodes in run order as flat steps, so older mobile builds show a read-only list). The tree
code stays until a later change removes it with `compat-shim(after vX.Y.Z)` markers.

### Durability

Following AGENTS.md:

- Every transition is one transaction: lock the chain run row `FOR UPDATE`, then any `runs` row
  (this change fixes `settleChainStep` to lock in that order), record node states, apply
  `nextRoutineNodes`, write the derived status, and replace the keyed backup job
  `routine.chain:<chainRunId>` (`saveGraphRun`). Work starts after commit. The job re-evaluates the
  run, which is idempotent.
- Decided when meeting the code: the run's job is due in a minute while a transition is due (a
  settle committed, its advance not yet), in 15 minutes while a node runs, and is deleted once the
  run ends or only waits for the owner. Node runs have no single attempt timeout to wait for, and
  need none from this job: the run recovery already restarts a run whose wake was lost and hands
  back a result whose settle was lost, so this job only has to cover the advance.
- A run is created with its run job in the same transaction (the timer's claim included), so a
  crash before the first advance is picked up; a repeated delivery that finds its run by start key
  advances it too. An advance fails a running node whose run is gone (deleted with its chat or
  bot), so the run ends. The signal to clients is published after the work starts, best effort.
- A run the previous release started on a graph routine (sentinel in `steps`, no `graph`) reads as
  failed, and is closed as failed by the next start of that routine or any advance of it, so it
  never counts against the cap.
- An email send whose key the mail store already holds ("interrupted") is not sent again: the mail
  store saves an email before handing it to the provider, so the row cannot tell a crash before
  the hand-over from one after it. The node is done with "Maybe emailed <to>: an earlier try
  stopped midway, so it was not sent again" rather than a claim that it went.
- A notify send is at least once: the push goes out before the node is recorded, so a crash
  between them repeats it from the node job. An Ask me's push goes after commit with no backup of
  its own; a lost one leaves the question in the waiting list, where the apps show it. Both kept:
  a duplicate or missed push is cheaper than a delivery journal for notices.
- Sends (and later Ask me expiry) back up each node on its own key
  `routine.node:<chainRunId>:<nodeId>`, so finishing one node never clears another's backup.
  Decided when meeting the code: this is the existing `routine.chain` task with a `nodeId` in its
  payload rather than a new task; the previous release strips the unknown field, fails on the
  sentinel and retries it, as it would an unknown task. An Action needs no node job: its run is
  recovered like any run. Notify sends go the same way: the node is done only once the notice went out. Sends keep the
  delivery key `routine-send:<chainRunId>:<nodeId>`; an
  Action's run keeps the nonce `routine-node:<chainRunId>:<nodeId>`; bot and condition runs keep
  `routine-step:<chainRunId>:<nodeId>`.
- An Action's output is kept on its node state by its run (`keepRoutineActionOutput`) right after
  the tool returns and before the run completes, so the settle, live or after a crash, records the
  tool's object, not its text. Before calling, the run reads its node (`graphActionCall`): a node
  no longer `running` under this run (stopped, settled) ends the run without the call, and a kept
  output is handed back instead of calling again, so a run requeued after its call (a worker
  shutting down, a database outage) never repeats it. A tool gated by approval also has the effect
  journal; this covers the rest.
- A previous-release worker that claims an Action node's run has no fixed call and runs it as a
  model turn. Its prompt (`routineActionPrompt`) asks for no tool and one word, and the settle
  fails an Action that ended with no kept output ("This step ran on a server that could not take
  it"). Accepted for the deploy window: the run has the bot's tools and a model could still call
  one, as any routine turn could; graph routines exist only once the new release is live.
- A node result is accepted while the run is `running`, whatever other nodes do. A result for a
  node that is already settled re-runs the evaluation instead of returning early, which repairs a
  crash between the settle and the advance.

### Ask me, Stop and the cap

- Ask me: the node is `waiting`, with the shown text (references filled) as its output until the
  owner answers; its node job is set to 7 days, and when it fires on a node still
  waiting the node becomes `declined` with "No answer in 7 days". Starting to wait pushes a
  notification to the owner. `routines.answer` takes `{ chainRunId, nodeId, yes, text? }`
  (`nodeId` may be left out while exactly one node waits, so older clients keep answering;
  `result` stays accepted as the old name of `text`). The waiting list finds graph runs with status
  `running` and a waiting node in `state`, and lists the run once per waiting node with that node
  as `run.waiting.stepId`. The push is the approval one: `notifyRun` with kind `help`.
- Stop: `routines.stopChainRun({ chainRunId })` (`stopRun` already names stopping one run by its
  run id) marks `routineNodesToCancel` cancelled, deletes their node jobs, cancels their runs after
  commit through the thread stop, and the run's status becomes `stopped`. A tree run stops the same
  way: its running or waiting step is marked failed "Stopped". Stop on a stopped run hands back
  the runs of its stopped nodes again, so pressing Stop after a crash between the two finishes the
  cancel; an Action whose node was stopped makes no call.
- Bot access: a node run is created only for a bot the routine's owner may use (`visibleBotWhere`
  for them, in `createRoutineStepRun`), whatever started the run, else the node fails "The bot for
  this step is gone or is not one you can use". `createDraft` refuses a graph naming a bot its
  caller may not use (the graph is live at version 0), and Run now refuses a graph with issues,
  judged for the routine's owner, like publish and test.
- Cap: starting a graph run (`graphRunStart`, in the transaction that creates the row, the
  timer's claim included) locks the routine row and counts its `running` chain runs; at 5, it
  records a finished run with status `skipped` whose Start state is `skipped` with the reason "5
  runs of this routine are still running". Test runs count too. Tree routines keep today's
  behaviour.

### Actions catalog

`packages/core/src/routines/actions/routine-actions.ts`: product data, one entry per builtin
tool the plan lists: tool name, group label, action label, labels for the fields the card shows,
and output fields with labels. Output fields were checked against the real handlers (for example
`ticket_create` returns `{ ticket }`, `board_tickets` `{ tickets }`, `web_search` `{ results }`,
`web_fetch` `{ url, title, text, truncated }`). `routines.stepTools` adds `label`, `group`,
`fields` and `outputs` from it for builtin tools; connected-app tools have none. Clients render
what the server sends.

### Action nodes and test runs

An Action node runs as today's tool step: a run with `trigger: "routine_step"` whose turn is
`runFixedToolCall`, with arguments from `fillRoutineReferences`. `askFirst` true asks the owner
before the call even where the approval policy would allow it; the canvas sets it to false for a
tool the server marks read-only. The node's output is the tool's result object (unwrapped from
`agent_tool_result`), not its text. A test run calls read-only tools and does not call the others.
Decided when meeting the code: the node's output in a test is a stand-in shaped by the fields the
catalog declares (`routineActionTestOutput`: each leaf its label in brackets, `[Title]`), marked
`stub: true`, and a field the stand-in lacks reads as empty, so references after it keep working
(a connected-app tool declares none and gets `{}`). The readable `Would run <label> with
<arguments>` goes in the node state's `summary`. Sends say `Would …` in `sent` as today.

A test of a graph starts from the owner's sample if given, else the start event of the routine's
last real run, else `routineSampleEvent` for its first trigger, so Start holds the fields the
steps read.

### API

- `routines.graph({ routineId })` → `{ routineId, graph, draftGraph, layout, issues, outputs,
  live, version }`: a tree or one-prompt routine comes back converted; `layout` is the stored one
  over `routineGraphLayout`; `issues` and `outputs` (each node's declared fields with labels, from
  `routineNodeOutputs`; null for any field) are of the draft, else the live graph.
- `routines.saveGraph({ routineId, graph })` → the same view: stores `dedupeRoutineNodeNames(graph)`
  as `draftGraph` and clears a tree draft. `publish`, `discardDraft` and `test` take the graph
  draft when there is one; `publish` and `test` refuse with a `ClientError` naming the first issue.
  `saveDraft` (tree steps) refuses a graph routine. `createDraft` takes `steps` or `graph`; a graph
  routine is created with `graph`, `draftGraph` and the sentinel in `steps`, off, at version 0.
- `routines.saveLayout({ routineId, layout })` → `{ ok }`: never touches a draft.
- `routines.testRun` (Run now) → `{ runId, groupId, chainRunId? }`: `runId` is null when a graph's
  first nodes run no bot (Ask me, a send); `chainRunId` is set for a routine of steps or a graph.
- Chain run views add `graph` and `nodes` (node states) for a graph run, and keep `steps` and
  `state` as the nodes in run order as flat steps (`routineGraphSteps`) with their states mapped
  (blocked reads skipped, cancelled reads failed), so older clients show graph runs read-only.
- Start fields: the event gains optional `fields`; the GitHub delivery sets `event`, `title` (the
  pull request's, issue's, release's or run's, else the event name) and `url` (else the
  repository's), and a message delivery sets `from` (the sender's name, else its handle).

## Risks / Trade-offs

- **Old release during deploy**: a graph routine due during the window fails loudly on the old
  worker for that occurrence. Accepted: graph routines exist only after the new release is live.
- **References to a skipped branch read as empty**: a step may run with an empty value where the
  owner expected one. Accepted: the alternative, failing the node, would make a merge after a
  condition unusable.
- **Two levels of checking** mean a saved draft may hold issues; Update and Test refuse it.

## Migration Plan

1. Migration adds the nullable columns. Nothing is backfilled.
2. Release the graph engine and RPCs. Tree routines keep running unchanged.
3. Rollback: the previous release refuses graph routines loudly (above); tree routines run.
4. A later change removes the tree engine and the sentinel handling.

## Open Questions

None blocking. Mobile's read-only list reads `steps` as sent by the server.
