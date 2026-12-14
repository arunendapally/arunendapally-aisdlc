<!-- Bug lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. -->

## Repro

tests/cli-edges.test.mjs: `sdlc gate`, `request`, `pr` and `tests` with no feature; `sdlc tests` on a task; `sdlc outcome` on a task.
Found in the release-readiness sweep Arun asked for (2026-12-14), by running every command with missing and wrong arguments.

## Expected and actual

Expected: each says what to do. Actual: `sdlc gate` with no feature said `No feature "undefined"`; `sdlc tests` on a task failed with "1 criteria are not tested at their level", though tasks have no criteria; `sdlc outcome` said a follow-up opens when a feature "is released", which the plugin no longer does (ADR-0008).

## Root cause

scripts/sdlc.mjs `need()` put the missing argument into its message; `tests()` treated "no acceptance.feature" as a missing criterion for every lane, and counted its problems as criteria; the outcome message kept the wording from before the plugin stopped at a raised PR.

## Fix

scripts/sdlc.mjs: `need()` prints `Usage: sdlc <command> <feature>` when no feature is given; `tests()` on a lane without Define (bug, task, hotfix) says the lane has no criteria and exits 0; its failure counts problems, not criteria; the outcome message says a follow-up opens when a full or light feature completes Verify.

## Test results

Suite: 414 passed, 0 failed, 0 skipped (sdlc gate cli-edges; baseline 414)
Proof: the repro failed on ceb5bca and passes here (sdlc proof cli-edges --files tests/cli-edges.test.mjs)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because scripts/sdlc.mjs is code
Open findings: 0
Look here first: scripts/sdlc.mjs tests() (should a bug or task that does have an acceptance.feature still get its matrix? Today it is skipped by lane)
Lenses run: correctness, messages
Revert: git revert of the merge commit; no data to back out
Checked mechanically: every command run with no arguments and with an unknown feature in a throwaway repo
Could not check: none

## Not verified

None, because the only change is in messages and one early return, each covered by the repro test.
