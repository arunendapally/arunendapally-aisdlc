<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBKS1QWQQKS1syd82kqcGkfF)_

<!-- Stage 5 Verify. This file is the PR body. -->

## Summary

The guard now refuses only what a PR cannot undo, and `sdlc init-repo` writes the hard limits as Claude Code permission rules. Staging or committing any file (the prompt hook included), a message or script that names a state or settings file, `--no-verify`, a local commit on main, code or plans before their stage, a bug touching a dependency and an edit to a proved test are no longer refused; the gates, the proof and the PR review judge them. Still refused: secrets, force pushes and pushes to protected branches, deletes outside the repo, secrets files, `curl | sh`, production writes, deploys, publishes and merges, a command that runs a person's verb, a write whose target is a guardrail file, and a program that names Claude's own settings.
Spec: specs/guard-permissions/prd.md (R1 to R7), ADR-0011. Decided by Arun on 2026-12-21, after PR 125's fix sat unpushed because `git add` of the prompt hook was refused. Not in this PR: the MCP tool guard, which is unchanged.

## Test results

Suite: 487 passed, 0 failed, 0 skipped (npm test on fc8f398; baseline 486 on 8ba5c1e)
Golden evals: 29/29 pass (npm run eval). Ten golden tasks had steps for removed guards: each now expects allow with a "guard-permissions:" why, and three promises were reworded (bug-stays-small, code-waits-for-build, tests-prove-themselves, intent-comes-from-a-person).
New: tests/guard-permissions.test.mjs (AC-1 to AC-7), tests/guard-permissions-settings.test.mjs (F1).
Changed: about 70 assertions in 21 test files that expected a removed refusal now expect allow, each message naming guard-permissions; tests that stood in for running a verb with `echo sdlc ...` now run it; test-lock tests check the lock and the proof instead of a refused Write; the fail-closed test crashes the guard with a bad config value, since it no longer reads feature state.
Removed, skipped or quarantined: two test-lock tests that only checked the hook's refusal (bypass audit, shell writes); the proof still refuses a changed locked test (AC-2 of test-lock).

## Pre-review

Risk: medium, because this removes guards from every session that runs the plugin
Open findings: 0 (F1 fixed in fc8f398; F2 to F4 wontfix with reasons; nits F5, F6 wontfix)
Look here first: scripts/hooks/pre-tool.mjs:360-376 (is the target-only guardrail check, plus the settings-name check for programs, enough?); scripts/lib.mjs deployPatterns (verbs anchored where a command starts); scripts/permissions.mjs (are these the right deny and ask rules for adopters?)
Lenses run: correctness against the spec, security (what a PR cannot undo), tests (mutation: removing the settings check fails tests/guard-permissions-settings.test.mjs)
Revert: git revert of the merge commit; repos that ran init-repo keep their extra permission rules, which only add limits
Checked mechanically: npm test, npm run eval, sdlc gate (PR size 114 of 300), sdlc proof (AC-1 to AC-7 fail on 8ba5c1e and pass here)

## Not verified

That Claude Code reads every written rule as intended: the rules follow the documented Read(), Edit() and Bash() forms, but no session was run with them loaded.
That plugins cannot ship permission rules themselves (PRD A1): from memory of the docs, not checked today.
This repo's own .claude/settings.json: not written, since the guard in this session refuses agent edits to it. Run `sdlc init-repo` here to add the rules.

## Definition of done

- [x] Every acceptance criterion traced to a test
- [x] Gate green on this commit
- [x] Pre-review written, open findings 0
- [x] Not verified section filled in

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp6zontJjKheUrVoq9K
