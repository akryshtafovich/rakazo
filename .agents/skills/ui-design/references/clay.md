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
| Paper sheet        | a bot made this                                      | a surface for settings or forms   |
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
- **A bot's panel.** The name and state, the bot at 152 px with its hands on the edge below it (`BotProfileHeader`), and one list of what it has. No tabs. Once the name scrolls away, More and Close move onto a solid bar that says it, so nothing floats over the list. More (`BotActions`) holds what is done to the whole bot or its chat: export, share, clear. The bot is company, never a control: only a tap on it opens its look.
- **Things.** The list is `ThingRow` (`packages/ui-web`): a small picture, a name, one line that says how the thing is now, and a chevron. A row opens in place, several can be open, and everything about the thing is inside, both what it is and how it is set: the computer's state and who shares it, never apart. A bot's are Computer, Work, Instructions, Model, Replies, What it can do, Memory, People, Other bots (`bots/things/`).
  - Every row that opens has the chevron, at the same edge. One direct action (Wake, Open) may stand before it, beside the row's button and never inside it.
  - The line holds facts that are true now, the most telling first, joined by `factLine`. It never explains the row. A row in which a person can neither see nor change anything is left out.
  - A row opens by itself only for a link that points at it, or when something in it failed and can be put right there. Costly reads wait for the first opening; closing keeps drafts.
  - The open part is one card. Groups inside it get a `label` heading, not cards of their own.
- **Pictures of things.** 48 by 40, flat, drawn from the `--thing` and `--paper` values in `clay.css` and the bot's own ramp, so they follow the theme. A picture shows the state (eyes closed while the computer sleeps, a dial at the thinking level, a ring for each action it asks about) and is hidden from assistive tech: the line says the same. No pictures inside an open row, and none for a thing whose state does not change them.
- **Picking one of a few.** Two or three named values sit side by side, the picked one on `secondary` (`BotChoice`). More, or a list that grows, is a menu. On or off is a switch. A choice that cannot change says why under it. One that moves other people's chats is confirmed first.
- **Sheet.** The newest file in a chat. The next one, or an open request, folds it into a line.
- **Request slip.** The only way a bot asks: mail, money, a choice, a secret, a connection, its computer. Never blocks the chat. Answered, it folds into one line.
- **Empty place.** One character at 112 px, one sentence, one button.
- **Failure.** A note with what happened and what to do. No headline, no big character.

## What changes in the current `ui-design` rules

| Rule today                                       | Now                                                                              |
| ------------------------------------------------ | -------------------------------------------------------------------------------- |
| Monochrome: colour is status or identity         | Stays, and gets stricter: identity colour fills only for fresh or selected       |
| Neutral greys                                    | Warm graphite and bone                                                           |
| `unread` is blue, `working` is green             | Unread is the bot's colour. Working is the character and words                   |
| `text-display` 32 for empty and first-run heroes | `text-stage` for stage screens. 32 stays the limit on the desk                   |
| No elevation tokens                              | Two allowed: the lip, and the paper shadow                                       |
| Durations 100, 150, 200                          | Plus 340 for what bots do                                                        |
| Floating glass chip in the chat header           | Solid header on web, so the bot's state is always readable                       |
| Surface order flips between themes               | Same order in both                                                               |
| Detail sits behind a chevron on its own screen   | A bot's things open in place (`ThingRow`), so state and setting stay together    |
| Every element earns its place, no decoration     | One small picture per thing is allowed, because it shows the thing's state       |
| Floating buttons over a scroll, no bar behind    | In a bot's panel, only while the bot is in sight; then a solid bar with its name |

**Unchanged:** calm, the declutter pass, tokens and not values, one default button per view, red only on hover for a resting delete, `FormActions` order, the choice between switch, checkbox and select, sentence case copy, Lucide at 1.75, one product on three surfaces, native controls and glass on mobile.

## Adding a screen

1. What do people do there most? That decides stage or desk. It is nearly always desk.
2. Title in the bar, at most one ink button.
3. Rows or a table from the shared kit, bots at 17 to 42 px.
4. New today and made by a bot? Mark it in that bot's colour. Nothing else gets colour.
5. Look at it in both themes at 1440, 1024 and 390, with a very long name.
6. Remove one thing.
