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

Repro: tests/dotnet-proof.test.mjs fails on the base (9760d18) and passes here
Real .NET 8 SDK, by hand: the product catalog from the second run (xUnit) proved all 12 criteria in 17 s; against a base with no test project it proved them too; a NUnit repo refused the one criterion that passed on the base; a traced file that did not depend on the change was refused while a file beside it did not compile on the base
Suite: 589 passed, 0 failed, 0 skipped, and the golden evals (sdlc gate dotnet-proof)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it changes code (scripts/dotnet.mjs, scripts/loop.mjs) that decides whether a .NET change is proved, and touches no high-risk path
Open findings: 0 (F1 to F5 fixed)
Look here first: scripts/dotnet.mjs:84 (a compile error on the base proves every criterion with a passing test in that file, not only those that use the new code: is that proof enough?), scripts/lib.mjs:930 (init-repo now sets the .NET proof command from its fixed table, as it already does for Node and Python: is that right here too?)
Lenses run: correctness, simplicity, tests
Revert: git revert of the merge commit; no data to back out. A .NET repo set up in between must also clear proofCommand in its config, because older code does not know {project}
Checked mechanically: the 11 tests in tests/dotnet-proof.test.mjs pass; real .NET 8 SDK runs on 9 NUnit variants, the NUnit example and the xUnit catalog (all 12 criteria proved, 16 s); the four repos that showed a false proof are now refused and the two wrongly refused now pass; mutations of scripts/dotnet.mjs, before the last fixes, found four untested guards, now tested; no new dependencies; a repo with a submodule still proves
Could not check: MSTest, .NET 9 and 10, Windows

## Not verified

MSTest, .NET 9 and 10, F#, Windows and a repo on Microsoft.Testing.Platform (which has no trx logger by default; the proof is refused there, never passed). CI runs the tests with a stand-in for dotnet, not the SDK.
The full unattended catalog run has not been repeated with this change.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp6FK9abAmf3aZcYZXW
