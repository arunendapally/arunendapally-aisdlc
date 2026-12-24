<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBTjRcHaJ4529H6S3oi1bekN)_

## Summary

A pipeline merges green PRs and publishes new versions.

## Change

.github/workflows/pipeline.yml, .github/scripts/pipeline.mjs: after the checks finish (and once an hour), merge every PR from this repo whose checks are all green, oldest first, then publish the version in plugin.json if it has no release yet
Left for a person: a PR that changes .github/, .ai-sdlc/ or .claude/. Left alone: drafts and forks
Publishing needs docs/releases/v<version>.md and evals/agent-runs/v<version>.json, the agent eval run from a Claude Code session, with no task worse than evals/agents-baseline.json
docs/adr/0012-a-pipeline-merges-and-publishes-this-repo.md: the decision, for this repo only
.claude/rules/ai-sdlc.md: tells agents what the pipeline does and when to bring a branch up to date

## Why

Arun, 2026-12-24: "I want things automated. if you can imagine pipeline build > test > publish > next", "test is important. now in AI they are talking about evals" and "we will not over engineer". Until now each merge and release was a command he pasted.

## Behaviour change

None for people who use the plugin, because nothing in its commands, hooks, agents or templates changes. In this repo, once this is on main, green PRs merge with no person looking at them.

## Test results

Suite: SUITE
Removed, skipped or quarantined: none

## Pre-review

## Not verified

The workflow has not run on GitHub: it starts only from main. The merge pass was tested against a stand-in GitHub API; publishing was tested up to the decision, not the release call.
Whether the pipeline's comment on a PR wakes the Claude thread that owns it [unconfirmed]. If not, a branch behind main waits until its thread looks.
The agent evals were not run for this change. product-owner-writes-the-brief passed 1 of 3 runs on 2026-12-19, so it can stop a release until it is fixed.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8k6pARTxXUBWyicCX
