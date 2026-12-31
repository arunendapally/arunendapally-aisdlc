<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB4QzWsUogXGnca3nqhZ2xXt)_

## Repro

Closes #138
Closes #139

Test: tests/proof-real-repos.test.mjs, 5 tests, all red on the base (8e521c8)
Steps: change a Python package installed with `pip install -e .` and prove its test; run vitest then pytest in one gate command; prove a test that is skipped on the branch
Report: issues #138 and #139, and the comment of 2026-12-14 17:45 on #89

## Expected and actual

Expected: an honest test of a changed Python package is proved. Actual: refused, because the base run imported this branch's package
Expected: `Tests 12 passed` then `5 passed in 0.10s` counts 17. Actual: 5
Expected: a skipped test proves nothing. Actual: "Proof passed"

## Root cause

scripts/loop.mjs `runIn` ran the tests in the base checkout but left Python's path alone, so the installed package, which points at this branch, was the one imported.
scripts/lib.mjs `passingCount` added up only lines shaped like the last summary.
scripts/loop.mjs `runProof` read exit code 0 on the branch as "the tests passed", and a run of nothing but skips exits 0.

## Fix

scripts/loop.mjs: in a Python project the folder the tests run in, and its `src`, come first on `PYTHONPATH`, in both runs. A criterion whose every test was skipped on the branch is refused with what to do.
scripts/lib.mjs: the summary lines of vitest, jest, pytest, node, mocha, dotnet and cargo are added up together. A repo's own `testCountPattern` works as before.

## Test results

Repro: tests/proof-real-repos.test.mjs red on the base (8e521c8), green here
Real pip 26.3, setuptools and pytest on Python 3.13, flat layout: the honest test is refused by the base and proved here; a test the change does not matter to is still refused; a skipped one is refused as skipped
Suite: 602 passed, 0 failed, 0 skipped, and the golden evals (sdlc gate proof-real-repos)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it changes code (scripts/loop.mjs, scripts/lib.mjs) that decides whether a test is proved and how many tests passed, and touches no high-risk path
Open findings: 0
Look here first: scripts/loop.mjs:93 (the tests' folder goes first on Python's path in both runs: is there a layout where that hides a real module?), scripts/lib.mjs:619 (the shapes of a summary line that are added up)
Lenses run: self-review (small change)
Revert: git revert of the merge commit; no data to back out. A baseline recorded in between may be higher than the old count
Checked mechanically: the 5 new tests are red on the base and green here; real pip, setuptools and pytest as above; lint clean; no new dependencies
Could not check: see Not verified

## Not verified

Poetry, uv and hatch installs, and a package with compiled parts: the base checkout lacks its built files, so its import fails there and reads as red.
Windows and macOS.
Without a per-test report, one skipped test beside others that ran is not noticed.
A real `src/` layout install: the test stands in for the installer's path file.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8usCF9BaeC84HcQgK
