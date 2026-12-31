# Review: <feature>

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
| F1 | major | scripts/hooks/user-prompt.mjs:33 | 6 | One repo with a broken store stopped a pause, or autonomy off, from reaching the others, and nothing named what was missed | fixed: HEAD | pre-review |
| F2 | blocker | scripts/hooks/pre-tool.mjs:184 | 14 | A repo made inside .ai-sdlc took over as judge of the files in it, so an agent could write its own AUTONOMY | fixed: HEAD | pre-review |
| F3 | major | scripts/hooks/pre-tool.mjs:178 | 2 | A linked folder on the way to a file turned the write checks off | fixed: HEAD | pre-review |
| F4 | major | scripts/lib.mjs:310 | 10 | Autonomy set in one submodule, or a worktree of one bare repo, held in its siblings | fixed: HEAD | pre-review |
| F5 | major | scripts/hooks/user-prompt.mjs:77 | 9 | Above several repos, a hotfix, an intent or autonomy on was recorded in the folder above, which no repo reads | fixed: HEAD | pre-review |
| F6 | minor | scripts/hooks/session-start.mjs:7 | 2 | Above two paused repos the banner did not say paused | fixed: HEAD | pre-review |
| F7 | minor | scripts/hooks/stop.mjs:20 | 2 | From above, the stop check for secrets read one folder that is no repo, and missed linked worktrees | fixed: HEAD | pre-review |
| F8 | minor | scripts/hooks/pre-tool.mjs:442 | 14 | mkdir, chmod or a second cd can still damage the store that counts refusals, as on the base | wontfix: older than this change and a contrived step; listed under Not verified | pre-review |
