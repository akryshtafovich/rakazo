# A bot in a group chat listens to people its owner picks

## Why

Two people who share one group want one bot there, for example to keep a family calendar. Today a
bot hears only people who linked a bot of their own, and then each of those bots answers. So one
bot for two people is not possible, and the second person needs an account, a model and sign-ins
they have no other use for.

## What changes

- In **Settings → Messaging → Conversations**, an approved group lists the people who have written
  there. The bot's owner turns on who else the bot listens to.
- A message from a person turned on starts the owner's bot, and the reply goes to the group. It
  runs with the owner's accounts and with the limits every group message already has.
- The bot is told who wrote, by the name the chat app reports.
- Everyone is off until turned on. Only the owner can change it, and only in the app: nothing said
  in the group can.

## Decisions

- A person is recognised by the chat app's account id, never by name. The list shows the @handle
  beside the name, since anyone can take someone's name.
- The choice belongs to the owner's membership of that group, so two owners in one group choose
  apart. Linking the owner's chat account to another bot or account clears it.
- Someone who linked a bot of their own and joined the group is already heard, so they have no switch.
- A person appears after their first message: Telegram gives bots no member list.

## Out of scope

- Mobile settings. Groups keep working there and the choice made on the web applies.
- Sending a routine's result to a group.
- Voice notes and photos in groups, which bots do not read there today.

## New copy

- "Others {bot} listens to": the label over the switches. "Others" says why the owner is not listed.
- "No messages from anyone else yet": the list before the bot has seen anyone else write; without it
  a newcomer cannot tell why the person they look for is missing.
