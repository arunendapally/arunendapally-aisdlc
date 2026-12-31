<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBY85MwACvQxvmaZR23XeRQu)_

## Summary

Bugs and tasks take less reading, time and cost. They start from short documents and are told every step to the raised PR, as small features are since #172. Spec: `specs/short-bug-task-path/prd.md`.

The same bug and settings task, built by the same model, 3 runs each before and after. Every run passed all hidden checks.

| Average per run | Before | After |
|---|---|---|
| Bug | 1.4 min, $0.31, 446 words in the PR | 1.0 min, $0.23, 252 words |
| Settings task | 1.2 min, $0.29, 348 words in the PR | 1.1 min, $0.23, 214 words |

Choices to change here if you disagree:
- The bug proof still only warns when it is missing, and tasks still have none. Their steps say to see a new test fail without the change.
- A task keeps `## Summary` beside `## Change`, because the PR check already copied into repos asks for it.

## Test results

Suite: the full gate is green on this commit (sdlc ship)
Proof: AC-1 to AC-3 fail on the base and pass here (sdlc proof)
Removed: "a bug keeps its full documents", which this change reverses; a hotfix case replaces it

## Pre-review

Risk: medium
Open findings: 0
Look here first: scripts/loop.mjs:421 (are these the steps you want agents to follow?)
Lenses run: correctness, simplicity, tests (five findings, all fixed)
Revert: git revert of the merge; no data to back out

## Not verified

- The reviewer read the code only: the guard refused its scratch walk of the steps. The measured runs did walk them, with a proof command set. Without one, only the unit test covers it.
- The reviewer did not look again at the fixes to its findings.
- One bug and one settings change in one small Node repo, with a stand-in for GitHub.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp7LduJxrZJBrFNEqZy
