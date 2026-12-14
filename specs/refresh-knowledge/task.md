<!-- Task lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. -->

## Summary

Re-verify the five knowledge pages against main at d5ce467, so none is stale for the release, and point the eval advice at the regression check.

## Change

knowledge/gates.md: autonomy is granted by the PR review by default (ADR-0010); the branch rule matters only with person gates; file:line pins moved to where the code is now
knowledge/guardrail-hooks.md: the trimmed session banner, the Edit or Write hint for guardrail-command refusals, pins moved
knowledge/lanes-and-kinds.md: `sdlc worktree`, the outcome question answered from scripts/loop.mjs, pins moved
knowledge/plugin-structure.md: the release stub question removed (it went in 0.11.0), pins moved
knowledge/eval-suites.md: 409 tests and 10 agent evals at d5ce467; the agent baseline still names the retired CTO evals (open question)
evals/agents-baseline.json: saved again with `npm run eval:agents -- --save` on the Claude Code quota, 10 of 10 pass; the 4 retired CTO evals are gone from it
knowledge/eval-suites.md sources: the eval scripts, tasks and failures, not the two baseline files, which change on every saved run
knowledge/log.md: the update
docs/getting-started.md: "before changing an agent" names `npm run eval:agents:check`
All five pages: verified_commit d5ce467, with a new verified entry

## Why

`sdlc knowledge check` reported all 5 pages stale on main (changed since 9f61e03) after PRs 97 to 100. Stale pages send agents to lines that moved and to commands that no longer exist. Release readiness sweep, Arun 2026-12-14.

## Behaviour change

None, because only markdown under knowledge/ and docs/ and the agent eval baseline change; the baseline only decides which agent eval counts as a regression.

## Test results

Suite: 409 passed, 0 failed, 0 skipped (sdlc gate refresh-knowledge; baseline 409)
Knowledge: 5 pages, 0 invalid, 0 stale; OKF 6 of 6 conform (sdlc knowledge check)
Agent evals: 10 of 10 pass (npm run eval:agents -- --save, at d5ce467)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because evals/agents-baseline.json is a data file the eval runner reads; the rest is markdown
Open findings: 0
Look here first: knowledge/gates.md step 3 (does the ADR-0010 wording match how you describe the default?)
Lenses run: accuracy of file:line pins
Revert: git revert of the merge commit; no data to back out
Checked mechanically: every moved pin was found again with grep on the named function or line at d5ce467; sdlc knowledge check
Could not check: pins not named in the diff were not re-read one by one

## Not verified

Pins the diff did not touch were left as they were; knowledge check only says no source file changed since d5ce467.
