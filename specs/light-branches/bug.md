<!-- Bug lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. Gate: a CODEOWNER engineer, asked with "sdlc ask <feature>"; under autonomy it passes on its checks.
     One file from start to merge, and the PR body. Build passes on checks: the repro red before the fix,
     the gate green after, under the line limit (tasks.md Budget), and no change to dependency manifests,
     migrations, .github, infra or terraform (those make it a feature). Write Repro and Expected and actual
     before any fix.
     A required section with only a comment in it is empty, and the gate refuses it. Keep every "## " heading
     exactly as written; never start a line with "# " or "## " inside a section.
     Every line states a fact with its source: a test, a command run on this commit, a file:line or a link;
     end one you did not check with [unconfirmed]. -->

## Repro

Test: tests/light-branches.test.mjs (three tests)
Steps: on a feature branch, append a note that mentions a paused run to notes.md; get refused twice by one non-security guard, then run npm test; in the bug lane, edit a proved test and request Build with empty sections
Report: Arun, 2026-12-12, in the WSJF sweep session: the guards held that session twice on harmless commands ("make obvious and easy things tough"); decided: feature branches keep only the hard guards

## Expected and actual

Expected: the note is written; the session keeps working after non-security refusals; the proved test can change and the request passes with warnings
Actual: the note is refused (guard: guardrail-command, the word "paused"); the session is held after two refusals; the test is refused (guard: test-lock) and the request refuses on empty sections and a missing repro

## Root cause

The in-session guards assumed every refusal is a breach attempt worth holding a session for, and every lane needs the full lane's evidence before a PR. On a feature branch that only reaches main through a reviewed PR with CI, most of that repeats what the PR checks: scripts/hooks/pre-tool.mjs matches the bare words PAUSED and BUDGET_FROZEN, counts every rule towards the hold (ADR-0004 F1), locks proved tests in every lane, and scripts/sdlc.mjs request refuses empty bug.md sections and a missing repro.
Trap: a guard that judges the words a command mentions instead of what it writes

## Fix

scripts/hooks/pre-tool.mjs: a refusal counts towards the hold on a non-protected branch only for secret, secrets-file and production; the guardrail regex drops the bare words PAUSED and BUDGET_FROZEN (both live under .ai-sdlc, still matched).
scripts/loop.mjs lockedFiles: no lock in the bug and task lanes.
scripts/sdlc.mjs request: in the bug and task lanes, empty sections, a missing failing run and an unproved repro are warnings.
docs/adr/0009-light-feature-branches.md records the decision; .claude/rules and the template rules say where the hold still applies; two golden evals and four tests now pin the hold on a protected branch and the repro warning.
Left alone: every hard guard, the full and light lanes, the PR size limit, the review ledger.

## Test results

Repro: tests/light-branches.test.mjs red on the base, green here (sdlc proof light-branches, against a2e2f92)
Suite: 393 passing, 0 failed (baseline 393); evals 29 of 29 (sdlc gate light-branches)
Gate: green, PR size 55 of 200 code lines
Removed, skipped or quarantined: none; changed to the new rule: tests/failures.test.mjs (F1 x2), tests/unattended-runs.test.mjs (AC-3), tests/do-later-defects.test.mjs (#76 defect 5), tests/lanes.test.mjs (bug lane), evals/golden/02 and 20

## Pre-review

Risk: high, because it loosens the guards every agent session runs under
Open findings: 0
Look here first: scripts/hooks/pre-tool.mjs:66 (is secret, secrets-file and production the right set to still hold on a feature branch, or should force-push and human-action hold too?); scripts/sdlc.mjs:515 (bug and task sections now warn: is the PR body check in CI enough?)
Lenses run: correctness, security, tests, simplicity
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the repro fails on the base (sdlc proof); suite 393 green; evals 29 of 29; no secrets; changelog fragment present
Could not check: how often agents now repeat a refused step on a feature branch

## Not verified

Agent behaviour without the hold on a feature branch: no live run measured repeats of a refused step (ADR-0009 Risk).
This branch includes #81 (doctor-fixes): merge #81 first.
