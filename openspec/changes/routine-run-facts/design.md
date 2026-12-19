# Design

## Context

`routine-graph` runs a graph node by node (`packages/adapters/src/routines/chain/graph-runs.ts`)
and stores each node's state in `routine_chain_runs.state`. An Action node runs as a
`routine_step` run whose one fixed call goes through `runFixedToolCall`
(`packages/adapters/src/runs/turn/run-tool-step.ts`). When the call needs approval, the tool gate
pauses the run with an approval card (`pauseRunForInput`), and the node stays `running`. The
existing endpoint that answers that card is `threads.answer` (`botId` or `groupId`, `runId`,
`messageId`, `answer: "allow" | "deny"`); its thread is the routine's chat, which the canvas does
not know.

## Decisions

### Approval as node state

When `runFixedToolCall` returns a pause whose details say `approval: "paused"` (not a secret
request), the run turn records on the node, under the run row lock, `status: "waiting"` and
`approval: { id }`, where `id` is the newest message of the step's run: the card the pause just
wrote. The signal on the `routines` topic follows. A secret request stays as it is.

When the step's run resumes, `graphActionCall` accepts a node that is `waiting` with an approval
for that run, and the turn sets it back to `running` before the call is made, so every way of
answering (chat, push, `routines.answer`, expiry) resumes the node the same way. A denied or
expired card makes the call fail, which ends the node as before.

`routines.answer` with the id of a held Action node answers its card through
`events.answerRunInput` in the run's own thread (`allow` for yes, `deny` for no) and wakes the
run, as `threads.answer` does. So the canvas uses the one endpoint it already uses for Ask me,
and `approval.id` is also the `messageId` `threads.answer` takes, should a client hold the chat.

Status stays one of the existing node statuses: `waiting` already exists for Ask me, maps to the
tree step status `waiting` for older clients, and keeps the graph run `running`. Lost-run repair
treats a held node like a running one.

Alternative considered: derive `waiting` at read time from the run's status. It needs a query per
node per read, and the signal would still have to be published on pause.

### Previews

`sendContent` already fills a Send's title and text; a test now keeps them in
`preview: { title?, text, to }` beside `stub: true` and the existing `output.sent` line. `to`
comes from one function next to `wouldSendText`. A stubbed write Action's preview lists the
catalog field labels with the values it would have sent (the argument names for a connected
app's tool), redacted like its summary, with the action's label as `to`. Previews are cut to the
step text limit.

### Ask me timing

`expiresAt` is set when the node starts, from the same constant its expiry job uses.
`notifyRun` returns whether it handed a notice over; the Ask me's notify after commit records
`notifiedAt` while the node still waits.

### Tool availability, one table

`selectBuiltinToolsForRun` today drops `read_email`/`delete_email` without a mailbox,
`send_email` without a mailbox and a sender, `workspace_calendar` without the calendar,
`place_call` without phone calling and `post_to_group` without another group. Those five gates
move into one exported table, `TOOL_CONNECTIONS` in `run-tool-selection.ts`: each entry names the
fact it needs and the message an editor shows. Tool selection reads the table with the run's
facts; `stepTools` reads it with the install's and bot's facts: the bot has an email address,
this server sends mail, the bot owner's calendar lab, phone calling enabled for the space with a
realtime voice connection, and the bot in a group. Run-only conditions (owner's own chat, a
group run) are not connections and stay where they are.

`effect` uses the rule a test uses to decide whether to call a tool: a connected app's declared
read, else the built-in read-only set. The catalog meta-tools are dropped by
`isLazyCatalogControlRoute`.

### Run facts

`chainRunView` adds `trigger` (`test` for a test, else `event.kind`) and `failedNodeId` (the first
failed node in `routineGraphOrder`, or the first failed step of a tree run). `trigger` reuses the
event kind names (`git`, `chat`, `watch`) rather than new ones.

### Issue warnings

`RoutineGraphIssueSchema` gains code `tool` and optional `warning: true`. The editor read appends
one warning per Action whose built-in is unavailable for its bot. `assertGraphReady` keeps using
only `routineGraphIssues`, so a warning never blocks. Clients do not validate RPC output and the
web only shows an issue's message, so the new code is safe for the previous release.

## Risks

- `place_call` is never offered to a `routine_step` run (it needs a run the owner started), so an
  Action with it fails even when phone calling is set up. `available` reports connections only;
  this is left for a later change.
- Recording a held approval is a transaction after the pause commits. A crash between the two
  leaves the node `running` until the card is answered, as today.
