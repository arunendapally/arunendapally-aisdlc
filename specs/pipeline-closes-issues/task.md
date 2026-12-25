<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBTjRcHaJ4529H6S3oi1bekN)_

## Summary

The pipeline closes the issues a merged PR names.

Closes #128, closes #129, closes #135, closes #136, closes #141. Those were fixed by PRs #147 and #150 and shipped in v0.14.0; a person merges this PR, so GitHub closes them itself.

## Change

.github/scripts/pipeline.mjs: after a merge, close each issue the PR text names with one of GitHub's closing keywords; a failure is logged and the next PR still goes
.github/workflows/pipeline.yml: one comment corrected
tests/release-pipeline.test.mjs: the keywords, and a merged PR that names two issues

## Why

PR #151 gave the workflow's token permission to write issues, as the likely reason "Closes #n" had no effect. It was not enough: the pipeline merged PR #152 with "Issues: write" in its log, and the five issues that PR names stayed open.

## Behaviour change

None for people who use the plugin: only this repo's own pipeline changes.

## Test results

Repro: the merge test in tests/release-pipeline.test.mjs failed before the change and passes after it
Suite: PENDING
Removed, skipped or quarantined: none

## Pre-review

## Not verified

Closing has run only against a stand-in for GitHub; the first pipeline merge that names an issue is the real test.
A keyword followed by the number of an open PR would close that PR, which GitHub's own keywords do not do.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8k6pARTxXUBWyicCX
