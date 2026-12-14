<!-- Task lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. -->

## Summary

Retire the council workflow and fix the docs that still told people to use the retired start, run, status and CTO pieces, so the docs match the 0.11.0 checks kit.

## Change

workflows/council.js, tests/workflows.test.mjs: the council workflow and its only test are removed (the CTO agent that chaired it went in PR #97)
skills/org-ai-sdlc/SKILL.md: no council line
docs/getting-started.md: work opens with `sdlc init-repo` then `sdlc worktree <lane> <slug>`; step 4 says the PR review is where you decide (ADR-0010); no /ai-sdlc:run, /ai-sdlc:council or /ai-sdlc:status
docs/org-ai-sdlc-process.md: no CTO role row or routing paragraph; the command list matches commands/; install steps use init-repo and worktree
.claude/rules/ai-sdlc.md: synced with the repo kit copy in templates/repo (it still said "Start any work with /ai-sdlc:start")
knowledge/plugin-structure.md, skills/org-ai-sdlc/templates/slices.md: no CTO or council workflow; version 0.11.0, ADRs to 0010

## Why

Arun chose to slim the plugin to a checks kit (2026-12-13). PR #97 removed start, run, status and the CTO agent, but the getting-started guide's first step was still `/ai-sdlc:start`, and the council workflow still asked a CTO to chair it. A new user following the guide would hit a command that does not exist.

## Behaviour change

None for the scripts and hooks: only a workflow nobody can run as written (its chair agent is gone), its test, and docs change. The 409 remaining tests pass unchanged.

## Test results

Suite: 409 passed, 0 failed, 0 skipped (sdlc gate retire-council-docs; baseline 409)
Golden evals: all baseline tasks pass (sdlc gate retire-council-docs)
Removed, skipped or quarantined: tests/workflows.test.mjs (2 tests), with the council workflow it tested

## Pre-review

Risk: medium, because a workflow file and a test file are code
Open findings: 0
Look here first: docs/getting-started.md step 1 (is `sdlc init-repo` then `sdlc worktree` the first-run path you want to document?)
Lenses run: dead references
Revert: git revert of the merge commit; no data to back out
Checked mechanically: grep for ai-sdlc:start, ai-sdlc:run, ai-sdlc:status, ai-sdlc:council and workflows/council outside specs, CHANGELOG, docs/releases, docs/decisions and ADRs finds nothing
Could not check: the docs read end to end by a new user

## Not verified

Historical records (docs/decisions, ADRs, the "How it was tested" section and the October header of the process doc) still name the CTO and the council on purpose: they record what happened then.
