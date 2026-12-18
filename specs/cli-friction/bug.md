<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBBm8Kssu4hLmSGCPWwkmkT4)_

## Repro

Test: tests/cli-friction.test.mjs, one test per critic item (3, 4 and 5)
Steps: run `sdlc` with no command; `sdlc request` a task, then `sdlc advance` it; run `sdlc gate` after main moved on the remote but not in the local origin/main
Report: Scrum/SAFe critic items 3, 4 and 5 (https://claude.ai/artifact/NkNmCu6pRRUY4eXJcpJjYq)

## Expected and actual

Expected: a short list of the six everyday commands; "already at Verify" after advance; the PR size counts only this branch's lines
Actual: `sdlc` printed 35 commands and 15 human verbs as one line; advance printed "Verify is not approved. Nothing moved." and failed; the gate counted lines already merged to main (267 of 200 on PR 106, 27 after a manual fetch)

## Root cause

scripts/sdlc.mjs had no help command, so the usage line of every command was the only help. `advance()` judged only the current stage's gate, not knowing that `request` had already advanced. `gate()` measured against whatever origin/main the checkout last fetched; `worktree` fetches, a long-lived checkout does not.
Trap: a check measured against a reference that silently goes stale.

## Fix

scripts/sdlc.mjs: `help` (and no command) prints six commands, `help all` the full list; `advance()` says the work is already at its stage when the stage before it passed; `gate()` fetches each protected branch from origin first (quietly, with a 20 s timeout, so offline still works). commands/bug.md, task.md and hotfix.md say `request` moves the work on. changelog.d/cli-friction.md.

## Test results

Repro: tests/cli-friction.test.mjs red on the base (0036ca5, recorded by sdlc gate cli-friction), green on this commit
Suite: 434 passed, 0 failed (sdlc gate cli-friction; baseline 431 on main); golden evals 29/29
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because scripts/sdlc.mjs runs every gate
Open findings: 0
Look here first: scripts/sdlc.mjs `gate()` fetch (a network call on every gate run; is 20 s the right ceiling when the remote is slow?)
Lenses run: correctness, tests, performance (one fetch per protected branch per gate run)
Revert: git revert of the merge commit; no data to back out
Checked mechanically: npm test, npm run eval
Could not check: a slow or flaky network; the fetch's failure path ran only with no remote

## Not verified

The gate on Windows with a credential helper for origin: the fetch never prompts (GIT_TERMINAL_PROMPT=0), but a slow helper is not tried.

One gate run in four on this branch had 1 failing test that passed on rerun; CI on PR 109 showed the same once in tests/loop.test.mjs "proof: ... their files are locked" (worktree removal). Not this change's; not chased here.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
