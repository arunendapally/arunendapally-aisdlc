## Repro

Test: tests/branch-convention.test.mjs (6 tests), red on ddbfd7d, green here (sdlc proof branch-convention)
Steps: on main, `sdlc bug fix-total`; on a branch you made, `sdlc init saved-items`; `sdlc task bump --ticket ABC-123`.
Report: Arun in the project thread: "devs work with git branches, claude worktrees are very specific, depending on fix feature etc, we should have branch convention".

## Expected and actual

Expected: a conventional branch (feature/, bugfix/, chore/, hotfix/, with the ticket id when given) that the dev ends up on; a branch the dev already made is used; the repo can set its own pattern.
Actual: `sdlc bug` on main recorded `bug/fix-total` but left you on main, so the next `sdlc gate` refused with "switch first" to a branch that did not exist; on your own branch it still recorded `bug/<slug>` and refused the same way; names were lane names (bug/, task/) with no ticket and no way to change them. Only `sdlc worktree` made a usable branch.

## Root cause

scripts/lib.mjs createFeature() derived the branch from `LANES[lane].branch` (fixed bug/, task/, hotfix/, else feature/) and never looked at the branch checked out or created it; only worktree() ran `git worktree add -b`.
Trap: state that names a branch nobody created.

## Fix

scripts/lib.mjs: `branchNames` in the config (default `feature/{ticket}-{slug}`, `bugfix/...`, `chore/...`, `hotfix/...`; a repo overrides per lane) and `branchName()`, which drops `{ticket}` and its separator when there is no ticket. scripts/sdlc.mjs: `init`, `bug` and `task` keep the branch checked out when it is the dev's own (not protected, no other work on it); otherwise they take the convention and `git switch` to it (creating it). `--ticket <id>` (or `--issue <n>`) fills `{ticket}`. `worktree` uses the same name. The hotfix declaration names the branch from the convention. Work already started keeps the branch in its state. Docs: getting-started step 1, coming-from-scrum, the bug, task and hotfix commands, the repo rules template. Three tests and one golden task that switched branches by hand after start now rely on start doing it.

## Test results

Repro: tests/branch-convention.test.mjs red on ddbfd7d, green on this commit (sdlc proof)
Suite: 431 passed, 0 failed; golden evals 29 of 29 (sdlc gate branch-convention)
Changed expectations: tests/issue-62-rest.test.mjs (bugfix/, chore/ names), tests/issue-62.test.mjs and tests/gate-runtime.test.mjs (no manual switch), evals/golden/02-bug-needs-repro.json (no manual checkout)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it changes code (scripts/sdlc.mjs, scripts/lib.mjs, the prompt hook) and touches no high-risk path
Open findings: 0
Look here first: scripts/sdlc.mjs startBranch(): adopting the checked-out branch when it is not protected, is that right for a dev who runs a bug while on an unrelated branch of theirs with no feature recorded? scripts/lib.mjs DEFAULT_CONFIG.branchNames: are bugfix/ and chore/ the defaults you want, or fix/?
Lenses run: tech-lead self-review against standards/code-review-checklist.md
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the full suite and golden evals; the repro fails on the base; no secrets
Could not check: Windows and PowerShell runs of git switch

## Not verified

`git switch` with uncommitted changes that conflict with the new branch: it fails and the message says to switch by hand; not tested.
Run on Linux only.

---

<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB2Nc3f1v3sMX5oAyixzTV69)_

🤖 Generated with [Claude Code](https://claude.com/claude-code)
