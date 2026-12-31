<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB4QzWsUogXGnca3nqhZ2xXt)_

## Repro

For issue #89, which stays open for its smaller items.
Closes #168

Test: tests/friction-89.test.mjs (3 tests) and the #168 test in tests/ship-and-worktree.test.mjs, all red on the base
Steps: add a down migration that drops the column its up migration adds, in the light lane; read an outcome that has no data yet; ship from a clone whose origin is a folder; prove a test, then check the file out with CRLF line endings
Report: issues #89 and #168

## Expected and actual

Expected: a backout file is not a destructive change. Actual: it moves the work to the full lane
Expected: an outcome with nothing to read gets a new date. Actual: it can only be closed as met, missed or breach
Expected: a proved test that only got other line endings has not changed. Actual: "changed after the proof", with no diff in git
Expected: with an origin that is not on GitHub, ship says so before it does anything. Actual: it reads the folder's path as a GitHub repo, runs the gate, pushes, and then fails

## Root cause

scripts/lib.mjs `destructiveMigrations` judged every changed SQL file, the backouts included.
scripts/sdlc.mjs `outcome` knew only the three verdicts.
scripts/sdlc.mjs `githubRepo` took the last two parts of any origin as owner and repo.
scripts/loop.mjs hashed a test file's bytes, line endings included.

## Fix

scripts/lib.mjs: files named or foldered as down migrations are left out. A name that ends in _down counts only beside its up file. An up migration that drops data still counts.
scripts/sdlc.mjs: `sdlc outcome <feature> extend <YYYY-MM-DD> <why>` moves the date and keeps the old one and the reason.
scripts/sdlc.mjs: `githubRepo` ignores folders and file: origins; `pr` stops before its push and `ship` before its gate, with the reason.
scripts/loop.mjs: the test lock leaves line endings out, and still matches a lock recorded before this.

## Test results

Repro: tests/friction-89.test.mjs and tests/ship-and-worktree.test.mjs red on the base, green here
Suite: 636 passed, 0 failed, 0 skipped, and the golden evals (sdlc gate friction-89)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium
Open findings: 0
Look here first: scripts/lib.mjs:93 (which SQL files count as backouts), scripts/loop.mjs `isProved` (what the test lock forgives)
Lenses run: correctness, tests and simplicity, by the pre-reviewer in one round; both findings were fixed after it, each with a test
Revert: git revert of the merge commit; no data to back out
Checked mechanically: lint clean, no new dependencies, throwaway repos run by the reviewer
Could not check: see Not verified

## Not verified

Migration tools that keep up and down in one file: such a file is judged whole, as before.
Git's own CRLF checkout on Windows: the test writes the file with CRLF instead.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8usCF9BaeC84HcQgK
