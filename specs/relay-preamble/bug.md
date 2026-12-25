<!-- Bug lane. Owner: the session; the pre-reviewer agent writes Pre-review. Gate: passes on its checks; a person decides at the PR review.
     One file from start to merge, and the PR body. Build passes on checks: the repro red before the fix,
     the gate green after, under the bug line limit (200), and no change to dependency manifests,
     migrations, .github, infra or terraform (those make it a feature). Write Repro and Expected and actual
     before any fix.
     A required section with only a comment in it is empty: the gate warns, and the PR body marks it "Not filled in". Keep every "## " heading
     exactly as written; never start a line with "# " or "## " inside a section.
     Every line states a fact with its source: a test, a command run on this commit, a file:line or a link;
     end one you did not check with [unconfirmed]. -->

## Repro

Test: tests/relay-preamble.test.mjs "a relay behind the thread preamble keeps only the cited request, attributed to its author"
Steps: in a project thread on 0.14.0, the coordinator relayed Arun's catalog request as a cited entry; "sdlc requests" in the product repo then printed "No requests kept yet".
Report: catalog rerun, project thread "Test autonomy with a .NET product catalog", 2026-12-25.

## Expected and actual

Expected: the cited request is kept, by Arun.
Actual: nothing is kept (sdlc requests: "No requests kept yet").

## Root cause

scripts/lib.mjs:881 accepted only system blocks before <coordinator-relay>, assuming a relay starts the prompt. A project thread puts a one-line preamble between them, and that preamble names <cited author="user"> in passing, so reading cited entries from the whole prompt would also catch a false one.
Trap: a parser fitted to a hand-written sample of a harness format, never a captured one (request-as-intent F5 named the same gap and was marked wontfix).

## Fix

scripts/lib.mjs: the relay may follow the thread's preamble line ("A message from this project's coordinator session ..."), and cited entries are read only after <coordinator-relay>. Any other text before a relay still keeps nothing. The wake path and plain prompts are unchanged.

## Test results

Repro: tests/relay-preamble.test.mjs test 1 red on the base (5c3b92c), green on this commit
Suite: 577 passed, 0 failed (baseline 577), sdlc gate relay-preamble
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it changes code (scripts/lib.mjs) and touches no high-risk path
Open findings: 0
Look here first: scripts/lib.mjs recordRequests (is accepting the preamble line by its opening words tight enough, given a person typing a prompt can already put anything there?)
Lenses run: correctness, security, tests
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the repro fails on the base; a second test keeps nothing when other text precedes the relay; no secrets
Could not check: the exact bytes the harness hands the prompt hook; the test uses the preamble as the session saw it

## Not verified

The exact prompt text the hook receives in a thread: inferred from what the session sees. A live relay after this merges and syncs will show it.
