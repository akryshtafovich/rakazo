# Tasks

Builds on `routine-canvas` and `routine-run-facts`. Follow the `ui-design` skill.

## 1. Words and placement

- [ ] 1.1 `step-summary.ts`: a step's one-line summary from its settings and the server's labels. Test: `step-summary.test.ts`, one case per kind.
- [ ] 1.2 `canvas-layout.ts`: `tidyLayout`, `placeBelow`, `insertBetween`, and whether a layout was never saved. Test: `canvas-layout.test.ts` (layers and lanes, no overlap, insert shift).
- [ ] 1.3 `test-plan.ts`: real, waits and preview groups. Test: `test-plan.test.ts`.
- [ ] 1.4 `run-words.ts`: a node state in words and an output as readable rows. Test: `run-words.test.ts`.

## 2. Canvas and panel

- [ ] 2.1 One-line step nodes with small ports top and bottom, Yes/No ports on a Condition, "Yes" on the line after an Ask me, "+" under a step with nothing after it; no attribution, no floating toolbar. No test: drawing; fixture screenshots.
- [ ] 2.2 Step panel with name, fields, "Insert a result", "Passes on", Ask me first for `changes`, Duplicate and Delete. No test beyond 1.1 and the existing reference picker test.
- [ ] 2.3 Placement on add and insert, Tidy up in the canvas controls, a never-saved layout opened tidied. Test: 1.2.
- [ ] 2.4 Warnings as an icon and a panel notice; "N to fix" only for blocking issues. Test: `canvas-ui.test.tsx` case that a warning alone leaves Test enabled.

## 3. Header and menu

- [ ] 3.1 Header: switch with the next run, tabs, "Edited, not published" and Publish, Test, menu. Test: `canvas-ui.test.tsx` case that a live routine with a draft shows Publish and one with issues disables it.
- [ ] 3.2 Add-step menu with verbs, server groups and "Not connected yet" with Connect. Test: `canvas-ui.test.tsx` search case, and a case that an unavailable tool is not addable.

## 4. Test and runs

- [ ] 4.1 Test popover from `test-plan.ts`; Start test opens the run in the Runs tab. Test: 1.3.
- [ ] 4.2 Runs tab: list, run header with Stop run and Run again, read-only graph with state words, node panel with output, failure, preview, Ask me slip and held Action. Test: `canvas-ui.test.tsx` cases that the Ask me slip and Allow answer with the node's id.
- [ ] 4.3 Remove the runs drawer, the run bar, `run-state.tsx` and `start-card.tsx` once nothing imports them.

## 5. Finish

- [ ] 5.1 Fixture page `e2e/fixtures/routine-builder.html` over invented data; screenshots of edit, add menu, panel, test, tested, waiting and failed in both themes, and the declutter pass. No test: visual.
- [ ] 5.2 `npx turbo check`, lint, `pnpm checks` (bundle budget), the routines web tests.
