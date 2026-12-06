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

Report: https://github.com/arunendapally/arunendapally-aisdlc/issues/76 (Field report: do-later, the first real feature through 0.8.0, needed 5 human stops and the proof credited e2e that never ran)
Test: tests/do-later-defects.test.mjs, 13 tests, one or more per defect 1 to 8 of #76
Steps: each test drives the hook or CLI as the do-later run did, in a throwaway repo (tests/helpers.mjs makeRepo)

## Expected and actual

1. Gate and proof commands. Expected: a person sets them with one click, or by typing `sdlc gate-command` in the chat. Actual: typed in the chat nothing was recorded; only a terminal worked.
2. Kit CI files. Expected: none in a repo that did not ask. Actual: init-repo copied .github workflows (red CI, an hourly cron) into every repo.
3. Proof. Expected: a criterion is credited only with a test that ran. Actual: one run over unit and e2e files credited the e2e criteria with the unit file's failure.
4. Answers hook. Expected: a typed message instead of a click records nothing, and a click keeps the option's description. Actual: "[User did not answer this question...]" was saved as the intent; only labels were stored.
5. Guard. Expected: reads pass; the question tool works while held. Actual: `grep "sdlc approve\|..."` refused as human-action; `git merge-base` read as `git merge` (commit-protected); `cd <repo> && git worktree remove` refused as delete-outside; a held session could not ask.
6. Gate count. Expected: a changed count on unchanged code is named. Actual: 804 and 785 of 808 read like any red run.
7. Request checks. Expected: told when the stage starts. Actual: Definition of done ticks, "A:" answers and "## Characterisation tests" each found by a refused request.
8. Repo's own process. Expected: a repo's constitution and changelog rule stand. Actual: a second CONSTITUTION.md, and changelog.d fragments against the repo's rule.

## Root cause

1. scripts/hooks/user-prompt.mjs:45 (before this fix) knew only the gate verbs, so `sdlc gate-command` typed in the chat fell through; no question carried the proposal init-repo already computed (scripts/sdlc.mjs:1299, before).
2 and 8. scripts/sdlc.mjs init-repo (before) copied every kit file that did not exist, CI and constitution alike, whatever the repo already had.
3. scripts/loop.mjs judgeProof without a JUnit report reads one exit status for the whole run, so every criterion shares any file's failure, including a file the runner never collected.
4. scripts/hooks/answers.mjs:18 (before) took any answer text as an answer, and recorded the label, never the option's description.
5. scripts/hooks/pre-tool.mjs: a double-quoted string holding a backslash was not treated as text, so the read check failed; `\bgit\s+merge\b` matches `git merge-base`; a tree delete was judged against the session's folder even for `git worktree remove` in the repo a cd enters; the hold let only read tools through.
6. scripts/sdlc.mjs gate (before) kept no comparison with the last run of the same code.
7. The checks existed (scripts/lib.mjs openDoneItems, scripts/facts.mjs:89, KINDS brownfield) but were said only in a request's refusal.
Trap: a guard that matches words in a command, rather than what the command runs, refuses reads [unconfirmed: not added to standards/traps.md].

## Fix

