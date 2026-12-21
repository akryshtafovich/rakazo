# A routine's chat send does not repeat its bot's reply

## Why

A routine whose bot step runs in the routine's own chat already posts the bot's answer there. A
"Send to chat" step right after it posts the same text again, so every run shows the answer twice.

## What changes

- A chat send skips posting when the newest message in the routine's chat is from the same bot
  and reads the same (after the readable-lines conversion). The step still counts as sent.
- Anything else still posts: a different text, a different bot, or a person's message in between.

## Out of scope

- Duplicates already in chats.
- Sends to email or push.

## New copy

None.
