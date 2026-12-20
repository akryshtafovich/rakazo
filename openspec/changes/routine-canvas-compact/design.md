# Design

## Context

The canvas (`apps/web/src/pages/routines/space/canvas/`) draws each step as a 300 px card with
its form on it, on `@xyflow/react`. The builder (`routine-builder.tsx`) owns the draft, undo,
saving, Test and the runs drawer. Positions are saved apart from versions (`saveLayout`); a
routine whose positions were never saved gets `routineGraphLayout` from the server, one column
per depth.

## Decisions

### Free canvas, compact nodes

The canvas stays free: steps are dragged and joined as before. Only the node changes: one line
(mark, name, summary) about 272 px wide, ports on its top and bottom, so a routine reads top to
bottom. Lines are drawn as rounded orthogonal steps. The form moves to a 400 px panel beside the
canvas, opened by selecting one step. The panel edits the same `RoutineNode` through the same
`updateNode` edit, so undo, saving and issues do not change.

### Placement is pure

`canvas-layout.ts` holds pure functions over the graph and its layout:

- `tidyLayout(graph)`: layers by longest path from the sources (`routineGraphOrder`), each layer
  ordered by the average place of its parents, a Condition's Yes before its No, so parallel
  branches sit side by side and Yes/No form lanes; each layer centred on one axis.
- `placeBelow(layout, anchor)`: under the anchor, moved right past any step it would cover.
- `insertBetween(layout, from, to)`: under `from`; when `to` is less than one layer below, every
  step at or below the new one moves down one layer.

A routine has no saved layout when its layout equals `routineGraphLayout(graph)`, what the
server sends for a graph without positions; the builder then shows `tidyLayout` instead. The
first move, add or Tidy up saves positions as today.

### Words are composed on the client

The server sends labels (`stepTools` labels, field labels, output labels) but no summary line.
`step-summary.ts` composes one from a node and those labels: an Action's filled fields in catalog
order (free text in quotes, references by their output label), a Bot's or Send's references
("From Tickets and Results") or the first line of its text, a Condition's question, an Ask me's
references. `run-words.ts` turns a node state into words ("Done, 6 tickets", "Failed after 30s",
"Not reached", "Previewed, not sent", "Waiting for you") and an output into labelled readable
rows instead of JSON. `test-plan.ts` sorts the steps a test reaches into real, waits and preview,
with the rule the server uses: Bots and Conditions run, Actions run when their tool's `effect` is
`reads`, Ask me waits, Sends and other Actions are previewed.

### Runs are a tab

Steps and Runs are tabs of one page. Runs is a list beside the run's own graph (read only, the
same canvas with states) and a panel for the selected step. Test opens its run there. The node
first selected is the failed one, else the one waiting. The Ask me slip and the held Action both
answer through `routines.answer({ chainRunId, nodeId, yes })`.

### Connect links

An unavailable tool's Connect goes where that connection is set up: the calendar under Settings,
Labs; phone calls under Settings, Voice; email and groups in the bot's own chat, where its email
address and groups are set up. There is no deep link to a bot's email page, so that link opens
the bot.

## Risks

- A layer of many parallel steps makes a wide row; Tidy up is a command, never automatic.
- Words like "6 tickets" use the server's English output labels; other locales see the label as
  the server sends it.
