# A bot's panel without tabs

## Why

The panel opens on Now, where nothing about how the bot is set up can be read, and most of the room
goes to its header. What a bot has is split between the two tabs: its computer rests and wakes on
Now, is shared or its own in the middle of Settings, and keeps awake at the end of it. Setting
groups have names only for screen readers, and "What it can do" lists apps without saying what the
bot does unasked.

## What changes

- One surface, no tabs. The panel lists the bot's things: Computer, Work, Instructions, Model,
  Replies, What it can do, Memory, People, Other bots.
- A row is a small picture, a name and a line that says how it is now. It opens in place to
  everything about that thing. Several can be open. A direct action (Wake, Open) sits beside the
  row, never inside its button, and every row carries the same chevron.
- Rows a person can do nothing in, and see nothing in, are left out.
- A solid bar with the bot's name appears once its name scrolls away.
- Chat cards and the model shortcut open the right row.
- The row is a shared piece, `ThingRow` in `packages/ui-web`.
- `clay.md`: panel and settings sections rewritten to this.

## Replaces

`bot-settings-one-list` for web: its Settings tab, its row order and the pages behind its rows are
gone. Its other rules stay: a row shows only a value about what it opens, no paper card, no tiles,
the Chats change still asks to confirm.

| Was                                                            | Now                                           |
| -------------------------------------------------------------- | --------------------------------------------- |
| Now and Settings tabs                                          | one list                                      |
| Routines, Files, Pages, Open work, Daily check-in              | Work                                          |
| Suggestions                                                    | Memory                                        |
| Shared or its own, Keep awake, Browser routing, Computer files | Computer                                      |
| Voice page                                                     | a menu in Replies                             |
| Who can use it, Chats, Email address                           | People                                        |
| Allow cross-space bot communication                            | "Talk to bots in other Spaces", in Other bots |
| Manage other bots, How other bots see it                       | Other bots                                    |

## Why not smaller

Renaming groups or moving two rows keeps an empty first screen and keeps state apart from the
setting that changes it.

## Out of scope

Mobile bot settings, new settings, server changes.
