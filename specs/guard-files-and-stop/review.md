# Review: guard-files-and-stop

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
| F1 | major | scripts/hooks/pre-tool.mjs:262 | 2 | A line the guard could not split, starting with git commit, git tag or gh, hid a folder delete after the message. | fixed: HEAD | pre-review |
| F2 | major | scripts/hooks/pre-tool.mjs:297 | 2 | PowerShell: a backtick at the end of a line cut one command in two, so a force push on the next line passed. | fixed: HEAD | pre-review |
| F3 | major | scripts/hooks/pre-tool.mjs:294 | 2 | PowerShell: inline code at the end of a quoted message hid the commands after it. The first fix of F2 caused it. | fixed: HEAD | pre-review |
| F4 | minor | scripts/hooks/answers.mjs:30 | 2 | A typed "approve" was recorded as a rejection, only "Approve" counted. | fixed: HEAD | pre-review |
| F5 | minor | scripts/hooks/pre-tool.mjs:275 | 9 | xargs with a file name placed inside a repo folder was refused, and with a list fed from a file it passed. | fixed: HEAD | pre-review |
| F6 | minor | scripts/sdlc.mjs:101 | 2 | The merge of work Verify had closed was never recorded, so new code on that branch got no message. | fixed: HEAD | pre-review |
| F7 | minor | scripts/hooks/pre-tool.mjs:208 | 2 | Rare Bash spellings still pass: a delete in text handed to a shell, or after an escaped quote in a dollar-quoted string. | wontfix: older than this change or too rare to earn more code, listed in issue 143 | pre-review |
| F8 | minor | scripts/hooks/answers.mjs:19 | 2 | If the question tool ever returned plain text only, a second question quoting the first could win over the real answer. | wontfix: older than this change and never seen, the result is structured; listed in issue 143 | pre-review |
