<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB4QzWsUogXGnca3nqhZ2xXt)_

## Summary

The agents' documents now say to run the test proof after the pre-review, and that the spec of merged work is history.

## Change

commands/verify.md: review is step 3 and the proof step 5, just before `sdlc ship`
standards/agent-contract.md and its copy in templates/repo: the same order, and a rule that a spec is current only while its work is open
templates/repo/.claude/rules/ai-sdlc.md, skills/org-ai-sdlc/SKILL.md, docs/org-ai-sdlc-process.md: one sentence each to match

## Why

Closes #163: a passing proof locks the test files, so proving before the review locked a test the review then found wrong.
Closes #119: already fixed on main. `sdlc ship` refuses while a file outside the spec folder is uncommitted (scripts/sdlc.mjs:710).
Closes #120: already fixed on main. The file-list stop point is in standards/agent-contract.md:20.
Closes #121: already fixed on main. Adding, diffing and committing the prompt hook's file were each put to the guard on 8e521c8 and allowed.
Closes #123: already fixed on main. The stop hook names code changed with no open spec (tests/no-spec-code.test.mjs).
Agents read specs of merged work as if they said how the system behaves now; the code and its tests do.

## Behaviour change

None, because only documents changed: no script and no test is in the diff. `sdlc proof` and `sdlc request` accept either order, as before.

## Test results

Suite: 602 passed, 0 failed, 0 skipped, and the golden evals (sdlc gate proof-after-review)
Removed, skipped or quarantined: none

## Pre-review

Risk: low, because every changed file is a document
Open findings: 0
Look here first: standards/agent-contract.md:9 (is "never change code to match a merged spec" the rule you want?)
Lenses run: self-review (small change)
Revert: git revert of the merge commit; no data to back out
Checked mechanically: standards/agent-contract.md and its copy in templates/repo are identical; no script changed
Could not check: see Not verified

## Not verified

Whether agents follow the new order: no agent eval was run for it.
This repo's own .claude/rules/ai-sdlc.md does not have the new sentence, because a change there waits for a person.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8usCF9BaeC84HcQgK
