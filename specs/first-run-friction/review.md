# Review: first-run-friction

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
| F1 | major | scripts/loop.mjs:177 | 1 | Go compiles a whole package, so on the base a test that proves nothing goes red for another file's reason. Reproduced twice: (a) AC-1 in sum/a_test.go calls the new Sub, AC-2 in sum/b_test.go only checks the old Add: proof passes for both, though b_test.go alone is refused; (b) a test of old code using a helper in a new, untraced sum/helper_test.go passes the proof because the helper is not copied to the base. For Go, have one traced test file at a time in the base tree, and copy the branch's changed untraced _test.go files of that package with it. Reopened on 46c2e72: (a) and (b) are fixed, two siblings still pass, both reproduced: (c) the untraced file copied along (now line 208) is itself a new or changed test of the new code, so it breaks the package and the empty traced test goes red; (d) with --files (bug lane) helpers are not copied at all, so (b) still passes there. Copy only untraced files that declare no Test, Example or Fuzz function, and copy them for --files too. | fixed: HEAD | lens:tests |
| F2 | major | scripts/loop.mjs:165 | 9 | A traced Go file whose tests are all suite methods, func (s S) TestSub, gives -run "^(none)$". go test then exits 0 with "no tests to run" on the branch, the base fails to compile, and the proof passes with no test ever run. Reproduced. With one file only the exit status is checked on the branch; apply the not-collected check there too. | fixed: HEAD | lens:tests |
| F3 | major | scripts/loop.mjs:66 | 2 | "no required module provides package" is also what Go prints for a new package of the repo's own module when the module path has a dot. An honest test in tests/ importing the new github.com/me/x/foo is refused as "a missing package". Reproduced; it blocks Verify for ordinary Go work. Leave out packages under the module path in go.mod. | fixed: HEAD | pre-review |
| F4 | major | scripts/lib.mjs:921 | 2 | From a worktree, the main checkout's .venv with an editable install imports the main checkout's code. Reproduced with a .pth and a src/ layout: the worktree's code was broken and pytest passed, so the gate is green over code it never ran. Setting PYTHONPATH to the worktree's src made the same run fail as it should. When the venv comes from another checkout, put this tree's src and root first on PYTHONPATH. | fixed: HEAD | pre-review |
| F5 | minor | scripts/hooks/stop.mjs:62 | 1 | The setup exemption goes by file name. On the setup branch, rewriting .github/workflows/ai-sdlc-gate.yml and replacing check-gates.mjs with process.exit(0) gave no message. unmodifiedKit in lib.mjs already compares a kit file with what ships: use it, and keep the two generated files by name. | fixed: HEAD | pre-review |
| F6 | minor | scripts/lib.mjs:593 | 13 | Any "--- PASS:" line makes the count Go only. "go test -v" plus "Tests: 40 passed" gives 1, not 41, so lost Node tests go unseen, and a mixed repo with a recorded baseline can fall below it on update. Add the Go count to the other runners' count. | fixed: HEAD | pre-review |
| F7 | minor | docs/getting-started.md:116 | 17 | Says bannedText covers "what agents write". The template no longer sets bannedTextPaths, and its default is **/*.md, so only Markdown is checked. Say so, or name bannedTextPaths. | fixed: HEAD | pre-review |
| F8 | minor | README.md:3 | 17 | "Every PR that ai-sdlc raises ... shows that the new tests fail without the change" is not true of every PR: a repo can waive the proof (proofWaived), and proofSkipLevels leaves tests out. Say it lists what was not proved. | fixed: HEAD | pre-review |
