<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB4QzWsUogXGnca3nqhZ2xXt)_

## Repro

Closes #155
Closes #122

Test: tests/hooks-find-the-repo.test.mjs, 11 tests; those that show new behaviour are red on the base, the others keep what held before
Steps: start a session in the folder above a clone, get a command refused twice inside the clone, reply from above
Report: issue #155, and the Windows and worktree comments on #89

## Expected and actual

Expected: the person's reply releases the hold. Actual: the session stays held, and cannot even post to its thread to say so
Expected: above the clone, a request is kept and a pause holds. Actual: both are recorded in a folder no repo reads
Expected: a pause set in the main checkout holds in its worktrees. Actual: it does not

## Root cause

Each hook took the repo from its own working directory (`root(cwd)`), and a cloud session moves between the clone and the folder above it. Above the clone that is no repo, so holds, requests and flags went to different files.
PAUSED, BUDGET_FROZEN and AUTONOMY are never committed, so a worktree never sees the main checkout's.
scripts/hooks/pre-tool.mjs `whereIs` passed a null base to `path.resolve`, which throws on Windows.

## Fix

scripts/lib.mjs `sessionRepos`: above its clones a session works in the ai-sdlc repos one level down. The five hooks use it. #122 asked for intent from a project thread: requests are kept since 0.13.0, and now from above the clone too.
A held session may still post, ask and update its checklist in its own project thread, and nothing else.
Repo-wide flags are read from the main checkout too. Above several repos a pause covers all, and a line meant for one records nothing and says so.
scripts/hooks/stop.mjs fetches origin's main branch (10 s cap) before it says code has no open spec.
A file write is judged by every repo around the file, so one from above, or into a worktree inside the repo, meets the same rules.

## Test results

Repro: tests/hooks-find-the-repo.test.mjs red on the base, green here
Suite: 613 passed, 0 failed, 0 skipped, and the golden evals (sdlc gate hooks-find-the-repo)
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because it changes the guard hook, the kill switch and where autonomy is read
Open findings: 0
Look here first: scripts/hooks/pre-tool.mjs:182 (every repo around a file must allow the write: is that the rule you want?), scripts/hooks/pre-tool.mjs:106 (a held session may post in its own project thread), scripts/lib.mjs:366 (one grant or pause covers every worktree of the repo)
Lenses run: correctness, security and tests, by the pre-reviewer in three rounds. The last round's four findings were fixed after it, and its own probe script was run again on the fix
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the reviewer's probes on the base and on this commit; lint clean; no new dependencies
Could not check: see Not verified

## Not verified

The store of refusals can still be damaged by mkdir, chmod or a second cd, as before this change.
Windows: the null-base fix is read, not run.
A real cloud thread: the tests build its folder layout.
Above two repos, a hold is counted in both, so a reply that arrives inside only one leaves the other's count until the next reply from above.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8usCF9BaeC84HcQgK
