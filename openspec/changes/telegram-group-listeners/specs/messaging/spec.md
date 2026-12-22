## ADDED Requirements

### Requirement: An owner picks who their bot listens to in a group

A bot in a personal group chat SHALL act on messages from its owner, from people who joined with a
bot of their own, and from people its owner turned on. It MUST ignore everyone else.

#### Scenario: A person is turned on

- **WHEN** the owner turned a person on and that person writes in the group
- **THEN** the owner's bot starts once, is told who wrote, and replies in the group

#### Scenario: A person is off

- **WHEN** a person who was not turned on writes in the group
- **THEN** no bot starts, and the person appears in the owner's list, turned off

#### Scenario: The owner leaves

- **WHEN** the owner's bot is no longer approved in the group
- **THEN** a person they turned on starts nothing

### Requirement: Only the owner changes the choice

The choice SHALL be changed only by the account whose bot it is, in the app.

#### Scenario: Another account tries

- **WHEN** another account sends the owner's membership id
- **THEN** the request is refused as not found and nothing changes