1. scripts/lib.mjs detectChecks and setCheck: init-repo's fixed table and the config write, shared. `sdlc ask` (no feature, or nothing else waiting) puts a `[check gate]` / `[check proof]` question; scripts/hooks/answers.mjs records Approve as the command the hook recomputes from the repo, never the question's text, and Other as what the person typed. scripts/hooks/user-prompt.mjs records `sdlc gate-command <cmd>` typed in the chat. The pre-tool guard refuses a check question an agent answered itself.
2. init-repo copies .github only with `--ci` and says so; commands/start.md runs it as its own commit and asks for the checks with `sdlc ask`. The kit's cron is unchanged: it now arrives only on request.
3. scripts/loop.mjs runProof: with no `{report}` in the proof command and more than one file, each file runs alone on the branch (one that fails or collects nothing stops the proof, named) and against the base; a criterion is judged only on its own files.
4. scripts/hooks/answers.mjs: a bracketed placeholder or "User did not answer" is no answer; an intent answer is stored as "label (description)" when it is a clicked option.
5. scripts/hooks/pre-tool.mjs: a backslash in double quotes is text unless it escapes a quote, $ or a backtick (PowerShell reads those differently); commit-protected skips all-read commands and no longer matches `git merge-base`; `git worktree remove` without --force is judged in the repo the cd enters; AskUserQuestion passes the hold.
6. scripts/sdlc.mjs gate: when the last run of this stage had the same code tree and another result, it says so and points to `--repeat 3`. The cause in the do-later run (load on the machine or flaky tests) is not fixed here: it is the repo's, and `--repeat` already reports FLAKY.
7. scripts/loop.mjs requestChecks: `sdlc init` and every advance say what the stage's request checks (sections, kind sections such as "## Characterisation tests", Definition of done ticks, "A:" answers at Define).
8. init-repo keeps `.specify/memory/constitution.md` or `docs/constitution.md` and adds no CONSTITUTION.md beside it; commands bug, task and verify follow a repo's own changelog rule over changelog.d.
changelog.d/do-later-defects.md: the changelog fragment.
Rejected: none of the eight. Not a plugin defect, so not changed: e2e needing the hosted auth project, and the 10-scenario size warning (#76 "Not a plugin defect").

## Test results

Repro: tests/do-later-defects.test.mjs red on the base (repro recorded by "sdlc gate do-later-defects" on 4 Dec), 13 of 13 green on this commit; "sdlc proof do-later-defects --files tests/do-later-defects.test.mjs" passed against ca9682b
Suite: 385 passed, 0 failed (npm test); 29/29 golden tasks (npm run eval); "sdlc gate do-later-defects" green, 385 passing, PR size 176 of 200 code lines
Changed tests: tests/smooth.test.mjs:78 and tests/hooks.test.mjs:359 now call "init-repo --ci", since CI files are opt-in (defect 2); tests/definition-of-done.test.mjs:66 checks that no Definition of done item is refused, since a new stage now names the checklist (defect 7)
Removed, skipped or quarantined: none
Gate flake seen here: one gate run on this tree reported red with 385 of 385 tests passing and no failing test; the same command spawned the same way exited 0, and the next gate run was green. That is defect 6 on this repo; its cause is not found [unconfirmed]

## Pre-review

Risk: medium, because it changes code (scripts/hooks/pre-tool.mjs, scripts/hooks/answers.mjs, scripts/loop.mjs) and touches no high-risk path; the guard changes make it the riskiest medium
Open findings: 0 (nits left open: F2, F3)
Look here first: scripts/hooks/pre-tool.mjs:273 (a backslash in double quotes now counts as text unless it escapes a quote, $ or a backtick: is there a shell where "\x" still runs code?); scripts/hooks/pre-tool.mjs:204 (git worktree remove without --force is judged in the repo a cd enters, so an agent may remove a clean worktree of that repo: acceptable?); scripts/hooks/answers.mjs:64 (Approve records the command the hook recomputes from the repo, Other records what the person typed: is a typed command the person's own enough?)
Lenses run: security (guard, check question), correctness (proof per file, answers hook, gate note), tests (tech lead; the pre-reviewer subagent ran twice and wrote nothing)
Revert: git revert of the merge commit; no data to back out
Checked mechanically: tests/do-later-defects.test.mjs 13 of 13; an agent-answered check question is refused (test 3); "\$(...)" inside double quotes is still not a read (test 8); --force worktree remove after a cd is still refused (test 10); npm test 385 passed; npm run eval 29/29
Could not check: the check question and a held session asking, live in Claude Code (installed plugin 0.8.0 predates this); PowerShell parsing of the backslash rule

## Not verified

A live run in Claude Code of the check question and of a held session asking: only the hook tests ran, as the installed plugin (0.8.0) predates this fix.
PowerShell: the guard's backslash rule is tested in Bash form only.
The trap line under Root cause is not added to standards/traps.md.
