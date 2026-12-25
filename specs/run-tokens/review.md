# Review: run-tokens

<!-- Verify. Owner: pre-reviewer agent. Gate: with pr.md; the gate reads every row and refuses an open blocker, major or minor.
     The findings ledger: one table row per finding, from the pre-reviewer, every lens and every human.
     Replace <feature> above. No findings is a valid ledger; the PR's "Lenses run:" line says what was looked at.

     Example:
| F1 | major | src/lists/save.ts:58 | 6 | Saving twice adds two rows: no unique key on (shopper, item). A replayed POST shows it. | fixed: 5d6e7f8 | pre-review |
| F2 | minor | src/stock/events.ts:12 | 25 | Hand-rolled retry loop where src/lib/retry.ts exists. | wontfix: src/lib/retry.ts retries 5xx only and this call must retry 409 | pre-review |
| F3 | nit | src/lists/save.ts:20 | 22 | Unrelated reformat of the import block. | fixed: e701aa7 | lens:tests |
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
| F1 | major | scripts/tokens.mjs:38 | 2 | A session is matched when "sdlc" and the slug appear anywhere on one command line, not only when the CLI ran for the work. On branch main, "cat /home/u/arunendapally-aisdlc/specs/demo/prd.md" and "sdlc gate other && npm run demo" both count for demo, so all that session's turns in the window are added. Breaks R3 and A1 (never a wrong number). Match the CLI call itself: sdlc or sdlc.mjs, its verb, then the slug as an argument. | fixed: e701aa7 | pre-review |
| F2 | minor | scripts/tokens.mjs:9 | 5 | One odd record hides every number: a null in a content array throws here and at line 27, outside the per-line try, and the outer catch returns null, so the user is told the sessions are not on this machine. An unrelated session's record does it too, and so does an unreadable file or dangling .jsonl link at line 17. The header says such a line is skipped. | fixed: e701aa7 | pre-review |
| F3 | minor | scripts/tokens.mjs:29 | 6 | Answers are unique per session only. The same message id under two session ids, as when a forked session copies its history, is counted twice (probe: 20 for 10), against R2. Answers with no id collapse into one instead (10 for 20). That Claude Code writes copies this way was not checked here. | fixed: e701aa7 | pre-review |
| F4 | minor | scripts/tokens.mjs:47 | 4 | Two works done in one turn each get the whole turn: with demo closed at minute 30 and the next work's answers at 35 and 45 on another branch, demo shows 40 for 20. R3 says other work after is not counted, while A2 (unconfirmed) says whole turns count. Stop at the next work's opening, or write the limit into R3 and the docs, which now admit only things asked "in between". | wontfix: whole turns are the unit the spec chose; the limit is now in the PRD Out of scope and in getting-started.md | pre-review |
| F5 | minor | scripts/sdlc.mjs:1580 | 26 | "sdlc metrics" with no feature reads and parses every session file again for each feature: 80 features and about 120 MB of synthetic records took 19.6 s, against 0.35 s for one feature. Before this change it read none. Read the sessions once per run, or show tokens only when a feature is named. | fixed: e701aa7 | lens:performance |
| F6 | minor | tests/run-tokens-review.test.mjs:43 | 14 | Guards with no failing test. Each of these was removed in a copy and all 5 tests still passed: isMeta and isSidechain in startsTurn, the character check before the slug (only demo-two is tested, not x-demo), the opened-to-closed window when matching a session, and the mtime skip. | fixed: e701aa7 | lens:tests |
| F7 | nit | scripts/sdlc.mjs:734 | 4 | Ship prints nothing when no session is found, but R4 (must) says the developer is told so. The choice is recorded only in a code comment; put it in the spec. | fixed: e701aa7 | pre-review |
