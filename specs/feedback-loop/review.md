# Review: feedback-loop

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
| F1 | major | scripts/feedback.mjs:97 | 6 | The title fallback cross-files the loop's own structured findings. Every generated title in a family shares a template, so similar() is true across them: "Guard human-action stopped agent work" vs "Guard read-slices stopped agent work", "Build gate rejected work" vs "Design gate rejected work", the typed "approve" vs "settle" lines, and gate-wait titles of different stages and lanes. Run planFiling with a read-slices finding against only an open human-action issue: it comments on the human-action issue, so a new guard never gets its own issue. Structured keys (guard, reject, typed, escalation, gate-wait) should match by marker only; the title fallback belongs to notes. | fixed: HEAD | pre-review |
| F2 | major | scripts/feedback.mjs:163 | 6 | The feedback audit event is written even when writes failed, and sinceOf starts the next window from it, so every finding that failed to file is dropped for good. The merged test with failWrites shows it: all writes fail, the event is still recorded, and the next run says no friction. Audit only when nothing failed, or keep the failed keys for the next run. | fixed: HEAD | pre-review |
| F3 | major | scripts/feedback.mjs:67 | 12 | Privacy leak to another repo: an escalation's title and marker key carry the retry goal, which is free text the agent passes to sdlc retry (scripts/sdlc.mjs:1119), so a product repo's goal wording reaches the public plugin repo. The file header and the PR promise guard names, stages and counts only. Send the stage only unless detail is true. | fixed: HEAD | lens:security |
| F4 | minor | scripts/feedback.mjs:67 | 6 | Escalations are not limited to the since window (gate waits are, at line 73). ship and then merged of the same feature report the same escalation twice, adding a second "Seen again" comment and inflating the count. Filter them as gate waits are, or record which escalations were already filed. | fixed: HEAD | pre-review |
| F5 | minor | scripts/feedback.mjs:56 | 12 | Tool names go to another repo unfiltered. An MCP tool name carries the server name (for example mcp__internal-deploy__run), which can identify a private system. Send the guard and the count only, or keep built-in tool names and drop the others, when detail is false. | fixed: HEAD | lens:security |
| F6 | minor | scripts/feedback.mjs:122 | 6 | gh is spawned with no timeout. A network stall or a gh prompt keeps ship, merged or assess waiting forever, which breaks the promise that the loop never gets in the run's way. Pass a timeout to spawnSync and treat it as a failed read or write. | fixed: HEAD | pre-review |
| F7 | major | scripts/feedback.mjs:112 | 12 | On by default and aimed at a public repo of a third party: any repo that installs the plugin and sets no feedbackRepo sends guard names, counts and the agent's notes, written as is, to arunendapally/arunendapally-aisdlc with the developer's gh credentials, and the agent contract tells the agent not to ask first. Whether this outbound flow is opt-out or opt-in is a person's decision; it should be named in the PR and in the setup docs as a decision, not only as a config line. | fixed: HEAD | lens:security |
| F8 | major | tests/feedback-loop.test.mjs:141 | 9 | Tests cover guard findings and notes only. Nothing collects a reject, typed line, escalation or gate wait, nothing checks two different structured findings against one open issue (which would have caught F1), nothing checks a run after a failed write (F2), and nothing asserts the escalation path leaks no goal text (F3). The ship and assess wiring has no test either. | fixed: HEAD | lens:tests |
| F9 | nit | scripts/feedback.mjs:141 | 25 | A temp directory is made for every finding and never removed, leaving issue bodies (with detail when filing to the repo's own issues) in the system temp dir. One directory per run, removed in a finally, is enough. | fixed: HEAD | pre-review |
| F10 | nit | scripts/feedback.mjs:86 | 6 | Note keys are the first 48 characters slugged, and the Map at line 83 keeps the last, so two notes that start the same in one run collapse into one and the first is silently lost. | fixed: HEAD | pre-review |
