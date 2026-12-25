# Review: release-pipeline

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
| F1 | major | .github/scripts/pipeline.mjs:16 | 5 | A skipped check hides a failed one. Any submitted or dismissed review reruns ai-sdlc on the same commit with secrets and dependencies skipped (their `if` in ai-sdlc-gate.yml), and the newest run wins, so a PR whose secret scan or dependency review failed merges after one review comment. decide() returned merge: true for secrets failure (id 3) then secrets skipped (id 50). GitHub shows the same shape on d548ec7: skipped runs with newer ids than the real ones. Ignore skipped runs when picking the newest, so the real result stands and an EXPECTED check that only ever skipped is not green; add that test. | fixed: 3f87c28 | lens:security |
| F2 | major | .github/scripts/pipeline.mjs:10 | 27 | The held paths miss files that decide the checks. evals/agents.mjs is imported by pipeline.mjs, so a PR that edits it merges with no person and its code then runs from main with the contents: write token. The siblings package.json (the test and eval commands CI runs), evals/run.mjs, evals/baseline.json and evals/agents-baseline.json can switch off or lower the required check or the release bar the same way. decide() returned merge: true for the four of these tried (all but evals/baseline.json). ADR-0012 says changes to how agents and the pipeline are checked stay with a person. Add them to HELD and to the test. | fixed: 3f87c28 | lens:security |
| F3 | major | tests/release-pipeline.test.mjs:54 | 16 | After the next release this required test goes red on unrelated PRs. It compares the released version's recorded eval run with the current agents-baseline.json, so a PR that adds an agent eval task and saves it as passing fails with "did not run: <new task>", though publish() would return early because the version is released. The only ways out are to bump the version or edit the recorded evidence. Shown with releaseProblem: evals [a], baseline [a, new]. Judge a version only while it is unreleased, or compare it with the baseline of its own release. | fixed: 3f87c28 | lens:tests |
| F4 | minor | .github/scripts/pipeline.mjs:20 | 2 | The behind-main check comes before the held check, so a green PR that changes .github/ and is behind main is told "it merges by itself once the checks pass again", which is false. It also takes the one catch-up slot, and takes it again after every merge until a person merges it, so ordinary PRs behind it are not told. Test held first; the order has no test. | fixed: 3f87c28 | pre-review |
| F5 | minor | .github/scripts/pipeline.mjs:69 | 9 | One idle PR stops the line. Only the oldest green PR behind main is told, once per commit, and nothing moves past it if its owner never pushes; every merge puts the later PRs behind, so they wait with no message until someone drafts or closes the first. Whether a comment wakes a thread is unconfirmed, so this is likely. Smallest fix: move on to the next PR when the first was already told on an earlier pass. | fixed: 3f87c28 | pre-review |
