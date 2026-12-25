# Review: lint-rules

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
| F1 | minor | eslint.config.mjs:36 | 16 | `eslint .` in the main checkout also lints every worktree that `sdlc worktree` puts under .claude/worktrees/, because ESLint does not read .git/info/exclude. One unfinished file on another branch fails `npm test` here. Seen in a clone: `var a = 1` in .claude/worktrees/x fails the lint. Adding '.claude/worktrees/**' to ignores makes it pass. | fixed: 30c934b | pre-review |
| F2 | minor | standards/traps.md:22 | 2 | The guard says the lint rule refuses a subtest that is not awaited, but it only sees a bare `t.test()` statement. `a.forEach(x => t.test(x, fn))`, the common loop form of this trap, passes lint, and so does any context not named `t`. Catch the forEach form and add it to the test, or narrow the words here to what the rule catches. | fixed: 30c934b | pre-review |
| F3 | minor | specs/lint-rules/task.md:22 | 2 | "Behaviour change: None" is not true. templates/repo/standards/agent-contract.md ships to users' repos and now tells their agents to read the lint config before writing code and to comment each rule they add. The changelog line does not say so either. Name it in both. | fixed: 30c934b | pre-review |
| F4 | nit | package.json:6 | 27 | `npm install` uses the lockfile only while package.json agrees with it. With globals changed to ^16 in package.json alone, lint passed and rewrote package-lock.json, so CI would pass a stale lock. `npm ci` would refuse, but it rebuilds node_modules on every run, so keeping `npm install` is a fair choice. | open | lens:security |
| F5 | nit | eslint.config.mjs:22 | 26 | The header says style is left out, but `prefer-const` is mostly style: 3 of the 13 findings on the old code were its, and none was a bug. Drop it or soften the header. | fixed: 30c934b | pre-review |
