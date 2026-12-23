## Repro

Test: tests/thread-typed-verbs.test.mjs (all four tests) and tests/issue-62-rest.test.mjs "sdlc ship refuses while the change itself is not committed, so a PR never goes up with only its spec"
Steps: PR #118 (thread-typed-verbs) was raised with `sdlc ship` while the fix, its test and its changelog were uncommitted. Ship committed only specs/thread-typed-verbs/, so #118 merged with the spec and no code. A person's `sdlc intent` typed in a project thread is still not recorded on main (196adf4).
Report: found by reading #118's file list after it was reported as fixed (2026-12-20, project thread "Test autonomy with a .NET product catalog").

## Expected and actual

Expected: main records a person's sdlc line typed in a thread (what #118 describes), and ship never raises a PR whose change is not committed.
Actual: on 196adf4 the thread-typed-verbs tests fail (the hook has no change), and ship commits the spec folder alone and raises the PR.

## Root cause

scripts/sdlc.mjs ship stages only `specs/<feature>/` (git add -- folder) and trusts that the change itself was committed earlier. Nothing checked that, and a PR whose diff is only a spec passes every check because no code changed.
Trap: a step that commits part of the work and assumes the rest was committed (new: added to standards/traps.md).

## Fix

scripts/sdlc.mjs:609-613: ship refuses while anything outside the spec folder is uncommitted or untracked, and lists the files. The spec folder itself stays ship's to commit.
The thread-typed-verbs change from #118, now with its code: scripts/lib.mjs `personMessage`, scripts/hooks/user-prompt.mjs (reads the triggering message of a wake a person sent, records the line under their display name), commands/define.md, the test, the trap and the changelog fragment.
The hook file is committed by a person: an agent's shell command that names it is refused (guard: human-action), so its two hunks come as a patch, /mnt/project-files/autonomy-test/thread-typed-verbs.patch in the project, applied and pushed by Arun.

## Test results

Repro: tests/thread-typed-verbs.test.mjs 2 of 4 red on 196adf4 and green here; the ship test red before the ship change, green after (node --test tests/issue-62-rest.test.mjs: 5 passed)
Suite: 474 passed, 0 failed, 0 skipped (node --test "tests/*.test.mjs", with the hook change applied)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it changes code (scripts/sdlc.mjs, scripts/lib.mjs, scripts/hooks/user-prompt.mjs) and touches no high-risk path
Open findings: 0 (nits left open: F1)
Look here first: scripts/sdlc.mjs:609-613 (should ship commit the change itself instead of refusing? Refusing keeps what goes into the PR a deliberate commit); scripts/hooks/user-prompt.mjs:20-24 and :65 (the sender's display name becomes the approver in a thread)
Lenses run: self-review (small change)
Revert: git revert of the merge commit; no data to back out
Checked mechanically: checklist 1, 2, 3, 13, 16, 21, 22, 23 (two traps added), 24, 25, 26, 27; the proof passed against 196adf4; no secrets
Could not check: checklist 14 by a mutation re-run (the guard refuses shell steps that name the hook file)

## Not verified

The thread-typed-verbs fix on a live thread message: proven only on wakes built in tests.
CI on this PR before the hook change is pushed: until then, the thread-typed-verbs tests fail on the PR, because lib.mjs is committed and the hook is not.

<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB6AViMoPnsuPC2Gkj8Finft)_
