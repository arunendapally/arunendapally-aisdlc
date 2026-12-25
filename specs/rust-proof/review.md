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
| F1 | blocker | scripts/rust.mjs:61 | 2 | A new helper or data file directly in tests/ was missing from the base run, so a test of old code counted as proved | fixed: HEAD | pre-review |
| F2 | blocker | scripts/rust.mjs:16 | 2 | Any cargo failure on the base counted as red, even one that never reached the test | fixed: HEAD | pre-review |
| F3 | major | scripts/rust.mjs:11 | 2 | Two crates with a test file of the same name vouched for each other | fixed: HEAD | pre-review |
| F4 | major | scripts/rust.mjs:45 | 2 | A new or changed test-helper crate let a test of old code pass | fixed: HEAD | pre-review |
| F5 | major | scripts/loop.mjs:120 | 2 | With a shared CARGO_TARGET_DIR the base's build replaced the branch's | fixed: HEAD | pre-review |
| F6 | major | scripts/rust.mjs:29 | 2 | An honest test that brings its own dev-dependency was refused | fixed: HEAD | pre-review |
| F7 | major | scripts/rust.mjs:32 | 2 | An honest test was refused beside a new crate found by a members pattern, or after a workspace dependency was swapped or bumped | fixed: HEAD | pre-review |
| F8 | minor | docs/getting-started.md:129 | 2 | A test of old code that reads a new file outside tests/ at run time passes | wontfix: the same in every language; the docs say to keep such files in tests/ | pre-review |
| F9 | minor | scripts/loop.mjs:87 | 2 | A test in one crate that names a new sibling crate is refused | wontfix: it is the price of refusing helper crates; the message says where to put the test | pre-review |
