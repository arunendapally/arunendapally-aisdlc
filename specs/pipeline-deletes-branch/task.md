<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBTjRcHaJ4529H6S3oi1bekN)_

## Summary

The pipeline deletes a branch it merged and closes the issues the PR names.

## Change

.github/scripts/pipeline.mjs: after a merge, delete the head branch if it is still at the merged commit and no open PR builds on it; a failed delete is logged and the next PR still goes
.github/workflows/pipeline.yml: the workflow's token may write issues, so "Closes #n" in a PR it merges takes effect
tests/release-pipeline.test.mjs: the stand-in GitHub now has a merged branch to delete, one with a newer commit and one with a PR on top

## Why

The repository setting that deletes merged branches is on, but it did not act on the two merges the pipeline made: the branches of #146 and #147 are still there, while those of #144 and #145, merged by Arun, were deleted within two seconds. A thread that reuses its branch name for its next PR then has its push rejected, and agents may not force push.
PR #147 said it closes #135, but #135 stayed open when the pipeline merged it; #133 closed when Arun merged its PR. GitHub's community forum reports the same for an app without the issues permission.

## Behaviour change

None for people who use the plugin: only this repo's own pipeline changes.

## Test results

Repro: the merge test in tests/release-pipeline.test.mjs failed before the change and passes after it
Suite: 562 passed, 0 failed, 0 skipped; 29 of 29 golden evals (sdlc gate pipeline-deletes-branch)
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because it changes the pipeline under .github and deletes branches
Open findings: 0 (F1 fixed; nit left open: F2)
Look here first: .github/scripts/pipeline.mjs:76 (the open PR list is read once at the start of the pass, so a PR opened on the branch during the pass is missed), .github/scripts/pipeline.mjs:55 (a push landing between the commit check and the delete would lose its branch; the gap is one API call)
Lenses run: correctness, simplicity, tests, security, operability, all in one pass by one reviewer
Revert: git revert of the merge commit; no data to back out, and a deleted branch can be restored from its PR page
Checked mechanically: the merge test fails on main's script and passes here; forks and drafts never reach the delete; main cannot be a head that merges into itself; a branch with a newer commit or an open PR on top at the start of the pass stays; a refused delete does not stop the run; the workflow already has contents: write; no new dependencies
Could not check: a real delete on GitHub, and why the repository setting skipped #146 and #147

## Not verified

That the issues permission is what was missing: seen only after the next merge that names an issue. #135 and any other issue already missed stay open.
The pre-review did not cover the permission line, which was added after it.
The delete has not run on GitHub, only against a stand-in API: the pipeline runs main's copy, so its first merge after this one is the real test.
Why the setting did not act on the pipeline's merges [unconfirmed]; the likely cause is the workflow's own token.
The branch of #147 stays until someone deletes it; this PR reuses the branch of #146.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8k6pARTxXUBWyicCX
