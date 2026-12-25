<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB4QzWsUogXGnca3nqhZ2xXt)_

## Repro

Closes #155
Closes #122

Test: tests/hooks-find-the-repo.test.mjs, 10 tests, red on the base except the three that only keep what held before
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
From above, a file write is judged by the rules of the repo it lands in.

## Test results

Repro: tests/hooks-find-the-repo.test.mjs red on the base, green here
GATELINE
Removed, skipped or quarantined: none

## Pre-review

PREREVIEW

## Not verified

Windows: the null-base fix is read, not run.
A real cloud thread: the tests build its folder layout.
Above two repos, a hold is counted in both, so a reply that arrives inside only one leaves the other's count until the next reply from above.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8usCF9BaeC84HcQgK
