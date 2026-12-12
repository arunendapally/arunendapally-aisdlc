<!-- Task lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. Gate: a CODEOWNER engineer, asked with "sdlc ask <feature>"; under autonomy it passes on its checks.
     No new behaviour: a dependency bump, config, a refactor, docs, tooling. If a user could notice the
     change, stop: it is a bug or a feature. This file is the PR body; the line limit is in tasks.md Budget.
     A required section with only a comment in it is empty, and the gate refuses it. Keep every "## " heading
     exactly as written; never start a line with "# " or "## " inside a section.
     Every line states a fact with its source: a test, a command run on this commit, a file:line or a link;
     end one you did not check with [unconfirmed]. -->

## Summary

Prepare the v0.10.0 release: the version is 0.10.0, the 6 changelog fragments are folded into a dated 0.10.0 section, and the release notes cover PRs #80 to #85.

## Change

.claude-plugin/plugin.json: version 0.9.0 to 0.10.0.
CHANGELOG.md: the 6 changelog.d fragments folded into "## [0.10.0] - 2026-12-12" by sdlc changelog; changelog.d/ emptied.
docs/releases/v0.10.0.md: the release notes.
docs/getting-started.md: wipLimit in step 1 of the team setup (agile change 3).

## Why

PRs #80 to #85 are on main and unreleased; the plugin is installed from main by version.

## Behaviour change

None, because the diff is a version string and documents; every behaviour change shipped in its own PR (#81 to #85).

## Test results

Suite: 403 passing, 0 failed (baseline 403) (sdlc gate release-v0-10-0)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because .claude-plugin/plugin.json is not a document
Open findings: 0
Look here first: CHANGELOG.md:7 (are all six entries in the 0.10.0 section, and is Unreleased empty?)
Lenses run: correctness
Revert: git revert of the merge commit and delete the v0.10.0 tag; no data to back out
Checked mechanically: changelog.d empty; version 0.10.0; no secrets
Could not check: claude plugin update picking up 0.10.0 before the tag exists

## Not verified

claude plugin update from the marketplace after the release: run once the tag exists.
