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
| F1 | major | scripts/sdlc.mjs:164 | 2 | In a clone of one branch every gate command refused, because the base check ran before the fetch. | fixed: HEAD | pre-review |
| F2 | major | scripts/sdlc.mjs:176 | 2 | In a shallow clone the change read as empty, so a 900-line fix was raised as 0 of 200. | fixed: HEAD | pre-review |
| F3 | major | scripts/lib.mjs:578 | 9 | A test.todo in one jest package turned a green gate red, and jest snapshots were counted as the tests. | fixed: HEAD | pre-review |
| F4 | major | scripts/loop.mjs:82 | 3 | PYTHONPATH put src/ before the Python library: honest proofs refused, useless ones passed. Nobody had asked for it; removed. | fixed: HEAD | pre-review |
| F5 | minor | scripts/loop.mjs:127 | 2 | A runner in a folder new on the branch linked that whole folder into the base tree. | fixed: HEAD | pre-review |
| F6 | minor | scripts/sdlc.mjs:706 | 2 | A task that only adds a roadmap could not ship. | fixed: HEAD | pre-review |
| F7 | major | scripts/loop.mjs:67 | 2 | With pip install -e in .venv and the proof run through .venv/bin/pytest, honest proofs are refused, because the install points at the branch. On da365ed the same setup passed every proof, useless ones too. | wontfix: a refusal is safer than a false pass, the message now names the cause and the src/ way out, and a real fix needs its own change (follow-up issue) | pre-review |
| F8 | minor | scripts/lib.mjs:585 | 9 | Two kinds of runner in one gate command are not added up, only the last kind counts. | wontfix: older than this change and not made worse by it (follow-up issue) | pre-review |
| F9 | minor | scripts/sdlc.mjs:175 | 5 | When the feature branch is itself origin's default, gate prints PR size 0 and stays green. | wontfix: ship and pr both refuse there, so nothing is raised | pre-review |
| F10 | minor | scripts/sdlc.mjs:172 | 2 | Offline in a clone of one branch, the refusal blamed the default branch instead of the connection. | fixed: HEAD | pre-review |
