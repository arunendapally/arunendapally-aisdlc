<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBTgU2VbUu6ZTAhqtshvKdrk)_

## Summary

A slice of a roadmap now starts only when one agent can finish it on its own: `sdlc init --capability` refuses one with no done-check, no files, no way to go live, or an estimate over about 100k tokens, and says what to fix. `sdlc status` shows the same problems for every slice placed now, before any starts.
Spec: specs/plan-slice-size/prd.md (R1 to R6). Closes #182

On a throwaway repo: a slice over 14 big files is refused ("needs about 200k tokens ... the limit is 100k"), one whose done-check is "it works" is refused, and a well-cut one starts.

- A "task" is read as a roadmap slice, because that is the unit with its own branch and PR. Tasks inside one feature's `tasks.md` are not checked.
- The size is an estimate from the files the plan names, never the agent's own guess. A repo changes the limit with `sliceTokens`.
- A roadmap written before this needs `Files` and `Done when` on each slice not started yet. Started work is not stopped.

## Test results

Suite: 699 passed, 0 failed, and the golden evals (sdlc gate plan-slice-size)
Proof: AC-1 to AC-6 fail on the base and pass here (sdlc proof plan-slice-size)
Changed tests: the roadmap lines in six older test files gained the two new fields; what those tests check is the same

## Pre-review

Risk: medium
Open findings: 0
Look here first: scripts/slices.mjs:9 (60k tokens for the work itself: right for your repos?), scripts/sdlc.mjs:457 (a slug on a roadmap must now be started with its capability)
Lenses run: correctness, simplicity, tests
Revert: git revert of the merge; no data to back out

## Not verified

- The estimate against real slices: 60k and 2.3 characters a token come from a few measured sessions, not from slices built under this check.
- The reviewer did not look again after its nine findings were fixed; the author checked them with tests.
- "Can merge in any order" is checked by what the slice says (`Goes live`). "after <slug>, because <reason>" is still allowed.
- The done-check is not run at the start, and two slices may name the same one.
- A mistyped file path counts as a new file. Submodules count as one big file, and files in another repo as new.
- Windows, on a real machine.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp9byCWqc8nJMFmFUZh
