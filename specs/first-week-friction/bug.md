<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB2Nc3f1v3sMX5oAyixzTV69)_

## Repro

Test: tests/first-week-friction.test.mjs (4 tests), red on 8b9dbd8, green here (sdlc proof first-week-friction)
Steps: as a Scrum developer new to the plugin, in a fresh repo: `sdlc init-repo`, `sdlc worktree bug fix-rounding`, then `git add -A` in the main checkout; then a light feature through `request`, and `sdlc pr` on a bug.md with an empty section.
Report: Arun asked for a critic's pass on where users coming from SAFe and Scrum would hate the plugin (project thread above).

## Expected and actual

Expected: worktrees stay out of git status; init-repo says to commit the kit; everyday CLI lines speak plainly; a PR body never shows a bare heading; templates describe the gates as they work now.
Actual: `git add -A` in the main checkout staged `.claude/worktrees/fix-rounding` as an embedded repo; init-repo left 12 files untracked with no word that worktrees start without them; `request` printed "passed on checks (autonomy granted by the PR review)" and status "(ADR-0010)"; `sdlc pr` turned empty sections into bare headings; bug.md and task.md said "asked with sdlc ask" and "tasks.md Budget" (no tasks.md in those lanes) and "the gate refuses" an empty section, which it only warns about.

## Root cause

scripts/sdlc.mjs worktree() puts worktrees under `.claude/worktrees/` inside the repo and never ignores them. init-repo's output listed files but no next step. The auto-gate message printed the audit record (`checks: autonomy granted by ...`) as the user message. pr() stripped comments and kept every heading whatever its body. The templates' header comments were not updated when ADR-0009 (bug and task evidence warns) and ADR-0010 (PR review is the gate) landed.
Trap: a record written for the audit log reused as the line a person reads.

## Fix

worktree() adds `/.claude/worktrees/` once to the repo's local `.git/info/exclude` (no tracked file changes). init-repo says to commit the kit before the first worktree. The pass line reads "(a person decides at the PR review)"; status, the Intent refusal and the refusal footer drop ADR numbers and "autonomy". pr() writes "_Not filled in._" under an empty section and names them on screen. Template headers say how each gate works now and give the real line limits. New docs/coming-from-scrum.md maps stories, acceptance criteria, DoD, spikes, PI planning, stand-up and WIP limits onto the plugin, linked from README and getting-started. What gets stored in state.json and the audit log is unchanged.

## Test results

Repro: tests/first-week-friction.test.mjs red on 8b9dbd8, green on this commit (sdlc proof)
Suite: 425 passed, 0 failed (baseline 421 before the new tests; sdlc gate first-week-friction)
Changed expectations: tests/pr-is-the-gate.test.mjs and tests/smooth.test.mjs now expect the plain wording
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it changes code (scripts/sdlc.mjs) and touches no high-risk path
Open findings: 0
Look here first: scripts/sdlc.mjs worktree(): writing .git/info/exclude in the common git dir, is that acceptable in every repo layout (bare clone with worktrees)? scripts/sdlc.mjs pr(): is "_Not filled in._" in the PR body better than refusing to open the PR?
Lenses run: tech-lead self-review (small change), against standards/code-review-checklist.md
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the full suite; the repro fails on the base; no secrets
Could not check: Windows paths for .git/info/exclude (git returns an absolute path; not run on Windows)

## Not verified

The worktree exclude on Windows and in a repo whose git dir is a file (submodule): only tested on Linux with a normal repo.
The Scrum mapping page was not read by a Scrum team; it is one critic's reading.
