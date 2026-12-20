# Tasks

## 1. Catalog and resolution

- [ ] 1.1 Abilities catalog in `packages/core/src/bots/abilities/`; verified by a core test that no tool is in two actions and defaults follow the rule (reads and drafts Allow, send/delete/buy Ask, none Off)
- [ ] 1.2 Turn bot levels into gate rules with the chosen precedence; verified by core tests for Off, Space Deny over bot Allow, bot Ask over account allow, bot Allow over account ask, Allow ignored for non-editors, default Allow under account rules

## 2. Contracts and storage

- [ ] 2.1 Contract schemas and `bots.abilities` / `bots.setAbility` procedures, optional `ability` on ask blocks, optional `reason`, `edited`, `alwaysFor` on answers and optional `ability` in the answer output; covered by typecheck (plain Zod, no test)
- [ ] 2.2 Migration and Prisma model `bot_ability_rules`; db functions to read and set levels with the edit check and the `disabledBuiltinTools` sync; verified by a postgres test (owner sets, non-editor refused, Off syncs the built-ins and back, legacy list reads Off)

## 3. Gate, tool selection and update_bot

- [ ] 3.1 Gate loads bot rules for the run and merges them; verified by the core resolution tests plus a gate test that Off refuses a connector call
- [ ] 3.2 `update_bot abilities`: tightening applies, loosening is held for a person in every mode; verified by tests including Never ask and a run tainted by outside text
- [ ] 3.3 Approval card names its action; answer `reason`, `edited`, `alwaysFor: "bot"`; verified by postgres tests on answering (reason reaches the result, always sets Allow and returns previous level, old always still saves the account rule)

## 4. API and checks

- [ ] 4.1 API handlers for the new procedures; verified by the db postgres test of the functions they call and typecheck
- [ ] 4.2 `npx turbo check`, relevant vitest suites, biome, `pnpm checks`
