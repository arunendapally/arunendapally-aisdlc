<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBBm8Kssu4hLmSGCPWwkmkT4)_

## Summary

Two lanes: light and full. Bug, task and hotfix are now kinds of the light lane; each keeps its one document, starts at Build, and keeps its line limit, review deadline and branch prefix. People see "light lane (bug)", and a PR gets `lane:light` plus `kind:bug` labels.
Spec: specs/two-lanes/prd.md (R1 to R5), Arun's choice on 2026-12-18. Not in this PR: slimming the agents, and the lighter light-lane PRD (PR 108).

## Test results

Suite: 434 passed, 0 failed, 0 skipped (sdlc gate two-lanes; baseline 431 on main)
Golden evals: 29/29 pass (npm run eval); 03-bug-stays-small and 04-hotfix-is-human-declared now expect the light lane with its kind
Proof: AC-1 to AC-5 fail on the base (0036ca5) and pass here (sdlc proof two-lanes); see F1 for AC-3
Changed tests, wording or lane value only: cli-edges, lanes, smooth, sdlc-pr-rest
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because every lane check in scripts/sdlc.mjs, the hooks and the kit's PR size check now read the lane through `shapeOf`
Open findings: 0 (nits left open: none; F1 wontfix)
Look here first: scripts/lib.mjs `shapeOf` and `createFeature` (is storing the kind first in `kinds` the right home?); templates/repo/.github/scripts/check-pr-size.mjs (a `kind:` label now wins over `lane:` for the limit)
Lenses run: correctness, compatibility with work from before 0.13.0, tests
Revert: git revert of the merge commit; state written by 0.13.0 (lane light plus a kind) would then read as a light feature, so revert before such work is started
Checked mechanically: npm test, npm run eval, grep for every `.lane` read in scripts/ and the kit
Could not check: a real repo with work from before 0.13.0 in flight

## Not verified

Repos with their own `maxPrLines`, `reviewSlaHours` or `branchNames` for bug, task or hotfix: the keys are still read by kind, but no such repo was tried.
A person moving a bug to the full lane keeps "bug" in its kinds; it then reads as full work, as it did before.
The CI kit in a product repo: only its unit tests ran.

## Definition of done

- [x] Pre-review has no open findings
- [x] Not verified is honest
- [x] Work committed on the feature branch

🤖 Generated with [Claude Code](https://claude.com/claude-code)
