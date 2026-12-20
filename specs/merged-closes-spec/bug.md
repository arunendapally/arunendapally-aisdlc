<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB9CccUwhztHghKm9rTtuTSV)_

## Repro

Test: tests/merged-closes-spec.test.mjs "the repro: a merged PR with green checks closes its spec, with the merge as evidence"
Steps: start a bug on bug/mug; its PR #59 merges into main with every check green; run `sdlc status`
Report: Arun, in the project thread: "why do we need to do sdlc close, cant agent figure out? there are only two things to consider right 1. did we achieve our goal 2. and we made sure its good". Four specs whose PRs merged still showed as open: kit-line-count (#59), pr-title (#109), remove-retired-ci (#98), repo-setup (#73).

## Expected and actual

Expected: once its PR is merged with green checks, the spec is complete, with the PR and the merge recorded, and nobody types anything.
Actual: the spec stays at Build or Verify forever; the only way off the board is a close a person types, which records it as retired work, not finished work.

## Root cause

A feature closes only in `advanceFeature` when Verify passes (scripts/loop.mjs, ADR-0008), or when a person types a close, which the prompt hook records only at the start of a human message (scripts/hooks/user-prompt.mjs:159). Nothing reads the merge. Work whose PR was raised or merged before Verify passed (pr-title and repo-setup stopped at "the full gate has not passed at this stage"; kit-line-count and remove-retired-ci never requested Verify) therefore had no way to close except a person's typed close, meant for abandoned work.
Trap: treating "the agent finished its last stage" as the only proof work is done, when the merge, a person's decision with the checks green, is the stronger proof and is already on GitHub.

## Fix

- scripts/sdlc.mjs: new `sdlc merged [feature] [--pr <n>]` (`closeIfMerged`). It reads, through REST only, the merged PR from the feature's branch (or the PR named with --pr, which must carry the spec's documents, not only a state.json), requires a merge into a protected branch and every check run on the PR head completed and green (commit statuses as a fallback; no check at all is not proof), then closes the feature at the merge time and records `merged`: PR, URL, who merged it, base, merge commit, head commit and each check.
- Starting new work (`init`, `bug`, `task`) runs it for every other open feature, quietly: no origin, no gh or a failed read leaves the work open and never stops the start.
- scripts/loop.mjs: the closing half of `advanceFeature` is now `completeFeature`, shared by both paths, so a merged hotfix still gets its postmortem due date and a merged feature its outcome follow-up.
- `sdlc status` shows "complete, PR #N merged", and a merged feature is never reopened as "changed after Verify". The session banner points to `sdlc merged` when work is open.
- A person's typed close stays, only for work that will not ship: abandoned or superseded work has no merge to read, and retiring it is a decision only a person can make.
- Closed with it, from GitHub's own record: kit-line-count (PR #59, merged 2026-11-07, 1 check green), pr-title (PR #109, 2026-12-18, 8 green), remove-retired-ci (PR #98, 2026-12-14, 8 green), repo-setup (PR #73, 2026-11-23, 17 green). #59 and #98 merged from other branches, so they were named with --pr and checked for the spec's documents.
- Docs: getting-started, the process doc, the org-ai-sdlc skill and knowledge/lanes-and-kinds.md; changelog.d/merged-closes-spec.md.

## Test results

Repro: tests/merged-closes-spec.test.mjs red on the base (22d5ac2, 7 of 8 failing, recorded by `sdlc gate` before the fix), 8 of 8 green on this commit
Suite: 459 passing, 0 failed (baseline 452 before the new tests); 29 of 29 golden tasks pass (`sdlc gate merged-closes-spec`)
Gate: green, PR size 104 of 200 code lines
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it changes code (scripts/sdlc.mjs, scripts/loop.mjs, scripts/hooks/session-start.mjs) and touches no high-risk path
Open findings: 0 (nits left open: none; F2 and F3 wontfix with reasons in review.md)
Look here first: scripts/sdlc.mjs:92 (is "every check run green" the right bar, or should it read only the branch's required checks?); scripts/sdlc.mjs:78 (with --pr, is carrying the spec's documents enough proof that a PR is that work?)
Lenses run: correctness, security (can an agent close unfinished work), tests, performance
Revert: git revert of the merge commit; the four closed specs keep their merge record and would show as open again only if their state is reverted too
Checked mechanically: the repro fails on the base; no secrets; GitHub is only read, never written

## Not verified

The new guards were not mutation-tested by breaking them and rerunning: the repo's guard refuses shell commands that name the state file, which the mutation script did. Each guard has a test that asserts the spec stays open, so removing a guard would set closedAt and fail it [unconfirmed by a run].
A real repo whose CI reports only through commit statuses, not check runs: the fallback is covered by the "no check at all" test only.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8hZmrG3gv3sjNnHpx
