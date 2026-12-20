<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB6AViMoPnsuPC2Gkj8Finft)_

## Repro

Test: tests/thread-typed-verbs.test.mjs "a person's intent typed in a project thread is recorded, by the person who sent it" and "XML escapes in the thread message are read as the characters the person typed"
Steps: in a Claude project thread, start a light-lane feature (`sdlc init product-catalog-crud`); the person sends `sdlc intent product-catalog-crud change: ...; smallest: ...; drop if: ...` as their own message.
Report: found while testing autonomy on a .NET product catalog from a project thread (2026-12-20). The thread has no question tool, so the typed line was the only route, and it records nothing.

## Expected and actual

Expected: the intent is recorded under the person who sent it, and Define can be requested.
Actual: nothing is recorded; the feature can never leave Define from a thread (both repro tests red on a9d52dc, gate run "Repro recorded: the gate is red before the fix").

## Root cause

scripts/hooks/user-prompt.mjs matched `^sdlc <verb>` against the whole prompt. In a project thread the prompt is a `<wake>` whose person's message sits inside `<message trigger="true" ...>`, so the match never starts at "sdlc". `fromPerson` (scripts/lib.mjs) already knew who sent a wake, for the relay hold, but nothing read the message itself.
Trap: a check written for one input shape (a typed prompt) that a second host wraps differently (a thread wake).

## Fix

scripts/lib.mjs: new `personMessage(text)` returns the triggering message's text, XML-unescaped, and its author's display name.
scripts/hooks/user-prompt.mjs:20-24: when `fromPerson` says a person sent the wake, the command is matched against their message alone; `who` is their display name (line 65), else the git user name as before. Any other wake keeps the whole text, so relays, peers, agents and system wakes still record nothing.
commands/define.md: the intent step says how to give it in a thread.
Left alone: decision-card taps (they carry the card's text, not a typed line) and the hook's repo lookup by cwd.

## Test results

Repro: both tests red on a9d52dc, green on this commit (node --test tests/thread-typed-verbs.test.mjs: 4 passed)
Suite: 463 passed, 0 failed, 0 skipped (node --test "tests/*.test.mjs"; baseline 461 passing)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it changes code (scripts/hooks/user-prompt.mjs, scripts/lib.mjs) and touches no high-risk path
Open findings: 0 (nits left open: F1)
Look here first: scripts/lib.mjs:796 (personMessage reads the first message tag with trigger="true", the same tag fromPerson trusts: is any wake shape possible where they differ?); scripts/hooks/user-prompt.mjs:65 (the sender's display name becomes the approver: is that acceptable for repos that name gate owners?)
Lenses run: self-review (small change)
Revert: git revert of the merge commit; no data to back out
Checked mechanically: checklist 1, 2, 3, 13, 16, 21, 22, 23 (trap added to standards/traps.md), 24, 25, 26, 27; the repro fails on the base (sdlc proof passed against a9d52dc); no secrets
Could not check: checklist 14, the mutation re-run of the fromPerson guard (the shell step was refused by the guard; the relay, peer and agent test covers it by reasoning only)

## Not verified

A real thread message through a live hook: the synced plugin in this session is the released one, so the fix was proved on wakes built from the shape of this thread's own wakes, not on a live prompt.
The mutation re-run of the fromPerson check (checklist 14): the guard refused the shell step, so it was not run.
Whether a gateOwners entry matches the display name a thread gives (for example "Arun" against a git user name "Arun Endapally"): a repo that names owners may need the display name listed.
