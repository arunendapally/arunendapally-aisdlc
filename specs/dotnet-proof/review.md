# Review: dotnet-proof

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
| F1 | major | scripts/dotnet.mjs:70 | 2 | False proof. When no result names the criterion, any red test in the file proves it, even a test of another criterion, and the proof is still recorded as per test. A .trx testName does not hold a comment, an xUnit Trait or a NUnit Category, so this is easy to reach. Seen with the real SDK on NUnit: Two with Category("AC-1") is red on the base, Plain with Category("AC-2") is Assert.That(1, Is.EqualTo(1)), and the proof answers ok, AC-1 and AC-2, perTest true. The JUnit path (judgeProof) refuses this with "no test naming it was collected". Fix: do the same here for an AC criterion, saying to put AC-n in the DisplayName or AC_n in the method name; keep the whole file fallback only for "the repro", which has no AC number. | fixed: 3e28024 | pre-review |
| F2 | major | scripts/dotnet.mjs:124 | 1 | False proof. The run on this branch only needs one passing test in the file, so a criterion whose own test is skipped is proved when the file does not compile on the base. Seen with the real SDK: AC_1_two uses a new class and passes, AC_2_plain is [Test, Ignore("later")] with a body that would fail, and the proof answers ok for both. Fix: keep the branch run's cases and require, for each criterion, a passing test that names it before the base run is judged. | fixed: 3e28024 | pre-review |
| F3 | major | scripts/dotnet.mjs:27 | 2 | False proof. The cut keeps test files the traced file does not use, and a compile error in one of those on the base then counts as red for the traced file. Two ways, both seen with the real SDK, where PlainTests (AC-2, does not touch the change) sits beside NTests (AC-1, uses a new class): (1) both files hold their own nested "private record Row(int N)"; (2) NTests has "foreach (var record in ...)", which reads as a type named "in", a word nearly every file holds. Each answers ok for AC-2. Renaming that one word in NTests makes the proof refuse AC-2, as it should. Fix: do not count private or nested types, or C# keywords, as names another file can use. | fixed: 3e28024 | pre-review |
| F4 | minor | scripts/dotnet.mjs:117 | 2 | Refuses ordinary repos, in how referenced projects are treated. (1) A test helper project that uses the new product code: tests/App.TestSupport/Make.cs fails to compile on the base, it is not in kept, and every criterion is refused as "not on the code under test". Fix: count the helper projects' files as kept. (2) /test/i matches any part of the path, so a product at src/Contest (or Latest, Attestation) is taken for a helper, this branch's product code is copied into the base checkout, and every criterion is refused as not depending on the change. Fix: match test or tests as a whole word of the path, TestSupport style names included. Both seen with the real SDK. | fixed: 3e28024 | pre-review |
| F5 | minor | tests/dotnet-proof.test.mjs:92 | 14 | Four guards have no test. In a copy, each of these edits to scripts/dotnet.mjs left all 8 tests passing: drop "green.status !== 0" (a file with one passing and one failing test on this branch is then accepted), drop the helper projects from the copy, drop the shared build files from the copy, drop the removal of files this branch deleted. The first matters most, because it can let a false proof through. | fixed: 3e28024 | lens:tests |
