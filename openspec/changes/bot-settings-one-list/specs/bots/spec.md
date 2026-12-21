## ADDED Requirements

### Requirement: A bot's settings use one kind of row

The web Settings tab of a bot SHALL show its settings as rows on one left edge, each ending in a
chevron that opens a page, a value that opens a menu, or a switch, and SHALL NOT use tiles, a
segmented control or a paper card.

#### Scenario: Changing thinking

- **WHEN** a person opens Settings and picks Thinking
- **THEN** a menu lists the levels with the current one checked, in ink and gray only

#### Scenario: A two-way setting shows its value

- **WHEN** Computer is shared with other bots
- **THEN** its row reads "Computer" with "Shared with other bots", not an on or off look

### Requirement: Rows show their own value

A settings row SHALL show only a value about what its page changes.

#### Scenario: Other bots row

- **WHEN** a bot has no description
- **THEN** the "Other bots" row shows no value
