<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBXaqAFaCLuv5UJ5Z2va6qXV)_

## Summary

Repos that use the plugin now find code problems when they build. `sdlc init-repo` gives a .NET repo a short `.globalconfig` of SDK analyzer rules, each with its reason, and a gate that fails on any finding before a test runs. Other stacks get the checks they already have: `lint` and `typecheck` scripts, Ruff, `go vet`. Each check is tried once at setup; one that does not pass stays out of the gate, with the reason shown. The feedback loop reports rules that stop two gate runs or more.
Spec: specs/lint-in-gates/prd.md (R1 to R6).

## Test results

Suite: 597 passed, 0 failed, and 29 of 29 golden evals (sdlc gate lint-in-gates on 520dbeb; later commits change only docs and the spec)
Real .NET 8 SDK, by hand: the product catalog gets the strict gate; a copy with planted bugs keeps `dotnet test` and is shown the first error; the strict gate stops that copy before any test runs
Proof: passed for AC-1 to AC-6 on the first version (6255088). Not repeated since, see Not verified.
Removed, skipped or quarantined: none. tests/lint-in-gates.test.mjs was changed after the proof had locked it, because the review showed its AC-3 and AC-5 were wrong. Arun accepted that on a decision card in the project thread (2026-12-25).

## Pre-review

Risk: medium, because it changes the gate that newly set up repos get, and touches no high-risk path
Open findings: 0 (nits left open: F10)
Look here first: scripts/checks.mjs:27 (is it right that a check which fails at setup is left out of the gate and only reported?), scripts/feedback.mjs:32 (are these the only rule names that may leave a repo?)
Lenses run: correctness, simplicity, tests, privacy of the feedback loop
Revert: git revert of the merge commit; no data to back out. Repos set up in between keep their gate and rules file
Checked mechanically: the reviewer re-ran the reproduction of F1 to F8 against 520dbeb and each is fixed; putting the old harnessFiles line back fails its new test; F9 was settled afterwards by stating the limit in the PRD and docs
Could not check: Windows shells, .NET SDKs newer than 8.0.134, the five-minute timeout, a VB repo

## Not verified

- The plugin's own Verify step is not recorded as passed: the proof refuses a test changed after its lock until a person settles the conflict through the plugin, and a tap in a project thread is not recorded there. The conflict on AC-3 still shows as open in state.json.
- Windows, and .NET 9 and 10: a newer SDK can add rules to the categories switched on, which could turn an unchanged repo red.
- Real Go and TypeScript repos: the checks chosen for them are tested, the tools were not run.
- A full unattended catalog run with this gate: that is the next run's job.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWpAAATNB6cobmnmos1C
