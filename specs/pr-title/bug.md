<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBBm8Kssu4hLmSGCPWwkmkT4)_

## Repro

Test: tests/pr-title.test.mjs "a PR title is the first sentence of the Fix, cut to a short line at a word" and "one-line markers above the first heading reach the PR body; the template guidance does not"
Steps: `sdlc pr` on a bug whose Fix opens with a long paragraph, and whose bug.md starts with attribution lines
Report: review problem 12 (https://claude.ai/artifact/PbmifQMAeRYVAPVCR3yjyk) and Scrum/SAFe critic items 6 and 7 (https://claude.ai/artifact/NkNmCu6pRRUY4eXJcpJjYq); PR 106's and PR 107's titles ran to the 200-character cut

## Expected and actual

Expected: a title of at most 72 characters, ending at a word; the attribution lines first in the PR body
Actual: the title was the whole first line of the Fix (up to 200 characters); everything above the first heading was dropped, so the attribution never reached the PR

## Root cause

scripts/sdlc.mjs `pr()` took the first line of Summary, Fix or Change as the title, assuming it is a short sentence, and sliced the body from the first "## " heading, assuming nothing above it is meant for the reader.
Trap: a document written for one reader (the gate) reused as text for another (a PR list) without shaping it for them.

## Fix

scripts/sdlc.mjs `pr()`: the title is the first sentence, without its full stop, cut at a word to 72 characters with "…"; one-line HTML comments and text lines above the first heading lead the body, while multi-line comments (the template guidance) and a "# " title line are still left out. tests/sdlc-pr-rest.test.mjs expects the title without its full stop. Changelog: changelog.d/pr-title.md.

## Test results

Repro: both tests in tests/pr-title.test.mjs red on the base (0036ca5, "sdlc gate pr-title" recorded the red run), green on this commit
Suite: 433 passed, 0 failed (sdlc gate pr-title; baseline 431 on main); golden evals 29/29
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because scripts/sdlc.mjs is code that opens every PR
Open findings: 0
Look here first: scripts/sdlc.mjs `pr()` markers line (is keeping every non-heading text line above the first heading right, or should it keep only comments and lines starting "_"?)
Lenses run: correctness, tests
Revert: git revert of the merge commit; no data to back out
Checked mechanically: npm test, npm run eval
Could not check: how GitHub renders "…" in the PR list (expected fine; UTF-8 title)

## Not verified

A real PR opened with the new title: the tests use a stand-in gh. This PR itself was opened through the same REST call by hand.
