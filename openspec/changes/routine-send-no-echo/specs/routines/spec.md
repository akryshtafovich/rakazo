## ADDED Requirements

### Requirement: A chat send does not repeat the bot's last reply

A routine's "Send to chat" step SHALL NOT post when the newest message in the routine's chat is
from the routine's bot and reads the same as the text to send; the step SHALL still finish as sent.

#### Scenario: Bot step then send to the same chat

- **WHEN** the routine's bot replies in its chat and the next step sends that result to the chat
- **THEN** the chat shows the reply once and the send step is done

#### Scenario: Different text

- **WHEN** the send's text differs from the bot's last reply
- **THEN** the send posts a new message
