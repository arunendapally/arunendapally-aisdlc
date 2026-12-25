<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB2MZ7yK9oG4uvruj8DooWNd)_

## Repro

Closes #158

Test: tests/dotnet-proof.test.mjs "a new .NET repo gets its gate and its proof with nobody asked"
Steps: the second .NET catalog run; `sdlc init-repo` in a repo with a .sln, build a light feature, request Verify

## Expected and actual

Expected: a new .NET repo proves its tests fail without the change, with nobody setting a command
Actual: Verify was refused ("no proof check is set"), only a person could set one, `sdlc ask` had nothing to ask and `sdlc status` showed 0 waiting on a person

## Root cause

scripts/lib.mjs detectChecks left the .NET proof empty because `dotnet test` takes a project and a filter, not files, and the proof in scripts/loop.mjs could only hand a runner files.

## Fix

scripts/dotnet.mjs (new): each traced test file is proved on its own. Its test project is cut down to that file and the project files it uses, and that cut runs in two throwaway checkouts, one with this branch's product code and one with the base's. A compile error on the base is red only when it is in those files.
scripts/lib.mjs: the fixed table proposes the .NET command. An agent still cannot set or change a proof command: init-repo writes it only into a config it creates, and an existing repo gets it by a person's click on `sdlc ask`.
scripts/loop.mjs: .NET proofs go to the new file; the shared end of runProof moved into one function, unchanged.
scripts/sdlc.mjs: status and ask say when Verify waits on a person for a proof check.

## Test results

Repro: SUITE_REPRO
Real .NET 8 SDK, by hand: the product catalog from the second run (xUnit) proved all 12 criteria in 17 s; against a base with no test project it proved them too; a NUnit repo refused the one criterion that passed on the base; a traced file that did not depend on the change was refused while a file beside it did not compile on the base
Suite: SUITE_LINE
Removed, skipped or quarantined: none

## Pre-review

<!-- Written by the pre-reviewer agent before any human looks. Keep each line prefix exactly as shown: the gate reads them. Example:
Risk: medium, because it changes code (src/stock/events.ts) and touches no high-risk path
Open findings: 0
Look here first: src/stock/events.ts:31 (one UPDATE over every saved row: is the item index enough at 3 M rows?)
Lenses run: correctness, data, tests
Revert: git revert of the merge commit; no data to back out
Checked mechanically: checklist 1 to 9, 13 to 16; the repro fails on the base; no secrets
Could not check: the UPDATE time at production volume

Risk: never below the floor the change sets; the gate refuses a lower label.
  low     only *.md, *.txt, picture, docs/ and specs/ files (a file on a high path stays high)
  medium  any other change, behind a flag or not, including copy inside code files
  high    auth, payments or migrations folders, infra/, terraform/, .github/, CODEOWNERS, .claude/agents/, .claude/hooks/, .mcp.json,
          a .sql or Prisma schema that drops, renames or alters, and any path in the repo's highRiskPaths or askPaths
Open findings: open blocker, major and minor rows in specs/<feature>/review.md. Must be 0; open nits may stay, named: "Open findings: 0 (nits left open: F5)".
Look here first: two or three file:line places that need human judgement, each with the question to decide. Never a place you already proved.
Lenses run: the lenses that ran, by name. An empty ledger is valid; this line says what was looked at.
Revert: the one step that undoes this (git revert of the merge, a flag off), and whether data must be backed out first. -->

## Not verified

MSTest, .NET 9 and 10, F#, Windows and a repo on Microsoft.Testing.Platform (which has no trx logger by default; the proof is refused there, never passed). CI runs the tests with a stand-in for dotnet, not the SDK.
The full unattended catalog run has not been repeated with this change.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp6FK9abAmf3aZcYZXW
