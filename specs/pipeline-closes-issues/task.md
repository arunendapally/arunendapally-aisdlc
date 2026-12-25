<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBTjRcHaJ4529H6S3oi1bekN)_

## Summary

The pipeline closes the issues a merged PR names.

Closes #128, closes #129, closes #135, closes #136, closes #141. Those were fixed by PRs #147 and #150 and shipped in v0.14.0; a person merges this PR, so GitHub closes them itself.

## Change

.github/scripts/pipeline.mjs: after a merge, close each issue the PR text names with one of GitHub's closing keywords, leaving out comments, quoted code and open PRs; a failure is logged and the next PR still goes
.github/workflows/pipeline.yml: one comment corrected
tests/release-pipeline.test.mjs: the keywords, and a merged PR that names two issues

## Why

PR #151 gave the workflow's token permission to write issues, as the likely reason "Closes #n" had no effect. It was not enough: the pipeline merged PR #152 with "Issues: write" in its log, and the five issues that PR names stayed open.

## Behaviour change

None for people who use the plugin: only this repo's own pipeline changes.

## Test results

Repro: the merge test in tests/release-pipeline.test.mjs failed before the change and passes after it
Suite: 575 passed, 0 failed, 0 skipped; 29 of 29 golden evals (sdlc gate pipeline-closes-issues)
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because it changes the pipeline under .github and closes issues without a person
Open findings: 0 (F1 and F2 fixed)
Look here first: .github/scripts/pipeline.mjs:28 (a negated line such as "does not fix #8" still closes 8; is matching on keywords alone acceptable?), .github/scripts/pipeline.mjs:78 (a failed close is logged and never retried, so the issue stays open until a person closes it; is a log line enough?)
Lenses run: correctness, simplicity, tests, security, operability, all in one pass by one reviewer
Revert: git revert of the merge commit; no data to back out, and a wrongly closed issue can be reopened
Checked mechanically: the 7 tests in tests/release-pipeline.test.mjs pass here, and the two that cover closing fail with main's script; a refused close (403) does not stop the run; forks and drafts never reach the close; a refused merge closes nothing; the workflow already has issues: write; no new dependencies; nothing over-built
Could not check: a real close on GitHub, and how GitHub itself reads keywords in code, comments and negated sentences

## Not verified

Closing has run only against a stand-in for GitHub; the first pipeline merge that names an issue is the real test.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8k6pARTxXUBWyicCX
