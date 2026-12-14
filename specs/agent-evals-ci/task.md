<!-- Task lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. -->

## Summary

Run the agent evals in CI weekly and on agent, command and skill changes, failing only on a regression.

## Change

.github/workflows/agent-evals.yml: new workflow; weekly (Monday 06:00 UTC), by hand, and on PRs touching agents/, commands/, skills/ or evals/agents; skips with a notice when the ANTHROPIC_API_KEY secret is missing; uploads the output and, with "save", a new baseline
evals/agents.mjs: `agentRegressions`, `--baseline <file>` (only a task that passed before and fails now fails the run) and `--save` (writes evals/agents-baseline.json)
evals/agents-baseline.json: empty to start, so the first runs report a pass rate without failing
tests/retro.test.mjs: one test for `agentRegressions`
knowledge/eval-suites.md, docs/org-ai-sdlc-process.md: agent evals are no longer described as hand-run only
changelog.d/agent-evals-ci.md: changelog fragment

## Why

Problem 9 of the plugin review (https://claude.ai/artifact/PbmifQMAeRYVAPVCR3yjyk): agent evals were opt-in with no recorded pass rate, so prompt changes to agents had no regression signal. Step 4 of its suggested order puts them in CI before agents are slimmed.

## Behaviour change

None for users of the plugin, because only the eval runner and this repo's CI changed; `npm run eval:agents` with no new flags behaves as before (exit 1 when any task fails).

## Test results

Suite: 410 passed, 0 failed, 0 skipped (baseline 410, from sdlc gate agent-evals-ci)
Golden evals: 29 of 29 pass; F1 to F5 all caught
Gate: green, PR size 89 of 200 code lines (sdlc gate agent-evals-ci)
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because it adds a file under .github/
Open findings: 0
Look here first: .github/workflows/agent-evals.yml:17 (should PRs touching agents run paid evals, or only the weekly and manual runs?); .github/workflows/agent-evals.yml:50 (a run with "save" ticked still fails on a regression; is the uploaded baseline then the one to commit?)
Lenses run: correctness, security (secret only read through env, never echoed; pull_request from forks gets no secrets, so the job skips there)
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the new test passes; the full suite and golden evals are green
Could not check: the workflow itself, which runs only on GitHub with the secret set

## Not verified

The agent evals were not run here: this session has no API key for them, so no baseline pass rate is recorded yet.
The workflow has not run on GitHub; its YAML was not linted.
The pre-review above was written by the same session that made the change, not by a separate pre-reviewer agent.
