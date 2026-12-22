# Proposal

## Why

What a bot may do is split today between a list of disabled built-in tools on the bot and
approval rules kept per account or per Space, named by internal tool names. Nobody can tell from
the bot what it will do without asking, and an approval's "Always allow this tool" changes the
whole account. The chats redesign needs one per-bot answer: for each app, a few plain actions,
each Off, Ask or Allow.

## What Changes

- A catalog of abilities in shared product data: apps (Gmail, Google Calendar, the bot's own
  email, the web, its computer, your computer) with plain actions ("Send email"), the tools each
  action covers, whether it reads or changes things, and a default level.
- Per-bot ability levels (Off, Ask, Allow) stored per bot and action, set only by someone who may
  edit the bot, checked on the server. They join the existing account and Space approval rules at
  the action gate with a fixed precedence (see design).
- Off on an action whose tools are built-ins also turns those built-ins off, so the existing
  "disabled built-in tools" list and Off stay one state, and older clients and the previous
  release keep working.
- New procedures to read "What <bot> can do" and to set one action's level.
- `update_bot` gains an `abilities` field. A change that makes the bot stricter applies at once;
  a change that loosens anything becomes an approval card that only a person can approve, in every
  approval mode, never passed by Auto Review or an allow rule.
- The approval answer gains optional fields: a refusal reason the bot receives, an edited email
  draft as a structured field, and "always" scoped to this bot and action, which sets that action
  to Allow and returns what the app needs to offer Undo. Approval cards name the action they are
  for. The old account-wide "Always allow this tool" answer keeps working.

## Out of scope

- Any web, desktop or mobile UI beyond keeping the apps compiling.
- Changing how Space and account approval rules are stored or edited.
- Per-recipient or per-site scopes for an ability.
- Abilities for apps connected through a custom MCP server (their tools stay on their existing
  per-connection approvals) and for built-ins in no action, which keep today's behaviour.
- Change history and undo for `update_bot` changes other than abilities.

## Capabilities

### New Capabilities

- `bots/bot-abilities`: the abilities catalog, per-bot levels, who can set them, how they combine
  with account and Space rules, how a bot asks for more, and the approval answers that write them.

### Modified Capabilities

## Impact

- `packages/core` (catalog and rule resolution), `packages/contracts` (schemas, procedures, ask
  block and answer fields), `packages/db` (new `bot_ability_rules` table and its reads and writes),
  `packages/adapters` (action gate, tool selection, `update_bot`), `apps/api` (procedures).
- One additive migration; no column is dropped or renamed.
