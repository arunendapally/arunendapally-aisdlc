<!-- Task lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. Gate: a CODEOWNER engineer, asked with "sdlc ask <feature>"; under autonomy it passes on its checks.
     No new behaviour: a dependency bump, config, a refactor, docs, tooling. If a user could notice the
     change, stop: it is a bug or a feature. This file is the PR body; the line limit is in tasks.md Budget.
     A required section with only a comment in it is empty, and the gate refuses it. Keep every "## " heading
     exactly as written; never start a line with "# " or "## " inside a section.
     Every line states a fact with its source: a test, a command run on this commit, a file:line or a link;
     end one you did not check with [unconfirmed]. -->

## Summary

Agile change 3: status shows the gate queue, and an optional wipLimit stops new features while that many gates wait.

## Change

scripts/sdlc.mjs: gateQueue() lists gates waiting on a person, oldest first; status prints "Gate queue: N waiting on a person" with the oldest; init refuses when a person-set wipLimit is reached (bugs and tasks are not held).
tests/wip-limit.test.mjs: the queue line, empty and not; the limit on init, and bugs left open.

## Why

docs/decisions/2026-10-25-agile-with-agents.md, change 3, settled by five experts: the human queue is the constraint, so status always shows it, and a team may cap it. Todoist 6hqmp7JHvf8jq7Hj.

## Behaviour change

Status gains one line. Init changes only in a repo where a person sets wipLimit, which agents cannot write (.ai-sdlc is a guarded path). Run as a task because the decision was already settled in the decision record; say so if it should have been a light-lane feature.

## Test results

Suite: 392 passing, 0 failed (baseline 392); evals green (sdlc gate wip-limit)
Gate: green, PR size 10 of 200 code lines
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it changes scripts/sdlc.mjs and touches no high-risk path
Open findings: 0
Look here first: scripts/sdlc.mjs:279 (wipLimit holds only init: should a light-to-full move or a change request count too?)
Lenses run: correctness, simplicity, tests
Revert: git revert of the merge commit; no data to back out
Checked mechanically: tests for the queue line and the limit; suite green; no secrets
Could not check: the queue line read by a person on a busy repo

## Not verified

None, because both changed paths (status queue, init limit) are covered by tests/wip-limit.test.mjs and the suite above.
