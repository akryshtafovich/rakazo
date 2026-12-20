# Design

## Context

Approval rules today belong to one person: their account copy, or their override for one Space.
A run reads the rules of the user it runs for. Resolution: any matching Deny wins; otherwise the
most specific matching rule decides (connection tool and site, then tool, connector, category);
with no rule the approval mode decides. A bot also has a list of disabled built-in tools that
removes them from its runs. Approval answers are accepted only from the run's user.

## Goals / Non-Goals

**Goals:** one per-bot level per plain action; a Deny from the account or Space never loosened;
a bot unable to loosen itself; compatible with the previous release during a deploy.

**Non-Goals:** UI; replacing account and Space rules; new statuses or enum values that older or
mobile clients parse.

## Decisions

- **Catalog in `packages/core/src/bots/abilities/`.** Plain data: app id, name, how it is shown
  (a connected provider slug, the bot's own mailbox, or always), and actions with tools, effect
  and default. Tools are Composio action slugs for Gmail and Google Calendar and built-in names
  for the rest. Defaults follow today's behaviour where the brief would otherwise break bots:
  the bot's own computer (files, commands) and typing on its own browser are not gated today, so
  they default to Allow; "Your computer: Run commands" defaults to Ask, as today. Google Calendar
  "Create and move events" defaults to Ask because events invite other people.
- **Precedence.** Bot levels become extra rules at the gate. Off becomes a Deny (wins like every
  Deny). An explicit Ask or Allow is a rule more specific than any account or Space rule, so it
  decides between asking and allowing; Deny from anywhere still wins. A chosen Allow is only added
  for runs of the person who chose it (`updatedByUserId`), while they may still edit the bot, so
  one editor's Allow never lifts another member's Ask: their runs fall back to their own rules.
  Off and Ask apply to every run, since they only tighten. A default Allow joins only for the app
  tools its action names (`allowsByDefault`: creating a Gmail draft), as the least specific rule;
  updating or deleting a draft keeps its old approval. A default Ask adds nothing: today's rules
  and mode decide.
  Alternatives: "strictest wins everywhere" would make every old account Ask block the "Always
  send" button and keep bots dependent on account rules, which the redesign removes; "bot overrides
  everything" would let a bot Allow loosen a Deny, which the safety property forbids.
- **Approval mode.** Never ask still runs Ask-level actions without asking, as it does for an
  account Ask rule today. Mandatory asks (purchases, explicit-approval tools, held calls) still
  ask whatever the level.
- **Storage.** New table `bot_ability_rules (botId, action, level, updatedByUserId, timestamps)`,
  unique per bot and action, cascading with the bot. Setting Off also adds the action's built-in
  tools to `disabledBuiltinTools`; only a loosening from Off removes them, and the bot alone can
  never remove one. A built-in action reads Off when its row says Off or when any tool it covers
  is disabled, so a tool its owner turned off comes back only by a change a person approves. A
  level back at a built-in's default, or any default Allow, deletes the row instead of storing a
  chosen level, so the action behaves as before anyone chose. This keeps the older list as the one
  source tool selection reads, so the previous release honours Off for built-ins during a deploy.
- **Audit.** Every level change records `approval.policy.changed` (kind `bot_ability`, with the
  bot, action, levels and whether it came from Settings, an approval card or the bot) after its
  transaction commits.
- **Authorization.** Reads need a bot the actor can see; writes use the existing
  `assertEditableBotInSpace` (bot owner, Space owner, or an editor where the bot allows it).
- **`update_bot abilities`.** Each requested change is compared to the current level. Stricter
  ones apply in the handler. If any loosens, the call must carry only `abilities`, is held for an
  approval card ("Let <bot> do more?"), and is marked as needing a person in every mode, so Auto
  Review, allow rules and Never ask do not pass it. Only a run whose user may edit the bot can ask;
  the approved replay writes through the same checked function.
- **Answers.** `reason` is stored on the denied effect and returned with the denial text. `edited`
  is the structured form of the existing JSON draft answer. `alwaysFor: "bot"` with answer
  `always` is accepted only when the card offers "always" and carries `ability`; it approves the call and sets the action to
  Allow in the same transaction; the answer returns `{ ability: { botId, actionId, level,
  previousLevel } }`. Old `always` keeps saving the account rule.

## Risks / Trade-offs

- [Composio renames a slug] → the tool falls out of its action and keeps today's behaviour; the
  catalog test lists the slugs in one place to update.
- [Deploy window: the previous release ignores `bot_ability_rules`] → while old code still runs,
  an app action set Off or Ask for a bot (Gmail, Google Calendar, its email) follows only the run
  user's own rules and approval mode, as before this change. With Never ask or an account Allow
  rule, an old worker could send without asking although the bot says Ask or Off. Built-in Off
  holds, since it is also written to `disabledBuiltinTools`. Writing the app levels as account
  rules instead would change that person's other bots, so they are not mirrored; the window lasts
  until old workers drain, and new levels can only be set through the new release's API.
- [A Deny for an action reaches the gate but the model still sees the connector tool] → refused at
  the gate with a plain message; connector lists are dynamic, so they are not filtered.

## Migration Plan

One additive migration creating `bot_ability_rules`. The previous release ignores the table; it
still honours Off for built-ins through `disabledBuiltinTools`. Rollback leaves the table unused.
