# Bring upstream v0.31-v0.39 into this fork

## Why

The fork sits on v0.30 plus its own routines and chats work. Upstream shipped nine releases with
security fixes (secret redaction in tracing and errors, OIDC redirect checks, dependency updates,
local file checks) and features. Every day of waiting adds 100-200 upstream commits to resolve.

## What changes

- Merge `upstream/main` (v0.39.0) into `main`.
- Conflicts keep both sides' behavior. In the approval gate, ability rules, update_bot
  proposals and ask answers, the fork's checks stay: a bot cannot turn its own tools back on,
  instruction changes from chat wait for a person, an Allow applies only to the member who chose it.
- Upstream's 46 migrations apply after the fork's; none drops a column or table.

## Out of scope

- New behavior beyond what either side already has.
- Mobile UI for the fork's chats work.

## New copy

None from this change.
