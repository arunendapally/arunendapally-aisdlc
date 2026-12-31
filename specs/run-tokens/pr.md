<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBPJBCfScin3XhYHPpnpFAza)_

## Summary

`sdlc metrics` and `sdlc ship` now show the tokens a piece of work used: new input, cache reads and output, helper agents included. The numbers come from the session records Claude Code already keeps on the machine; only counts are read and nothing is sent. When the sessions are elsewhere, it says so instead of showing a number.
Spec: specs/run-tokens/prd.md (R1 to R5, version 2).
The count was widened during testing: counting only from the opening of the work to the end of Verify missed 27% to 50% of the new input on three real runs, so whole turns count. Arun chose to amend the spec for it (2026-12-31). Not in this PR: prices, budgets, or adding up several machines.

## Test results

Suite: 685 passed, 0 failed, and the golden evals, on current main (sdlc gate run-tokens)
Real runs: on six plugin runs the total equals Claude Code's own usage report exactly, by hand
Proof: all 8 new tests fail on the base and pass here, run by hand (see Not verified)
New tests: tests/run-tokens.test.mjs (5, one or more per criterion), tests/run-tokens-review.test.mjs (3, from the review)
Coverage: no coverage tool in this repo
Removed, skipped or quarantined: none. The setup of the AC-4 test changed after the proof had locked it, because ship on main now refuses an origin that is not on GitHub. Arun chose "Change the test" on a decision card (2026-12-31); what it checks is the same.

## Pre-review

Risk: medium, because it changes code files and touches no high-risk path
Open findings: 0
Look here first: scripts/tokens.mjs:51 (is "on the branch, or ran the CLI for it" the right test for a session of the work?), scripts/tokens.mjs:54 (whole turns count, so two pieces of work done in one turn each show all of it: acceptable?)
Lenses run: correctness, simplicity, tests, security by the pre-reviewer on the first version; its seven findings were then fixed or settled by the author
Revert: git revert of the merge commit; no data to back out
Checked mechanically: each finding has a test or a line in the spec; the six real runs were counted again after the fixes
Could not check: Windows, and a real forked session

## Not verified

- The plugin's own Build and Verify gates are not recorded as passed: a tap on a project decision card does not settle the test conflict in state.json, so it still shows AC-4 as open and `sdlc proof` refuses to run. The gate itself is green.
- The reviewer did not look again after the fixes; the author checked them.
- Windows: paths go through node:path, but no Windows machine ran it.
- The record format is Claude Code's own and undocumented (checked on 2.1.358). If it changes, the line says the tokens are not known, unless the change keeps the field names and alters their meaning.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp9VCu9kDVp3rEXZQfH
