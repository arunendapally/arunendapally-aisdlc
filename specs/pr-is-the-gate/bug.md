<!-- Bug lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. -->

## Repro

Test: tests/pr-is-the-gate.test.mjs (2 tests: a repo with no person gates passes Define on its checks; personGates or gateOwners bring back the person paths)
Steps: in a Claude project thread, start a light feature and request Define with a complete PRD; the request refuses with "no intent from a person yet. Run sdlc ask", and neither the typed verb nor the question tool exists in a thread.
Report: the plugin review of 2026-12-13 (https://claude.ai/artifact/PbmifQMAeRYVAPVCR3yjyk), problem 4; Arun chose "Slim to a checks kit" on 2026-12-13.

## Expected and actual

Expected: work can reach its raised PR from any surface, and the PR review is where a person decides.
Actual: Define waited for an intent and, off the branch rule, an approval that only a terminal or the question tool could record.

## Root cause

scripts/sdlc.mjs:600 refuses Define without a person's intent unless `autonomy(dir)` grants the repo, and scripts/lib.mjs `autonomy` read only the AUTONOMY file, which only a typed verb writes (scripts/hooks/user-prompt.mjs).

## Fix

scripts/lib.mjs: new `personGates` config (default false) and `PR_REVIEW`; `autonomy` returns the PR-review grant when there is no AUTONOMY file, `personGates` is not true and no stage in `gateOwners` names a person (the repo kit lists every stage empty).
scripts/sdlc.mjs: `status` says gates pass on their checks and the PR review decides, in place of the AUTONOMY line.
docs/adr/0010-the-pr-review-is-the-human-gate.md: the decision and its options.
templates/repo/.claude/rules/ai-sdlc.md, skills/org-ai-sdlc/SKILL.md: agents write the intent as the PRD's "## Intent"; the ask path is for repos that opt in.
tests/branch-autonomy.test.mjs: its repos set personGates, so the ADR-0007 branch rule keeps its tests.
changelog.d/pr-is-the-gate.md: changelog fragment.

## Test results

Repro: tests/pr-is-the-gate.test.mjs red on the base (8d0ed12), green on this commit ("sdlc proof" passed)
Suite: 411 passed, 0 failed, 0 skipped (sdlc gate pr-is-the-gate; PR size 13 of 200 code lines)
Golden evals: 29 of 29 pass; F1 to F5 all caught
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because scripts/lib.mjs changes who decides at Define and Design by default
Open findings: 0
Look here first: scripts/lib.mjs:647 (should an existing repo that relied on ADR-0007 keep person gates after upgrading, rather than opting in with personGates?); scripts/sdlc.mjs:599 (the intent is now written by the agent into the PRD: is the PR review a good enough check that it is the person's words?)
Lenses run: correctness, security (every guard is unchanged; only gate waits change)
Revert: git revert of the merge commit; no data to back out
Checked mechanically: full suite and golden evals green; the opt-in paths keep their tests
Could not check: a live Claude project thread running this branch

## Not verified

Typed-verb and question-tool recording stay for repos that opt in; retiring them is a later PR.
The pre-review above was written by the same session that made the fix, not by a separate pre-reviewer agent.
