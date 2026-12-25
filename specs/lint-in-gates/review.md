# Review: lint-in-gates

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
| F1 | major | scripts/sdlc.mjs:1663 | 7 | In a repo with a package.json (or pyproject.toml, go.mod) and a root .sln, set[0][1] = STRICT_GATE overwrites the gate detectChecks chose for the other stack. Reproduced: package.json with "gate": "node all.mjs" and vitest got the dotnet gate with proofCommand "npx vitest run {files}", so the JavaScript tests silently left the gate. When the strict build fails, the message is printed although the gate is npm test. Only swap when the detected gate is "dotnet test". No test covers a mixed repo. | fixed: 520dbeb | pre-review |
| F2 | major | scripts/feedback.mjs:76 | 12 | The only privacy filter is a slash in the name, so private names are sent to another repo, against the PRD's Never. Reproduced with detail false: ACME0001 (a company's own .NET analyzer), no-acme-client (a local ESLint rule) and SKU1234 (a test's printed line "SKU1234 expected 3 got 4", which the Ruff branch at line 35 takes for a rule) were all reported. Send only names from known public prefixes. | fixed: 520dbeb | pre-review |
| F3 | major | scripts/checks.mjs:27 | 2 | Outside .NET, init-repo writes the repo's lint into the gate without trying it. Reproduced: a repo whose npm test passes and whose lint has old findings gets "npm run lint && npm test", red from the first run, where main gave a green "npm test". By reading, Ruff and go vet behave the same. R3 protects only .NET from this and nothing is printed. Try the added checks once, as the strict build is, or say it at setup. | fixed: 520dbeb | pre-review |
| F4 | minor | scripts/feedback.mjs:36 | 2 | The pattern also takes "warning" lines, but a warning never stops a gate. Reproduced: with the plain "dotnet test" gate (every R3 repo), a run red only from a failed assertion recorded CA5351, CA2016, CA2208, CA1806, CA1305 and CA1001 as rules that stopped the build. Match "error" only. | fixed: 520dbeb | pre-review |
| F5 | minor | scripts/feedback.mjs:36 | 9 | Rule ids with a lower-case letter are missed. Reproduced on a real strict build of an xUnit project: "error xUnit2004" stopped it and was not recorded. The xUnit analyzers come with the default test template, so R6 misses a common class. | fixed: 520dbeb | lens:tests |
| F6 | minor | scripts/checks.mjs:28 | 9 | Only .cs files count as code, so an F# (or VB) solution is treated as empty and gets the strict gate untried. Reproduced: an F# app with one incomplete match gets the strict gate, and that build fails with FS0025, against R3. | fixed: 520dbeb | pre-review |
| F7 | minor | scripts/sdlc.mjs:1664 | 2 | With two solutions in the root, setup says "the strict build could not run here. Once it is clean, a person makes the gate fail on new ones" and gives a command that can never pass: dotnet stops with MSB1011 until a solution is named. The reason is captured and dropped; print the build's first error line. "dotnet test" as the gate fails the same way, as on main. | fixed: 520dbeb | pre-review |
| F8 | minor | scripts/lib.mjs:631 | 14 | The harnessFiles change (every npm script in the gate, not only the first) has no test: with the old line put back in a copy, lint-in-gates and the six test files that touch PR size all pass. By reading, a script such as "eslint src/main.js" now also drops that product file from the PR size. | fixed: 520dbeb | lens:tests |
| F9 | minor | docs/getting-started.md:99 | 2 | PUBLIC_RULE holds no ESLint core or Ruff rule, so R6 reports almost nothing from JavaScript and Python repos to another repo. Reproduced with detail false: no-unused-vars, F401, B006 and SYSLIB0021, two hits each, were all dropped; CA2016 and xUnit2004 were kept. Nothing says so. Add the public names that can be told apart safely, or state the limit in the PRD and docs. | fixed: e438053 | pre-review |
| F10 | nit | scripts/checks.mjs:32 | 2 | For Ruff the reason shown at setup is "Found 1 error.", its summary line, not the rule and file, because the rule lines do not hold the word error. | open | pre-review |
