<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBEwgSbApjEFd2Czt4UQ9QVk)_

## Repro

Test: tests/gate-measures.test.mjs and tests/ship-and-worktree.test.mjs (24 tests)
Steps: a critic team of two agents drove the CLI in throwaway repos as a new user and as a careless agent, on da365ed. It broke 11 things; each has a test here.
Report: Arun asked for a "software factory" on 2026-12-23: a critic team that breaks the plugin, two teams that fix it, and a retest before the PR. This PR is the gates and commands half. The guards half follows. Also closes the open half of #119, and #133.

## Expected and actual

A gate passed when it should not have:

- Expected: Verify refuses code the gate never ran on. Actual: gate green, break the code, commit, `sdlc request` passes.
- Expected: `sdlc ship` checks what was committed after Verify. Actual: 900 more lines and a new dependency went into the PR unchecked.
- Expected: the test proof fails when the runner never started, or on a base the agent picked. Actual: both passed.
- Expected: `sdlc ship` refuses a branch that changes only its own spec (#119). Actual: the PR was raised.

Normal work was stopped, or lost:

- Expected: the plugin works on any default branch. Actual: a `master` repo could not raise a PR, and on any other name every size, risk and migration check saw an empty change ("0 of 200" for 900 lines).
- Expected: `sdlc worktree` passes on its flags. Actual: `--caused-by`, `--kind data`, `--capability` and `--request` were dropped without a word.
- Expected: `sdlc ship` after a review fix updates the open PR. Actual: exit 1, "already exists"; with no `gh`, a stack trace.
- Expected: a green suite is green. Actual: over 1 MB of output was recorded as RED, and in a monorepo only the last package's tests counted.
- Expected: a file called `résumé.md` is a file. Actual: `gate` and `review` crashed on it, and a `DROP TABLE` migration with an accented name was missed.
- Expected: `sdlc status` shows work opened with `sdlc worktree`. Actual: "No features in flight".
- Expected: a docs PR with a picture is low risk (#133). Actual: medium.

## Root cause

The gates trusted what they were handed. Nothing compared the recorded run with the code in front of it, git's empty answer (no base, output too long, a quoted name) read as "no change", and the default branch was assumed to be called main.
Trap: an empty answer from a tool read as "nothing there" instead of "could not tell".

## Fix

Gates now measure the code, base and tests they claim to, and say so when they cannot.

- scripts/lib.mjs: `baseRef` is the one answer to which branch work goes to (origin's default, then the protected branches), for the diff and the PR. `codeTree` hashes content, so committing the same code keeps its id. `git()` returns names unquoted. `passingCount` adds up a monorepo's packages.
- scripts/sdlc.mjs: `request` refuses a run made on other code. `ship` goes back through Verify when code changed, refuses a branch with no change, and updates the PR that is open. `worktree` passes every flag and undoes a refused start. `status` lists the other worktrees.
- scripts/loop.mjs: the proof counts only against the real base, and tells a runner that did not start from a failing test.

After the upgrade, work already in Build or Verify must run `sdlc gate` once more.

## Test results

Repro: both new test files red on the base (da365ed), green here (sdlc proof gates-that-lie)
Suite: 529 passed, 0 failed, 0 skipped (505 on da365ed)
Golden evals: 29 of 29
Critic's own probes: 56 of 56 pass; 29 of them failed on da365ed, and 8 more on the first version of this fix (run before the last two edits, which only reword two refusals)
Existing tests changed: one setup line, a gate run before the request that should pass, in tests/failures.test.mjs ("lesson owed"), tests/lanes.test.mjs ("PR size") and tests/quality.test.mjs ("AC-10"). They changed code after a green gate, which is what is now refused. No assertion changed.
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because every gate goes through these lines, though no file is on a high-risk path
Open findings: 0
Look here first: scripts/loop.mjs:126 (a Python repo that installs itself with `pip install -e` into .venv now has honest proofs refused, where every proof passed unchecked before: is a clear message enough for now?), scripts/sdlc.mjs:164 (every gate command stops when the base cannot be measured, and origin's default always wins: is that right for a team whose default is main but whose work goes to develop?)
Lenses run: correctness, tests, usability, by the critic agent that broke the code; three rounds, the second sent back with 3 majors the first fix caused
Revert: git revert of the merge commit; the only stored data is the code id in state.json, and an old plugin just asks for a new gate run
Checked mechanically: the runner's folder survives a proof (.venv and node_modules compared before and after), a refused `sdlc worktree` never removes work that was there before, a hanging remote holds the gate 21 s (41 s before)
Could not check: Windows, macOS, real GitHub

## QA verdict

Pass, by the critic agent on 2026-12-24: bug, task and light lanes ran from start to a raised PR (against a stand-in `gh`) with no extra step, from normal, shallow and single-branch clones.

## Security results

No new input reaches a shell: git still runs without one, and the runner paths come from the repo's own `proofCommand`. `sdlc ship`, `gate`, `pr` and `worktree` now ask origin for its default branch, with prompts off and a 20 s cap.

## Not verified

Windows, macOS, and real GitHub, dotnet, vitest, turbo and uv: `gh` and most runner output were stand-ins; jest and pytest were real.
Two kinds of runner in one gate command (vitest then pytest): only the last kind is counted, as before.
The `Risk: low` line of the pull request template still lists only text files: it has a copy under .github, which this lane may not change.
The CodeQL scan was not run here before the push.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8Bp7rhZNPT78G2kcj
