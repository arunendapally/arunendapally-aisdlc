<!-- Task lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. -->

## Summary

Remove the CI files retired by PR #97 (the agent-evals and review-sla workflows and the review-sla script, here and in the repo kit), with the test and doc lines that named them.

## Change

Arun's commit c27ec15 (from PR #98): deletes the agent-evals workflow, the review-sla workflow and its script, and their copies under templates/repo
tests/lanes.test.mjs: the review deadline check test goes with the script it imported (it failed PR #98's tests-and-golden-evals)
docs/org-ai-sdlc-process.md, docs/getting-started.md: no review-sla workflow or BACKUP_REVIEWERS step

## Why

PR #97 retired status and review deadlines, and moved agent evals to on-demand runs on the Claude Code quota (Arun, 2026-12-14). PR #98 deleted the files but failed CI: a test still imported the deleted script, and its body had no task sections.

## Behaviour change

None for the plugin's commands and hooks: only CI files, one test of a deleted script, and docs change. Repos that copy the kit no longer get an hourly review-deadline comment.

## Test results

Suite: 411 passed, 0 failed, 0 skipped (sdlc gate remove-retired-ci; 412 on main, less the removed test)
Removed, skipped or quarantined: tests/lanes.test.mjs "the review deadline check escalates once, by lane", with the script it tested

## Pre-review

Risk: high, because it deletes files under .github/
Open findings: 0
Look here first: templates/repo/.github (is any other kit file, such as a README, still pointing at review-sla?)
Lenses run: dead references
Revert: git revert of the merge commit; no data to back out
Checked mechanically: grep for review-sla, check-review-sla and the agent-evals workflow outside specs, CHANGELOG and release notes finds nothing
Could not check: none

## Not verified

None, because only deletions, one test of a deleted script and docs changed, and the suite runs on this commit.
