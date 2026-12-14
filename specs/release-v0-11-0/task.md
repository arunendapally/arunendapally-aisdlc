<!-- Task lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. -->

## Summary

Prepare the v0.11.0 release: the version is 0.11.0, the 4 changelog fragments from PR #97 are folded into a dated 0.11.0 section, and the release notes cover it.

## Change

.claude-plugin/plugin.json: version 0.10.1 to 0.11.0 (minor: commands and an agent are removed, and the default gate changes, so the release notes list what breaks)
changelog.d/retire-routing.md, changelog.d/guard-hint.md: the two fragments PR #97 did not carry, then all 4 folded by sdlc changelog
CHANGELOG.md: a dated 0.11.0 section
docs/releases/v0.11.0.md: release notes, with what breaks and how to update

## Why

PR #97 (the plugin slimmed to a checks kit) merged on 2026-12-14; Arun publishes the release and syncs the marketplace in claude.ai.

## Behaviour change

None, because only the version string and markdown change.

## Test results

Suite: 412 passed, 0 failed, 0 skipped (sdlc gate release-v0-11-0; PR size 2 of 200 code lines)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because .claude-plugin/plugin.json is read by Claude Code
Open findings: 0
Look here first: docs/releases/v0.11.0.md (is the Breaking line enough for repos that relied on ADR-0007 person gates?)
Lenses run: docs accuracy
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the changelog entries match the merged PR's fragments and specs
Could not check: the published release, which Arun creates

## Not verified

The release itself and the marketplace sync are Arun's steps after merge.
