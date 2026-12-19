<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBBm8Kssu4hLmSGCPWwkmkT4)_

<!-- Task lane. Owner: the session; the pre-reviewer agent writes Pre-review. Gate: passes on its checks; a person decides at the PR review. This file is the PR body; the line limit is 200. -->

## Summary

Prepare the v0.13.0 release: the version is 0.13.0, the 8 changelog fragments from PRs #106 to #113 are folded into a dated 0.13.0 section with a line for PR #105, and the release notes cover them all.

## Change

.claude-plugin/plugin.json: version 0.12.0 to 0.13.0 (minor: nine agents are removed and bug, task and hotfix become kinds of the light lane)
changelog.d/: 8 fragments folded by sdlc changelog
CHANGELOG.md: a dated 0.13.0 section, plus a line for PR #105 (guard-friction), which had no fragment
docs/releases/v0.13.0.md: release notes, with what breaks and how to update

## Why

The 0.13.0 scope Arun set on 2026-12-15 is in main (PRs #108 to #113, all in by 2026-12-19). Arun publishes the release and syncs the marketplace in claude.ai.

## Behaviour change

None, because only the version string, the changelog and release notes change.

## Test results

Suite: 451 passed, 0 failed, 0 skipped (sdlc gate release-v0-13-0; baseline 451)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because .claude-plugin/plugin.json is the plugin's manifest
Open findings: 0
Look here first: docs/releases/v0.13.0.md (does the Breaking line say what users must know?)
Lenses run: release notes match the PRs in main
Revert: git revert of the commit on main; no data to back out
Checked mechanically: changelog.d/ is empty after folding; plugin.json parses; no other file carries the version
Could not check: the agent evals (npm run eval:agents:check) against the four-agent plugin

## Not verified

The release itself: Arun publishes it with gh release create once this is in main.
Agent evals were not run on 0.13.0; they need a Claude Code session.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp6ucWNYmxMAvNYnDZL
