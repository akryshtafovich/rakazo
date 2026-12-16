# Clay: the design code of this fork

Where this file and `visual-system.md` disagree, this one wins. The pieces live in `packages/ui-web/src/clay/` (web, Electron) and `packages/core/src/avatars/clay.ts` (shared with mobile); every one of them is on the fixture page `apps/web/e2e/fixtures/clay.html` (`?theme=light` for the other theme).

This fork merges from upstream often. Change token values before components and components before screens, put new pieces in new files, and in an upstream file add one branch or one import instead of moving code.

## The rule

**Loud on arrival. Quiet at work.** A bot may take the stage when it hands you something, when it needs you, or when a place is still empty. At every other moment it is a small face next to its name.

Ask three questions about any part of any screen:

1. Did a bot just hand something over, ask for something, or is this place empty? If not, it is **desk**.
2. Is there already one stage piece in this pane? Then this one is desk. What needs you wins over what is new. Drive home is the one exception.
3. Will someone look at it for more than a minute, or more than ten times a day? Then it is desk, whatever the first answer was.

|           | Stage                                                                                                        | Desk                                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Where     | Drive home, a bot's cover and profile top, first chat, sign-in, first run, new bot, voice call, request slip | Transcript, settings, routines, mail, tasks, calendar, tables, dialogs |
| Type      | one headline, 40 to 96 px                                                                                    | 32 px at most                                                          |
| Character | 64 px and up, clay light, hands                                                                              | 17 to 42 px, gradient only, no hands                                   |
| Colour    | whole surface, if fresh or selected                                                                          | one selected row, unread marks                                         |
| Glow      | behind fresh work                                                                                            | never                                                                  |

## What signs mean

Each sign has one meaning everywhere. A new meaning needs a new sign.

| Sign               | Means                                                | Never                             |
| ------------------ | ---------------------------------------------------- | --------------------------------- |
| Bot colour, filled | this bot has something new for you, or you picked it | buttons, tags, charts, categories |
| Glow               | fresh: new today, or just woken                      | hover, focus, decoration          |
| Closed eyes        | its computer is asleep                               | idle, disabled, offline           |
| Paper in hand      | it needs you                                         | unread                            |
| Paper sheet        | a bot made this                                      | settings, forms, menus            |
| Hands on an edge   | it holds this for you                                | cards nobody holds                |
| Bold row           | unread                                               |                                   |
| Red                | it failed, or this deletes                           | priority, counts                  |
| Ink fill           | the one main action; switched on                     | two side by side                  |

State is always in words too. The character never carries it alone.

## Tokens

Values live in `packages/ui-tokens/src/index.ts` and `clay.ts`.

| Token                                | Dark                  | Light                 |
| ------------------------------------ | --------------------- | --------------------- |
| background, sidebar                  | `#1C1A18`             | `#EBE7E0`             |
| card, muted                          | `#232120`             | `#F3F0EA`             |
| dialog, popover                      | `#2B2826`             | `#FAF8F4`             |
| secondary, sidebar-accent (selected) | `#37332F`             | `#FFFFFF`             |
| foreground, primary                  | `#F6F1EA`             | `#1D1916`             |
| muted-foreground                     | `#B9B1A7`             | `#5C544B`             |
| faint-foreground                     | `#9A9288`             | `#6F675D`             |
| success / warning                    | `#63C79C` / `#E9AB52` | `#0A6B46` / `#7D4D00` |
| destructive                          | `#FF8F7D`             | `#B3261A`             |

Both themes now go the same way: the closer to you, the lighter.

New tokens: `paper` `#FAF6EF` and `paper-ink` `#211B16` (same in both themes), `on-bot` `#19120C`, and seven bot ramps of light, main and deep.

- **Type.** System font. Add one size, `text-stage`: clamp(40px, 6.3cqw, 96px), weight 560, tracking -0.046em.
- **Corners.** 11 control, 14 large control, 18 group and slip, 24 pocket and composer, 26 dialog.
- **Light.** One lamp, top left. Gradients start there, the one pixel lip is on top, shadows fall down.
- **Gaze.** Idle faces follow the pointer anywhere on the page, not only beside them.
- **Motion.** What a bot does: 340 ms, cubic-bezier(.2, 1.2, .3, 1). What you do: 120 to 160 ms, flat. Only working bots loop, only on screen. Reduced motion stops all of it.

