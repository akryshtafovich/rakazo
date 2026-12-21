# Chats calm: fixes from the first live look

## Why

The first look at the calm chats screen on real data found four problems: the bot panel's header
lets the Now/Settings tabs run over a long name and a two-part status; approval cards show a
checker's internal failure ("Checker timed out.") as if it were the reason to ask; chats still
show routine created/updated/deleted rows written before those rows stopped posting; and a failed
step's "failed" label reads as part of the step's last word to a screen reader. Checking the fix
also showed that the executor tests' database fixtures had fallen behind the run path (a chat
group lookup and bot ability rules), so about 380 of them failed.

## What changes

- Bot panel header: the tabs sit in the flow below the name and status, so the header grows with
  a long name instead of overlapping; the bot is held by the bottom edge; the status line wraps
  instead of cutting off "Its computer is asleep".
- Approval cards: when the automatic checker timed out, failed or could not sign in, the card
  shows the action and its address only. The checker's reason is still stored with the action
  for the audit trail. A real reason from the checker ("ask") is still shown. Nothing changes in
  what is asked or allowed: a new site still needs a person when the checker fails.
- Chats leave out routine created, updated, enabled, disabled and deleted rows already stored.
  Rows for a routine that ended, or that carry a webhook key, still show.
- A failed step's "failed" is separated from the step by a real space.
- Bot ability rules: the run reads the bot only when the person running it chose an Allow, so
  most tool checks make one database query fewer.
- Executor test fixtures mock the chat group lookup and ability rules the run path now reads.

## Out of scope

- Raw JSON already posted by routines before readable lines: those messages carry no mark that
  they came from a routine, and rewriting JSON in every bot reply would break code a bot shows on
  purpose.
- The bot colour on the Thinking choice: it is the bot's identity on its own panel, as the UI
  rules allow.
- Allowing a new site without a person when the checker fails.

## New copy

None.
