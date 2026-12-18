<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBBm8Kssu4hLmSGCPWwkmkT4)_

## Repro

Test: tests/relay-hold.test.mjs "a relay, a system wake, a GitHub event or another agent's message does not release a held session"
Steps: hold a session (two refusals on one guard), then send it a coordinator relay or a wake with no person's message
Report: review problem 7 (https://claude.ai/artifact/PbmifQMAeRYVAPVCR3yjyk), open since 2026-12-13

## Expected and actual

Expected: the session stays held to reading until a person writes
Actual: any prompt cleared the hold, including a coordinator relay, a thread-computer-status wake and a GitHub CI event

## Root cause

scripts/hooks/user-prompt.mjs cleared the denial count on every prompt, assuming a prompt is what a person typed. In a Claude project, relays and system or GitHub wakes are prompts too; only `<agent-message>` was excluded.
Trap: "a prompt is a person" stopped being true once sessions receive events and other agents' messages as prompts.

## Fix

scripts/lib.mjs `fromPerson(text)`: plain text counts as a person; `<agent-message>`, `<coordinator-relay>`, `<relay>` and `<task-notification>` do not; a `<wake>` counts only when its message with trigger="true" has from="human" and trust="principal". scripts/hooks/user-prompt.mjs clears the denial count only when `fromPerson` is true. How verbs are recorded is unchanged. knowledge/guardrail-hooks.md and changelog.d/relay-hold.md say so.

## Test results

Repro: tests/relay-hold.test.mjs red on the base (0036ca5, recorded by sdlc gate relay-hold), green on this commit
Suite: 434 passed, 0 failed (sdlc gate relay-hold; baseline 431 on main); golden evals 29/29
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because scripts/hooks/user-prompt.mjs is a hook every prompt runs through
Open findings: 0
Look here first: scripts/lib.mjs `fromPerson` (is plain text that is not a tag the right default? A terminal user types plain text; the cost of a wrong "yes" is a hold lifted early, the cost of a wrong "no" is a person stuck until they type again)
Lenses run: correctness, security (who may lift a hold), tests
Revert: git revert of the merge commit; no data to back out
Checked mechanically: npm test, npm run eval
Could not check: the exact envelope a real project relay produces in the hook's input; the shapes are taken from this thread's own wakes

## Not verified

A real held session in a Claude project: only the hook tests ran. The wake format may change on the platform side; a new envelope that starts with an unknown tag counts as a person.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