## Pieces

- **Character.** idle, thinking, reading, writing, computer, working, waiting, error, asleep, listening, speaking, done. Clay light from 64 px. Under 24 px only eyes open or closed. People are letters in a circle, never characters. A bot with its own picture keeps it; paper in hand and words still apply.
- **Materials.** Mudlings (clay, the default), Fuzzballs (fur) and Gummies (jelly) share the eight shapes, the colors, every state and the hands; only the body, the eyes and the hands change (`packages/core/src/avatars/clay-materials.ts`, drawn by `clay-material-skin.tsx` on web and `clay-skin.tsx` on mobile). A new material must still read at 17 px and show closed eyes. Pass `avatarSet` wherever a character or its hands are drawn.
- **Pocket.** A bot's files. Drive home, cover, and the preview while making a bot. Never a profile: a profile is about the bot, not its files.
- **A bot's panel.** The name and state, two tabs (Now, Settings) and the bot leaning over the edge of what the tab shows, hands on it (`BotProfileHeader`). It is large while it rests, smaller while it works, small beside its settings, and 46 px in the bar of a setting's own page. The bot is company, never a control: only a tap on it opens its look.
- **Now.** Its computer, open work, routines, files. A resting computer closes its eyes and leaves one line and Wake.
- **A bot's settings.** One sheet whose instructions, model, tiles and rows fit a laptop without scrolling, in this order: the instructions on paper, model and thinking, the tiles, the rows, the actions. A tile (`BotSettingTiles`) is for a setting with two values: one tap changes it, the line under the tiles says what that means and takes it back with Undo. A tile that cannot change says why in the same line. Anything that needs a list, a text or people is a row with its value that opens its own page. A change that moves other people's chats is still confirmed first. Actions on the whole bot or its chat (`BotActions`: export, share, clear) close the sheet, so the panel needs no "more" menu.
- **Picking one of a few.** Up to five short values sit side by side and the picked one is filled with the bot's color (`BotChoice`); more than five is a menu.
- **Sheet.** The newest file in a chat. The next one, or an open request, folds it into a line.
- **Request slip.** The only way a bot asks: mail, money, a choice, a secret, a connection, its computer. Never blocks the chat. Answered, it folds into one line.
- **Empty place.** One character at 112 px, one sentence, one button.
- **Failure.** A note with what happened and what to do. No headline, no big character.

## What changes in the current `ui-design` rules

| Rule today                                       | Now                                                                        |
| ------------------------------------------------ | -------------------------------------------------------------------------- |
| Monochrome: colour is status or identity         | Stays, and gets stricter: identity colour fills only for fresh or selected |
| Neutral greys                                    | Warm graphite and bone                                                     |
| `unread` is blue, `working` is green             | Unread is the bot's colour. Working is the character and words             |
| `text-display` 32 for empty and first-run heroes | `text-stage` for stage screens. 32 stays the limit on the desk             |
| No elevation tokens                              | Two allowed: the lip, and the paper shadow                                 |
| Durations 100, 150, 200                          | Plus 340 for what bots do                                                  |
| Floating glass chip in the chat header           | Solid header on web, so the bot's state is always readable                 |
| Surface order flips between themes               | Same order in both                                                         |

**Unchanged:** calm, the declutter pass, tokens and not values, one default button per view, red only on hover for a resting delete, `FormActions` order, the choice between switch, checkbox and select, sentence case copy, Lucide at 1.75, one product on three surfaces, native controls and glass on mobile.

## Adding a screen

1. What do people do there most? That decides stage or desk. It is nearly always desk.
2. Title in the bar, at most one ink button.
3. Rows or a table from the shared kit, bots at 17 to 42 px.
4. New today and made by a bot? Mark it in that bot's colour. Nothing else gets colour.
5. Look at it in both themes at 1440, 1024 and 390, with a very long name.
6. Remove one thing.
