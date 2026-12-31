<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB4QzWsUogXGnca3nqhZ2xXt)_

## Repro

Closes #162

Test: tests/conflict-in-pr.test.mjs, red on the base
Steps: with no person gates, prove a test, change the spec's limit, run `sdlc conflict`
Report: issue #162

## Expected and actual

Expected: where the PR review is the person's gate (ADR-0010), a run reaches a PR and the reviewer decides. Actual: Verify waits for a typed line or the question tool, which a project thread does not have

## Root cause

scripts/sdlc.mjs `conflict` always waits for a person, though every other gate passes on its checks in such a repo.

## Fix

**This loosens a check. Arun chose it on 2026-12-31, on a decision card in the project thread.** With no person gates, an agent that says a proved test contradicts the spec may now change that test without asking first. What holds it: the reason is on record, the proof must fail on the base and pass here again, and Verify refuses until the PR text has a "Conflict AC-n:" line for the reviewer. In this repo the pipeline merges green PRs, so here that line is read after the merge unless the PR is held.
With `personGates` or `gateOwners` nothing changes.

## Test results

Repro: tests/conflict-in-pr.test.mjs red on the base, green here
Suite: 679 passed, 0 failed, 0 skipped, and the golden evals (sdlc gate conflict-in-pr)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it loosens a check
Open findings: 0
Look here first: scripts/sdlc.mjs `conflict` (who settles it, and when)
Lenses run: correctness and tests, by the author (12 script lines, no high-risk file)
Revert: git revert of the merge commit; no data to back out
Checked mechanically: lint clean, no new dependencies, the older test-lock tests pass unchanged
Could not check: see Not verified

## Not verified

A real run in a project thread.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8usCF9BaeC84HcQgK
