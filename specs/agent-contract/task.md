<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB8aSNffmqB27agsKwZQJt7U)_

## Summary

Add `standards/agent-contract.md`: an "autonomous spec-driven development contract" Arun found, rewritten so every line maps to a gate, command or file this plugin already has, plus two new ratchets (coverage floor, guards from failures).

## Change

- standards/agent-contract.md, templates/repo/standards/agent-contract.md: new. Goal is the spec, where to stop (a table of the process's own stop points), what good looks like, turning a failure class into a guard and a trap, and done as a raised PR with the PR body as the proof summary.
- standards/code-review-checklist.md (and its template copy): new section H, item 27: no floor went down (coverage threshold, lint or type strictness, a guard test).
- standards/README.md (and copy): lists the contract.
- skills/org-ai-sdlc/templates/pr.md and its two copies (the kit's and this repo's PR template): two example lines under `## Test results` (Coverage, Guards added).
- commands/build.md, commands/verify.md, skills/org-ai-sdlc/SKILL.md: one pointer each to the contract.

## Why

Arun asked to fold the contract into the process (project thread, 2026-12-20). As written it conflicted with the plugin in five places: "loop until all conditions are met" has no cap (ours: 3 failed checks, then escalate, ADR-0004); "STOP and ask the human" on any ambiguity bypasses the product-owner and architect agents, the conflict and change-request paths; "refactor for DRY and performance" contradicts checklist item 22 (no drive-by refactors); a lint rule for every failure would grow the diff past the lane limit and turn unrelated code red; and the spec path `specs/<feature>.md` is not ours. Its two real gaps, a coverage ratchet and turning in-build failures into guards, are added here using the repo's own coverage tool inside `gateCommand` and the existing traps format, so no plugin code changes.

## Behaviour change

None, because only Markdown changed: no script, hook or check reads the new file or the new checklist item, and the gate result is unchanged (451 passing, baseline 451).

## Test results

Suite: 451 passed, 0 failed (baseline 451), `sdlc gate agent-contract` on this commit
Template copies: standards/ and templates/repo/standards/ identical (`diff -r`); pr.md equals both PR templates (tests/review.test.mjs)
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because .github/pull_request_template.md is on a high-risk path, though every changed file is Markdown
Open findings: 0
Look here first: standards/agent-contract.md:25 (is the coverage floor right as the repo tool's threshold inside gateCommand, set once by a person and raised by agents, rather than a plugin-measured ratchet?); standards/agent-contract.md:33 (is "a class a tool could catch" the right bar for adding a guard, so agents do not add a lint rule per typo?)
Lenses run: self-review (small change)
Revert: git revert of the merge commit; no data to back out
Checked mechanically: gate green; template copies identical; no em dashes (banned text check in the gate)
Could not check: how agents follow the contract in a real product repo; no agent eval covers it

## Not verified

- No agent eval exercises the contract, so whether agents raise the coverage threshold or add guards in practice is unproven.
- Repos initialised before this change get `standards/agent-contract.md` only when they copy the kit's standards again; not checked how `sdlc init-repo` treats an existing standards folder.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWpA9cDdtWjjXGvruHvA
