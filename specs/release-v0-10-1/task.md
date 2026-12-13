<!-- Task lane. No new behaviour: this file is the PR body. -->

## Summary

Prepare the v0.10.1 release: the version is 0.10.1, the 2 changelog fragments are folded into a dated 0.10.1 section, and the release notes cover PRs #90 and #91.

## Change

.claude-plugin/plugin.json: version 0.10.0 to 0.10.1.
CHANGELOG.md: the 2 changelog.d fragments folded into "## [0.10.1] - 2026-12-13" by sdlc changelog; changelog.d/ emptied.
docs/releases/v0.10.1.md: the release notes.

## Why

PRs #90 and #91 are on main and unreleased; sessions in Claude projects still run 0.10.0, whose guard blocks harmless tools and whose sdlc pr cannot open a PR there.

## Behaviour change

None, because the diff is a version string and documents; every behaviour change shipped in its own PR (#90, #91).

## Test results

Suite: 409 passing, 0 failed (baseline 409) (sdlc gate release-v0-10-1)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because .claude-plugin/plugin.json is not a document
Open findings: 0
Look here first: CHANGELOG.md:7 (are both entries in the 0.10.1 section, and is Unreleased empty?)
Lenses run: correctness
Revert: git revert of the merge commit and delete the v0.10.1 tag; no data to back out
Checked mechanically: changelog.d empty; version 0.10.1; no secrets
Could not check: the claude.ai marketplace sync picking up 0.10.1

## Not verified

The plugin update in claude.ai and in the CLI after the release: run once the release is published.
The pre-review above was written by the same session that prepared the release.
