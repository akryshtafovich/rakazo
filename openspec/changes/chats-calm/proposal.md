# Proposal

## Why

The chats screen on web and desktop shows too much at once and says too little of what matters.
The chat you already opened is the loudest row while a bot waiting on you sits third. The header
and the bot panel use different status words. Tool activity is either hidden or shown as internal
tool names. An approval card asks to "Allow once / Always allow this tool / Deny" without showing
what it sends, and "always" changes the whole account. What a bot may do is a dropdown of about
thirty internal names. Creating a bot asks for its shape and colour before its job.

The server already answers all of this (changes `bot-abilities` and `bot-record`): one `presence`
per bot, `needsYou`, plain work `summary` lines, per-bot abilities, approval answers with a
`reason`, an `edited` draft and `alwaysFor: "bot"`, a change history with sources, `job` on create
and `suggestName`. This change makes the web app (which Electron hosts) use it.

## What Changes

- **Chat list.** A "Needs you" group on top, only while a bot waits, oldest first, each row saying
  what the bot wants. Under it the other chats in recency order under "Recent". Groups are a
  heading and a list. The selected row is a neutral surface step; the bot's colour marks only
  unread. The build hash, the lone Space's name and the "Connect apps" button leave the list.
- **One status word** from `presence` in the chat header, the row and the bot panel: Ready,
  Working, Waiting for you, Could not finish. The panel adds "its computer is asleep" when it is.
- **Calm transcript.** Each run's work is one line: present tense with a running timer while
  live, the server's past-tense `summary` when done. It opens into plain steps with the total
  time at the bottom. A run with a failed step opens itself. The "Show tool activity" preference
  goes; the line always shows. Answered approval cards fold to one line. "Copy id" goes.
- **Approval card.** An email approval shows To, Subject and the message. Buttons: Send,
  "Always let <bot> <action>" (only when the card offers it) and Don't send. Edit edits the draft
  in place and sends it as `edited`. Always sends `alwaysFor: "bot"`; the folded line then offers
  Undo and Change. After Don't send the composer asks "Tell <bot> why, or what to do instead" and
  the next message is sent as the refusal `reason`. The card never disables the composer.
- **"What <bot> can do"** in bot settings replaces the "Disable a tool" dropdown: each app, its
  actions, and an Off / Ask / Allow radio group per action.
- **Changes through chat.** The instructions card reads "Update my instructions?" with Update,
  Edit and Not now; once applied it folds to "Instructions updated · Undo · Open". Other changes
  fold to a line with Undo. The instructions page lists "Changes" with where each came from
  ("In chat, today 9:44 · See message") and Restore.
- **Composer:** attach, text, dictate, send. The model picker leaves the composer (the model is in
  bot settings); calling moves to a button in the chat header.
- **Bot settings read first:** instructions on paper, then rows What it can do, Model, Who can use
  it, Memory, then the tiles without the standing "Tap to change" sentence.
- **Create bot:** "What should it do?" first, required, focused, with template chips; Name second,
  suggested from the job; colour optional; no shape picker; Import is a button in this dialog.
  Create opens the new chat with focus in the composer.
- **Menus:** the chat row menu has six items (Pin, Mark as unread, Snooze, Move to, Archive,
  Delete); "+" has New bot and New group chat.

### New user-facing strings

"Recent", "Working", "Waiting for you", "Its computer is asleep", "Took {0}",
"Always let {botName} {action}", "Don't send", "Not sent", "Email to {0}",
"{botName} can now {action} without asking", "Change", "Tell {botName} why, or what to do
instead", "Just don't send", "Update my instructions?", "Update", "Not now", "Open",
"What {botName} can do", "What it can do", "Off", "Ask", "Allow", "Blocked by an approval rule",
"Changes", "In chat, {0}", "In settings, {0}", "See message", "Added “{0}”", "Removed “{0}”",
"Edited the instructions", "Who can use it", "What should it do?", "Morning briefing",
"Inbox triage", "Pull request reviews", "Topic watch" and one job sentence per chip, "Import a
bot", "Call {botName}". Found while building: "today", "yesterday" (inside "In chat, {0}"),
"failed" (a failed step), "Did # step(s)" (a run with no summary), "Instructions updated",
"Could not change what it can do", "Could not undo", "Could not send". Each is a label, a status
or a button the screen needs; none explains a control.

## Out of scope

- Mobile. It keeps working: every field it reads is optional and older answers stay valid; the
  mobile redesign is its own change.
- Edit and Try again on messages.
- Server changes beyond wiring. What needs the server is listed in design.md.
- Moving the Computer and Chats tiles into "Who can use it", the first-chat slip, the group chat
  header menu, and the bell moving to the rail.

## Capabilities

### New Capabilities

- `chats/chats-calm`: how the web chats screen orders chats, shows a bot's status and work,
  asks for approvals, shows and changes what a bot can do, records changes, and creates a bot.

### Modified Capabilities

None.

## Impact

- `apps/web/src`: sidebar roster and header, chat header, transcript and message cards, approval
  and draft cards, composer, bot panel and settings, create-bot dialog, menus.
- `apps/web/e2e/fixtures`: a static chats fixture for screenshots.
- No contract, database or API change.
