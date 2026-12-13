<!-- Bug lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. Gate: a CODEOWNER engineer, asked with "sdlc ask <feature>"; under autonomy it passes on its checks.
     One file from start to merge, and the PR body. -->

## Repro

Test: tests/guard-false-blocks.test.mjs (4 tests: reads and notes, MCP actions, computer use, gh api writes)
Steps: in a Claude project thread, the coordinator's `get_project_settings` was refused as a human action; a `sed -n` read of the prompt hook beside an `echo` was refused; computer-use clicks ran with no ask; `gh api repos/o/r/releases -f tag_name=v1` passed although `gh release create` is denied.
Report: the plugin review of 2026-12-13 (https://claude.ai/artifact/PbmifQMAeRYVAPVCR3yjyk), problems 1, 2, 3 and 6.

## Expected and actual

Expected: the guard refuses what a call does (a merge, a deploy, a person's verb run) and lets reads and notes through; computer use asks; every gh api write is caught.
Actual: it refused by substring of the tool's full name and by text anywhere in the command, let `computer_*` tools through, and missed gh api writes spelled without `-X`.

## Root cause

scripts/hooks/pre-tool.mjs:96 tested `mcpDenyPattern` against the whole name, server included, with no notion of a read (`get_project_settings` contains "setting").
scripts/hooks/pre-tool.mjs:309 tested `deployPatterns` against the whole command whenever one segment was not a read, so read arguments and heredoc bodies counted as commands.
scripts/lib.mjs:136 anchored `mcpAskPattern` to whole action names, so `computer` matched but `computer_left_click` did not.
scripts/lib.mjs:117 caught gh api writes only with an explicit `-X`, while gh sends fields as POST.
Trap: a guard that matches names or text instead of the action's target (the same root as docs/decisions/2026-10-23-bash-guard-targets.md).

## Fix

scripts/lib.mjs: `GH_API_WRITES` catches explicit non-GET methods and implicit POST (fields or `--input`), exempts GraphQL queries that are not mutations, and lets a POST raise a PR, assign it, label it or request review (ADR-0008). New `mcpReadPattern`; `mcpAskPattern` takes `computer_*`; `loadConfig` keeps a repo's own deny pattern apart as `mcpDenyRepoPattern`.
scripts/hooks/pre-tool.mjs: the default MCP deny is judged on the action after the server's name and skips actions that start with a read verb; a repo's own pattern still sees the whole name. Human-verb patterns skip read-only segments and quoted heredocs written to .md, .txt or a commit message, but the whole line is judged as before when any segment can run what another prints (a shell, an interpreter, xargs, eval).
Left alone: the substring list itself, the push, secret, delete and guardrail checks, and the write-tool checks.
knowledge/guardrail-hooks.md updated; changelog fragment in changelog.d/guard-false-blocks.md.

## Test results

Repro: tests/guard-false-blocks.test.mjs 4 of 4 red on the base (cd338da), green on this commit ("sdlc proof" passed)
Suite: 407 passed, 0 failed, 0 skipped (baseline 407 from "sdlc gate"; 403 before the new file per knowledge/eval-suites.md)
Golden evals: 29 of 29 pass; F1 to F5 all caught
Gate: green, PR size 45 of 200 code lines (sdlc gate guard-false-blocks)
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because it changes scripts/hooks/pre-tool.mjs, the guard itself
Open findings: 0
Look here first: scripts/hooks/pre-tool.mjs:320 (is the runner list, a shell, interpreter, xargs, eval, source, exec, env, sudo, wide enough that no read's output can be run unseen?); scripts/lib.mjs:114 (should raising a PR through gh api pass by default, or stay behind bashAllow?); scripts/hooks/pre-tool.mjs:98 (a read-verb action is never denied by the default pattern: is any real "get_" or "list_" tool a write?)
Lenses run: correctness, security
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the repro fails on the base; full suite and golden evals green; no secrets
Could not check: behaviour in a live Claude project session; the installed plugin there runs the released version until the next release

## Not verified

The pre-review above was written by the same session that made the fix, not by a separate pre-reviewer agent.
Agent evals (npm run eval:agents) were not run; they are opt-in and cost tokens.
Not checked on Windows or PowerShell.
