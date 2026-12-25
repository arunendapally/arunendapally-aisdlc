# Review: guard-command-judging

<!-- Verify. Owner: pre-reviewer agent. Gate: with pr.md; the gate reads every row and refuses an open blocker, major or minor.
     The findings ledger: one table row per finding, from the pre-reviewer, every lens and every human.
     Replace <feature> above. No findings is a valid ledger; the PR's "Lenses run:" line says what was looked at.

     Example:
| F1 | major | src/lists/save.ts:58 | 6 | Saving twice adds two rows: no unique key on (shopper, item). A replayed POST shows it. | fixed: 5d6e7f8 | pre-review |
| F2 | minor | src/stock/events.ts:12 | 25 | Hand-rolled retry loop where src/lib/retry.ts exists. | wontfix: src/lib/retry.ts retries 5xx only and this call must retry 409 | pre-review |
| F3 | nit | src/lists/save.ts:20 | 22 | Unrelated reformat of the import block. | open | lens:tests |
| H1 | major | src/web/SavedList.tsx:44 | 11 | Sold out is checked in the UI only; the API still saves a sold-out item. Confirmed by Ana. | fixed: 9c8d7e6 | human |

     Each cell, and what the gate refuses:
     ID        F1, F2 ... for agents; H1, H2 ... for humans. Take the next number. Never reuse, renumber or delete a row.
     Severity  blocker: wrong or unsafe, cannot ship. major: a real defect or a missing test. minor: fix before merge. nit: taste, may stay open.
     Location  file:line from the repo root, no spaces, where the code is now. When the code moves, move the line.
     Checklist the item number only from standards/code-review-checklist.md: 6, not "B6" or "idempotent". The gate finds repeats by it.
     Finding   what is wrong, why it matters, how to see it. Never type a pipe character: it splits the row and the gate refuses it.
     Status    open | fixed: <sha of the commit that fixed it> | wontfix: <reason>. On a high-risk change the commit must change
               the Location file. A blocker is never wontfix.
     Source    pre-review | human | lens:<name>, no space after the colon: lens:security, lens:tests, lens:data, lens:performance.

     A finding seen before: set its old row back to open; a new row on the same file and checklist item as a closed one is refused.
     A bug with siblings: one row that names the class and lists every place.
     Humans: agree with an agent row by adding "Confirmed by <name>." to its Finding. Add your own as an H row with source
     human; sdlc retro reads H rows to learn what the pre-review misses. -->

| ID | Severity | Location | Checklist | Finding | Status | Source |
|---|---|---|---|---|---|---|
| F1 | major | scripts/segments.mjs:221 | 2 | A download piped into a shell on a line that cannot be parsed passed. | fixed: HEAD | pre-review |
| F2 | minor | scripts/hooks/pre-tool.mjs:402 | 2 | An agent could feed the hook that records a click by hand, from another folder or under another spelling. | fixed: HEAD | pre-review |
| F3 | minor | scripts/hooks/pre-tool.mjs:310 | 2 | A copy of an env template to a backup name counted as a secrets file. | fixed: HEAD | pre-review |
| F4 | minor | scripts/hooks/pre-tool.mjs:318 | 2 | A search for a refused command, anchored at the end of a line, was refused. | fixed: HEAD | pre-review |
| F5 | minor | scripts/segments.mjs:224 | 2 | Rare spellings of a refused command passed: npm exec with a double dash, env -S, a git alias, at. | fixed: HEAD | pre-review |
| F6 | minor | scripts/hooks/pre-tool.mjs:432 | 2 | Four rare spellings pass that the old text match caught: crontab fed by a here-string, and three git options that name a program or a config. | wontfix: too rare to earn more code, listed in issue 143 | pre-review |
