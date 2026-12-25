<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBY85MwACvQxvmaZR23XeRQu)_

## Summary

Small features take less time, cost and reading. A light-lane feature starts from short templates, is told every step to the raised PR at once, and needs an approach but no task list. Sections left out of the PRD are one warning, not eight. Spec: `specs/short-light-path/prd.md`.

The same small feature, built by the same model, before and after. Every run passed all 9 hidden checks.

| Average per run | Before | After |
|---|---|---|
| Agent reviews itself | 1.8 min, $0.47 (2 runs) | 1.3 min, $0.29 (3 runs) |
| Separate reviewer runs | 3.0 min, $0.91 (3 runs) | 2.1 min, $0.57 (3 runs) |
| Words in the PR | 463 (5 runs) | 226 (6 runs) |

Plain Claude Code took 0.6 min and $0.15 on it.

Choices to change here if you disagree:
- The separate reviewer still runs from 30 code lines. It adds about half the cost, and it found a real test gap in the measured runs.
- A short PRD has no security section, so a requirement that mentions sign-in, payments or personal data now warns that it may need the full lane.

## Test results

Suite: 628 passed on the last full gate, before main was merged in again; `sdlc ship` ran it once more before this PR opened
Proof: AC-1 to AC-5 fail on the base and pass here (sdlc proof)
Changed tests: two older tests now start a full-lane feature, one reads the single warning, one no longer counts the template's sample criterion

## Pre-review

Risk: medium
Open findings: 0
Look here first: scripts/lib.mjs:36 (is an approach with no task list enough for Build?), scripts/loop.mjs:418 (is the printed path the one you want agents to follow?)
Lenses run: correctness, simplicity, tests (six findings, all fixed)
Revert: git revert of the merge; no data to back out

## Not verified

- The reviewer did not look again at the fixes to its own findings; they have tests.
- One small feature in one small Node repo was measured, with a stand-in for GitHub. Larger work may gain less.
- Bugs and tasks keep their documents, so they are not faster.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp7LduJxrZJBrFNEqZy
