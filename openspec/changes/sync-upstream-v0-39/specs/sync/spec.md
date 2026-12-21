## ADDED Requirements

### Requirement: Fork safety checks survive the upstream merge

After the merge, a bot SHALL NOT re-enable its own disabled tools without a person, chat-made
instruction changes SHALL wait for a person's Update, and a bot's Allow SHALL apply only to runs of
the member who chose it.

#### Scenario: Bot tries to turn its tools back on

- **WHEN** a bot calls update_bot to shrink its disabled tools
- **THEN** the call waits for a person in every approval mode
