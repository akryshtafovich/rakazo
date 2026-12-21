# A bot's settings as one list

## Why

The Settings tab of the bot panel on web mixes five kinds of control (chevron rows, a label-on-top
model row, a five-way segmented control in the bot's colour with a glow, a tile grid, a button
row), five left edges, and a cream card for an empty state on a dark theme. Tiles for two-way
choices (Computer, Chats, Replies) look off whatever they are set to. The "Other bots" row shows
the bot's own description. The design reference `ui-design/references/clay.md` prescribes this
layout and also forbids paper for settings, so it contradicts itself.

## What changes

- One row grammar on one edge, three trailing controls: chevron opens a page, value with
  up-down chevrons opens a menu, a switch turns something on or off.
- Order: Instructions, Model, Thinking; Notifications, Read replies aloud, Daily check-in,
  Replies; What it can do, Memory, Who can use it, Chats, Computer, Other bots, Email; then
  Export and Share as template, with Clear conversation red only on hover.
- Instructions become a row with a two-line excerpt on the dark sheet; no paper.
- Thinking, Replies, Chats and Computer become menus; each option's explanation moves into the
  menu. The Chats change still asks to confirm.
- "Other bots" shows no value. The header reads "Ready · Computer asleep".
- `clay.md`: settings section rewritten to this list; paper stays only for what a bot made.
- Mockup: `rakazo-contest/bot-settings-redesign.html` (local, outside the repo).

## Why not smaller

Recolouring the segmented control or the card keeps four control kinds and the misleading tiles;
the problem is the mix, and the reference would rebuild it.

## Out of scope

Mobile bot settings (already a native list); new settings.

## New copy

"Tell it what to do and how" (empty Instructions, was "Nothing yet. Tell it what to do and how."),
"Read replies aloud" (was "Read aloud"), "Computer asleep" (was "Its computer is asleep"), menu
option names for Chats ("One shared chat", "A private chat each") and Computer ("Shared with other
bots", "Its own").
