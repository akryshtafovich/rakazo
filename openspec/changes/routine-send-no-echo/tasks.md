# Tasks

- [x] 1 `postInRoutineChat` returns the existing message instead of posting the same bot text again; graph and chain runs skip the "posted" signal for it. Verify in `graph-runs.postgres.test.ts`: a bot step then a chat send leaves one message; a different text posts.
