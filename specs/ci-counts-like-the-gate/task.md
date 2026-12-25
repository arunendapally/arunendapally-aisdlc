<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBEwgSbApjEFd2Czt4UQ9QVk)_

## Summary

CI counts PR size like the gate does: added lines only. Closes #140.

## Change

- .github/scripts/check-pr-size.mjs and the kit's copy under templates/repo/: `countLines` adds up added lines, no longer added plus removed.
- The `Risk: low` line of the pull request template (pr.md and its two copies) names pictures, as the gate has counted them since PR 137 (#133).

## Why

PR 137 passed the gate at 177 of 200 lines and failed CI at 242, because CI also counted 65 removed lines. The gate stopped counting removed lines in PR 105; the CI copies were missed. Arun chose this fix on 2026-12-24 when he merged PR 137 over the red check.

## Behaviour change

The `pr-size` check lets through a PR that is over the limit only because of removed lines. Nothing else changes; the check is not a required one in this repo. A repo that already has the kit keeps its old copy until it runs `sdlc init-repo` or copies the file [unconfirmed].

## Test results

Test: tests/proof-accuracy.test.mjs "B2: CI counts PR size the same way" now checks removed lines in both copies
Suite: 529 passed, 0 failed, 0 skipped (529 on 001e620)
Golden evals: 29 of 29
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because it changes files under .github/
Open findings: 0
Look here first: .github/scripts/check-pr-size.mjs:15 (this loosens a CI check: is a large deletion really safe to leave to the reviewer's eye?)
Lenses run: self-review (small change)
Revert: git revert of the merge commit
Checked mechanically: both copies return 10 for a file with 10 added and 90 removed lines

## QA verdict

Pass: a two-line change with a test on both copies; the workflow file that runs it is untouched.

## Security results

None, because the script reads the PR's file list as before and only adds up one number less.

## Not verified

The check on a live PR with more removed than added lines: this PR runs it, but is small either way.
