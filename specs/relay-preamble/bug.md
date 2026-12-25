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

Test: tests/relay-preamble.test.mjs "a bare relay, as the session transcript records what a thread hands the prompt hook, keeps its cited request"
Steps: in a project thread on 0.14.0, the coordinator relayed Arun's catalog request as a cited entry; "sdlc requests" in the product repo then printed "No requests kept yet".
Report: catalog rerun, project thread "Test autonomy with a .NET product catalog", 2026-12-25.

## Expected and actual

Expected: the cited request is kept, by Arun.
Actual: nothing is kept (sdlc requests: "No requests kept yet").

## Root cause

scripts/lib.mjs:881 required a <coordinator-relay> wrapper, the shape the session is shown. The session transcript (~/.claude/projects/<repo>/<session>.jsonl, the relay's user row, origin projects-relay) records what a thread hands in as a bare <relay from="coordinator"> with no wrapper; the wrapper and a one-line preamble, which names <cited author="user"> in passing, are added only when it is shown.
Trap: a parser fitted to a hand-written sample of a harness format, never a captured one (request-as-intent F5 named the same gap and was marked wontfix).

## Fix

scripts/lib.mjs: a prompt that is a bare <relay> is read as a relay, the wrapped shape (with or without the preamble line) still is, and cited entries are read only from the relay itself, never from text before it or from its note. Any other text before a relay still keeps nothing. The wake path and plain prompts are unchanged.

## Test results

Repro: tests/relay-preamble.test.mjs tests 1 and 3 red on the base (5c3b92c), green on this commit
Suite: 578 passed, 0 failed (baseline 578), sdlc gate relay-preamble
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it changes code (scripts/lib.mjs) and touches no high-risk path
Open findings: 0
Look here first: scripts/lib.mjs recordRequests (is accepting the preamble line by its opening words tight enough, given a person typing a prompt can already put anything there?)
Lenses run: correctness, security, tests
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the repro fails on the base; a second test keeps nothing when other text precedes the relay; no secrets
Could not check: that the hook's prompt field equals the transcript row byte for byte; running the synced hook code on that row in a scratch repo was refused by the guard (it creates .ai-sdlc), so test 3 copies the row's shape instead

## Not verified

That the prompt hook receives the transcript row's content as its prompt: standard for Claude Code, not observed directly. A live relay after this merges and syncs will show it.
