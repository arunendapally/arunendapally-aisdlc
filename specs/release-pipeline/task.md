<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBTjRcHaJ4529H6S3oi1bekN)_

## Summary

A pipeline merges green PRs and publishes new versions.

## Change

.github/workflows/pipeline.yml, .github/scripts/pipeline.mjs: after the checks finish (and once an hour), merge every PR from this repo whose checks are all green, oldest first, then publish the version in plugin.json if it has no release yet
Left for a person: a PR that changes .github/, .ai-sdlc/, .claude/, package.json or a file directly in evals/. Left alone: drafts and forks
Publishing needs docs/releases/v<version>.md and evals/agent-runs/v<version>.json, the agent eval run from a Claude Code session, with no task worse than evals/agents-baseline.json
docs/adr/0012-a-pipeline-merges-and-publishes-this-repo.md: the decision, for this repo only
.claude/rules/ai-sdlc.md: tells agents what the pipeline does and when to bring a branch up to date

## Why

Arun, 2026-12-24: "I want things automated. if you can imagine pipeline build > test > publish > next", "test is important. now in AI they are talking about evals" and "we will not over engineer". Until now each merge and release was a command he pasted.

## Behaviour change

None for people who use the plugin, because nothing in its commands, hooks, agents or templates changes. In this repo, once this is on main, green PRs merge with no person looking at them.

## Test results

Suite: 535 passed, 0 failed, 0 skipped; 29 of 29 golden evals (sdlc gate release-pipeline)
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because it touches .github/ and gives a workflow a token that can merge and publish
Open findings: 5 (major F1, F2, F3; minor F4, F5), see specs/release-pipeline/review.md
Look here first: .github/scripts/pipeline.mjs:10 (are these all the paths you want to merge yourself?), docs/adr/0012-a-pipeline-merges-and-publishes-this-repo.md:31 (no person reads an ordinary PR before main)
Lenses run: correctness, simplicity, tests, security, operability (one reviewer, one pass)
Revert: git revert of the merge commit, or disable the pipeline workflow in the Actions tab; no data to back out, but PRs it merged and releases it published stay until reverted or deleted
Checked mechanically: tests/release-pipeline.test.mjs passes (6 of 6); fork PRs are refused and no PR code is checked out; the merge call pins the judged commit; live rules on main require tests-and-golden-evals, up to date, and resolved threads, with 0 approvals; v0.13.0 is already released, so the first run publishes nothing; no new dependencies, and no smaller version worth asking for
Could not check: a real run on GitHub; whether main's "extra approval for unattributed changes" rule refuses the pipeline's merges; the full suite was not rerun here; no mutation testing

## Not verified

The workflow has not run on GitHub: it starts only from main. The merge pass was tested against a stand-in GitHub API; publishing was tested up to the decision, not the release call.
Whether the pipeline's comment on a PR wakes the Claude thread that owns it [unconfirmed]. If not, a branch behind main waits until its thread looks.
The agent evals were not run for this change. product-owner-writes-the-brief passed 1 of 3 runs on 2026-12-19, so it can stop a release until it is fixed.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8k6pARTxXUBWyicCX
