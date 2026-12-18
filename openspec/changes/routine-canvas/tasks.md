# Tasks

Builds on `routine-graph` (contracts, core and server merged first). Follow the `ui-design` skill.

## 1. Canvas

- [x] 1.1 Add `@xyflow/react`, lazy loaded with the routines page; set the routines chunk budget. Test: `pnpm checks` bundle size.
- [x] 1.2 Canvas with Start fixed, step cards from `@rakazo/ui-web`, both themes, fit and zoom. No test: layout; CI screenshot.
- [x] 1.3 Graph edits as pure functions (`canvas-edit.ts`): add, join (refusing loops, a second line from a Condition port and lines into Start), insert on a line, delete with its lines, duplicate with a deduped name. Test: `canvas-edit.test.ts`, one case per refusal and per edit; loops use `routineGraphOrder`.
- [x] 1.4 Undo and redo over those edits, saving the draft after each. Test: `canvas-edit.test.ts` undo of a delete restores lines.
- [x] 1.5 Add-step menu with search, groups and server labels; drop on empty canvas adds and joins. Test: one component test that search filters and Start is absent.
- [x] 1.6 Position saves through `saveLayout`, debounced with `useSave`. No test: one RPC call; covered by the server's layout test.

## 2. Fields and references

- [x] 2.1 Card settings per kind; Action fields from `stepTools` labels and the tool's schema. No test: forms over existing primitives.
- [x] 2.2 Reference chips by name and the `{}` picker over ancestors' declared outputs. Test: a unit test that the picker offers ancestors only.
- [x] 2.3 Issues on cards, "N to fix", and Turn on, Update, Test disabled while any exists. Test: a component case that Update is disabled with one issue.

## 3. Runs

- [x] 3.1 Test runs the draft; the canvas switches to the run's graph with states and outputs, read only. No test beyond 3.2.
- [x] 3.2 Runs drawer opens a run on its own graph; Ask me answered on its card. Test: a component case that a waiting Ask me card answers with `nodeId`.

## 4. Finish

- [x] 4.1 Remove the vertical builder files the canvas replaces (`chain-view.tsx`, `chain-edit.ts` and their tests) once nothing imports them.
- [ ] 4.2 Typecheck, lint, checks; CI screenshots in both themes embedded in the PR.
