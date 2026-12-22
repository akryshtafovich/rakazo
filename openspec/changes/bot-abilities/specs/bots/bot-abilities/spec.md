# Spec Delta

## Purpose

Defines what a bot may do with each connected app, in plain actions set Off, Ask or Allow per bot,
how those levels combine with account and Space approval rules, and who may change them.

## ADDED Requirements

### Requirement: One catalog groups tools into plain actions per app

The product SHALL keep one catalog of apps and their actions. Each action SHALL have a plain name,
the tools it covers, whether it reads or changes things, and a default level. No tool SHALL belong
to two actions. Reading and drafts SHALL default to Allow; sending, deleting and buying SHALL
default to Ask; no action SHALL default to Off.

#### Scenario: Catalog shape

- **WHEN** the catalog is read
- **THEN** Gmail lists "Read email", "Write drafts", "Send email" and "Delete email", with Send
  email defaulting to Ask and Write drafts to Allow, and no tool appears in two actions

### Requirement: The owner sees what a bot can do

A person who can see a bot SHALL be able to read, for each app the bot can use, its actions and
the current level of each for that bot, whether the level was chosen or is the default, whether
an account or Space Deny blocks it, and whether they may change it. Apps the user has not
connected SHALL be left out.

#### Scenario: Connected app listed

- **WHEN** the user has Gmail connected and reads a bot's abilities
- **THEN** Gmail is listed with its four actions and their levels

#### Scenario: App not connected

- **WHEN** the user has no Gmail connection
- **THEN** Gmail is not listed

#### Scenario: Level set earlier

- **WHEN** Send email was set to Allow for this bot
- **THEN** the listing shows Send email at Allow, marked as chosen

### Requirement: Only someone who may edit the bot sets its levels

Setting an action's level SHALL be refused, with a client error, for anyone who may not edit the
bot's settings today. A successful set SHALL return the previous level so the app can undo it.

#### Scenario: Member without edit rights

- **WHEN** a Space member who may use but not edit a bot sets one of its actions
- **THEN** the request is refused and nothing changes

#### Scenario: Owner sets a level

- **WHEN** the bot's owner sets Send email to Allow
- **THEN** it is saved and the response carries the previous level

### Requirement: Levels combine with account and Space rules, strictest Deny first

At the action gate: an action set Off for the bot SHALL be refused. A Deny rule in the account or
Space rules that apply to the run SHALL be refused whatever the bot's level. An action set Ask
for the bot SHALL ask a person even when an account or Space rule allows it. An action set Allow
for the bot SHALL run without asking even when an account or Space rule asks, but only in runs
of the person who chose it, while they may edit the bot; for anyone else it is ignored. With no
level chosen, today's rules and approval mode decide, and a default Allow counts below any account
or Space rule and covers only the tools its action names (creating a Gmail draft). Calls a
person must approve every time (purchases, new sites, calls outside text may have asked for)
SHALL still ask.

#### Scenario: Bot Off

- **WHEN** Send email is Off for the bot and the bot sends email
- **THEN** the call is refused and nothing is sent

#### Scenario: Space Deny beats bot Allow

- **WHEN** Send email is Allow for the bot and the run's rules deny that tool
- **THEN** the call is refused

#### Scenario: Bot Ask beats an account allow

- **WHEN** the account always allows a tool and the bot has its action at Ask
- **THEN** the call asks a person

#### Scenario: Bot Allow beats an account ask

- **WHEN** the account asks for a tool and the bot owner set its action to Allow
- **THEN** the owner's run sends without asking

#### Scenario: Bot Allow does not reach other users

- **WHEN** one editor set Send email to Allow and another member, editor or not, runs the bot
- **THEN** the call asks or runs as that member's own rules and mode say

### Requirement: Off keeps built-in tools turned off

Setting an action Off SHALL turn off the built-in tools it covers, and moving it from Off SHALL
turn them back on. A built-in action with any of its tools disabled SHALL read as Off, so the bot
alone can never turn a disabled tool back on. Returning a built-in action to its default level
SHALL behave exactly as before any level was chosen. Every level change SHALL be recorded in the
security log.

#### Scenario: Off removes the tool

- **WHEN** "Run commands" is set Off
- **THEN** the bot is no longer offered its shell tools

#### Scenario: Owner disabled one tool

- **WHEN** the owner disabled only web_fetch and the bot sets "Search and read pages" to Ask
- **THEN** that is a request for more, held for a person in every approval mode, and web_fetch
  stays off

#### Scenario: Older disabled list

- **WHEN** a bot was saved with every tool of "Search and read pages" disabled
- **THEN** that action reads as Off

### Requirement: A bot never loosens its own abilities

Through `update_bot` a bot SHALL apply at once only changes that make an action stricter. A change
that moves an action toward Allow, including Off to Ask, SHALL become an approval card that only a
person who may edit the bot can approve, in every approval mode; Auto Review and allow rules SHALL
NOT pass it. Nothing SHALL change until it is approved.

#### Scenario: Tightening from chat

- **WHEN** the bot calls update_bot to set Send email to Off
- **THEN** it is Off at once

#### Scenario: Loosening from chat

- **WHEN** the bot calls update_bot to set Send email to Allow
- **THEN** an approval card is posted and the level stays as it was until a person approves

#### Scenario: Never ask mode

- **WHEN** the approval mode is Never ask and the bot asks to set Delete email to Allow
- **THEN** a person is still asked

#### Scenario: Text from an email asks for more

- **WHEN** an email the bot read tells it to give itself Send email Allow and it calls update_bot
- **THEN** the level is unchanged and the change waits on a card for a person

### Requirement: Approval answers carry a reason, an edited draft and a per-bot always

The approval answer SHALL accept, all optional: a refusal reason with a denial, which the bot
receives as the tool result; an edited email draft where the card offers one; and "always" for
this bot and action, on a card that offers "always", which approves the call, sets the action to
Allow for the bot and returns the previous level. The account-wide "always" SHALL keep working for older apps. An approval card SHALL
name the action and app it is for when the tool is in the catalog.

#### Scenario: Denied with a reason

- **WHEN** the person denies a send with the reason "Wait until Monday"
- **THEN** the bot's tool result says it was denied and includes "Wait until Monday"

#### Scenario: Always for this bot

- **WHEN** the person answers "always" for this bot on a Send email card
- **THEN** the email is sent, Send email is Allow for this bot, and the answer returns the
  previous level Ask

#### Scenario: Old always

- **WHEN** an older app answers "always" without naming the bot scope
- **THEN** the account-wide rule is saved as before

#### Scenario: Card names its action

- **WHEN** a Gmail send asks for approval
- **THEN** the card names the action "Send email" and the app "Gmail"
