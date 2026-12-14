<!-- Task lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. -->

## Summary

Prepare the v0.12.0 release: the version is 0.12.0, the 3 changelog fragments from PRs #100 to #102 are folded into a dated 0.12.0 section with a line for PR #103, and the release notes cover all four.

## Change

.claude-plugin/plugin.json: version 0.11.0 to 0.12.0 (minor: the council workflow is removed and a broken config now limits agents to reads)
changelog.d/: 3 fragments folded by sdlc changelog
CHANGELOG.md: a dated 0.12.0 section, plus a line for PR #103, which had no fragment
docs/releases/v0.12.0.md: release notes, with what breaks and how to update

## Why

Arun chose to release now and fold the lanes and agents in 0.13.0 (2026-12-14). Arun publishes the release and syncs the marketplace in claude.ai.

## Behaviour change

None, because only the version string, the changelog and release notes change.

## Test results

Suite: 414 passed, 0 failed, 0 skipped (sdlc gate release-v0-12-0)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because .claude-plugin/plugin.json is the plugin's manifest
Open findings: 0
Look here first: docs/releases/v0.12.0.md (does the Breaking line say what users must know?)
Lenses run: release notes match the merged PRs
Revert: git revert of the merge commit; no data to back out
Checked mechanically: changelog.d/ is empty after folding; plugin.json parses
Could not check: PR #103 is merged before this one; if not, merge it first

## Not verified

The release itself: Arun publishes it with gh release create after this merges.
