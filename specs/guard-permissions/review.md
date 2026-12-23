# Review: guard-permissions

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
| F1 | major | scripts/hooks/pre-tool.mjs:374 | 2 | With the text check gone, an inline program could write Claude's own settings file (python3 -c open of the settings, written to an empty object) and loosen its permissions before any review, breaking the PRD's first Never. The Edit permission rule does not cover Bash. A program that names that file is refused again, tested in tests/guard-permissions-settings.test.mjs. | fixed: fc8f398 | pre-review |
| F2 | minor | scripts/hooks/pre-tool.mjs:375 | 27 | The change lowers guard floors on purpose: process-order, text-check, test-lock, skipped-test and the CI and high-risk asks no longer refuse in the session. | wontfix: decided by Arun 2026-12-21 (ADR-0011); the proof hashes, the test floor, the review leftovers scan and the permission ask rules catch each one later, and every moved test and golden step names guard-permissions | pre-review |
| F3 | minor | scripts/permissions.mjs:20 | 2 | The deny rules for protected-branch pushes list exact forms only, so refspecs such as HEAD:refs/heads/main or a remote other than origin pass the permission layer. | wontfix: exact forms keep branches whose names start with main open; the hook's push-protected check still parses every refspec and remote | lens:security |
| F4 | minor | scripts/hooks/pre-tool.mjs:375 | 2 | An inline program can still write a feature state or the ai-sdlc config (only Claude's settings are named in programs). | wontfix: both show in the PR diff and the gates read state through the CLI; a text check on those names was the friction this change removes (ADR-0011 Consequences) | lens:security |
| F5 | nit | tests/test-lock.test.mjs:6 | 25 | fs and path imports are unused since the bypass and shell-write tests left. | wontfix: the proof locked the file in this session; harmless, remove in a later change | pre-review |
| F6 | nit | evals/golden/12-code-waits-for-build.json:2 | 22 | The golden task keeps its name though its promise is now the opposite, so the baseline keeps matching it. | wontfix: renaming breaks the baseline match; the promise line says what it checks now | pre-review |
