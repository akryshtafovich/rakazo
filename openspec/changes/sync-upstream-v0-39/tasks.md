# Tasks

- [x] 1 Resolve backend conflicts keeping the fork's approval and ability checks; verify with the approval, ability and update_bot tests including Postgres suites.
- [x] 2 Resolve web and mobile conflicts; verify by typecheck and the web chat and bots tests.
- [x] 3 Full `packages/adapters`, `packages/db`, `packages/core` and web test runs, throttled; compare failures with upstream/main.
- [ ] 4 Back up the database, deploy, and check Chief live.
- [ ] 5 Split the files and folders this merge froze in `max-file-lines.baseline.json` and `folder-size.baseline.json` (both sides were near the limit; together they passed it), then tighten both baselines.
- [ ] 6 Bring back bulk select and delete for files in Drive (upstream added it to the page Drive replaced).
