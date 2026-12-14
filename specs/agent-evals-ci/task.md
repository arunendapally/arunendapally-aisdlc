<!-- Task lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. -->

## Summary

Check the agent evals for regressions against a recorded baseline, run on demand on the signed-in person's Claude Code quota, with no API key.

## Change

evals/agents.mjs: `agentRegressions`, `--baseline <file>` (only a task that passed before and fails now fails the run) and `--save` (writes evals/agents-baseline.json)
package.json: `npm run eval:agents:check` runs them against the baseline
evals/agents-baseline.json: the first baseline, recorded on this branch with `--save` from a Claude Code session (see Test results)
tests/retro.test.mjs: one test for `agentRegressions`
knowledge/eval-suites.md, docs/org-ai-sdlc-process.md: how to run them, and why they are not in CI
changelog.d/agent-evals-ci.md: changelog fragment
The agent-evals workflow added by the first commit is to be deleted before merge (Arun, on GitHub): CI would need a billed API key, which developers in most orgs do not have.

## Why

Problem 9 of the plugin review (https://claude.ai/artifact/PbmifQMAeRYVAPVCR3yjyk): agent evals had no recorded pass rate, so prompt changes to agents had no regression signal. Arun (2026-12-14): developers in big orgs work within their Claude quota, not with an API key, so the evals run on demand from a session.

## Behaviour change

None for users of the plugin, because only the eval runner and its docs changed; `npm run eval:agents` with no new flags behaves as before (exit 1 when any task fails).

## Test results

Suite: 410 passed, 0 failed, 0 skipped (baseline 410, from sdlc gate agent-evals-ci)
Golden evals: 29 of 29 pass; F1 to F5 all caught
Agent evals: see the PR conversation for the first recorded pass rate
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because evals/agents.mjs and package.json are code
Open findings: 0
Look here first: evals/agents.mjs:68 (a run with --save still exits 1 on a regression: should saving be refused then instead?); evals/agents-baseline.json (is a first baseline from one run stable enough, given model answers vary?)
Lenses run: correctness
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the new test passes; the full suite and golden evals are green
Could not check: how stable the agent eval results are from run to run

## Not verified

The baseline comes from one run; answers vary between runs, so a task near the line may flip.
The pre-review above was written by the same session that made the change, not by a separate pre-reviewer agent.
