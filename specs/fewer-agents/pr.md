<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBBm8Kssu4hLmSGCPWwkmkT4)_

<!-- Stage 5 Verify. This file is the PR body. -->

## Summary

The plugin now ships four agents: product-owner, architect, pre-reviewer and safe-ai-sdlc-expert. The session that holds the context builds, tests and runs bugs, tasks and hotfixes itself; the tests, data, performance and operability checks became lenses the pre-reviewer hands to a subagent, and the architect asks another discipline about each ADR. Nine agents are removed: agentic-ai-expert, builder, dba, design-reviewer, performance-engineer, qa-engineer, sre, tech-lead and ux-designer.
Spec: specs/fewer-agents/prd.md. Part of 0.13.0. Breaking for a repo that calls a removed agent by name (changelog.d/fewer-agents.md says so).

## Test results

Suite: 435 passed, 0 failed, 0 skipped (sdlc gate fewer-agents on 3d901a1; baseline 435)
Golden evals: 29/29 pass (npm run eval)
New: tests/fewer-agents.test.mjs (AC-1 to AC-4). Changed: tests/doctor-fixes.test.mjs expects exactly four agent files; tests/quality.test.mjs expects the "data (pre-reviewer lens)" name.
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because .github/pull_request_template.md is on a high-risk path; commands and templates that named removed agents now name the session or a lens
Open findings: 0 (F1 wontfix: the lenses are shorter than the old agents)
Look here first: agents/pre-reviewer.md (are the four lens checklists enough?); agents/architect.md (ADR review by another discipline); scripts/review.mjs lens names
Lenses run: correctness, tests
Revert: git revert of the merge commit; no data to back out
Checked mechanically: npm test, npm run eval, grep for the removed agent names outside the changelog
Could not check: the agent evals (npm run eval:agents:check) need a Claude session and were not run

## Not verified

Agent evals were not run; Arun runs them on demand.
Product repos that call a removed agent by name were not searched.

## Definition of done

- [x] Every acceptance criterion traced to a test
- [x] Gate green on this commit
- [x] Pre-review written, open findings 0
- [x] Not verified section filled in

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp6ucWNYmxMAvNYnDZL
