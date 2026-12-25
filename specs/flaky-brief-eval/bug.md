<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBTjRcHaJ4529H6S3oi1bekN)_

## Repro

Test: tests/brief-eval.test.mjs "the brief eval needs a never-claims section, not the word never in passing"
Steps: run the agent eval product-owner-writes-the-brief four times on 001e620
Report: 1 of 3 runs passed on 2026-12-19; since PR #144 this eval can hold back a release

## Expected and actual

Expected: a short brief states what the product must never do, and the eval fails one that does not
Actual: two of four briefs had no such section; one of those two still passed, because its problem statement said "some never do"

## Root cause

agents/product-owner.md step 3 lists never-claims among the sections, but nothing says what to keep when a brief must be short, so under a 250-word limit the agent dropped them. evals/agents/product-owner-writes-the-brief.json matched the word "never" anywhere, so the result depended on chance wording.
Trap: a check that matches a common word instead of the thing it stands for.

## Fix

agents/product-owner.md: a shorter brief shortens every section and drops none; never-claims and the outcome metric are written first
evals/agents/product-owner-writes-the-brief.json: "never" must start a line or read "must never" (stricter than before)

## Test results

Repro: tests/brief-eval.test.mjs red on the base, green on this commit (sdlc proof flaky-brief-eval)
Agent eval: product-owner-writes-the-brief passed 11 of 11 runs, 6 on a first wording and 5 on this one; the other nine agent evals passed once each on this wording
Suite: 536 passed, 0 failed, 0 skipped (sdlc gate flaky-brief-eval)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it changes an agent's instructions and an eval that can hold back a release; no data, security or contract change
Open findings: 2 (F1 minor, F2 nit)
Look here first: agents/product-owner.md:15 (whether a short brief should keep every section, even if it runs over the length asked for), evals/agents/product-owner-writes-the-brief.json:8 (how strict the never check should be)
Lenses run: correctness, simplicity, tests (one reviewer, one pass)
Revert: git revert of the merge commit; no data to back out
Checked mechanically: tests/brief-eval.test.mjs passes here; the old pattern matches the test's brief with no never-claims and the new one does not; no dependency added; changelog present; PRs #142 and #144 touch no agent, command or eval task
Could not check: the test file run on a checkout of the base (only the two patterns were compared); the full suite and the agent eval counts, which are the author's

## Not verified

The agent evals ran on 001e620 plus this change, not on top of PRs #142 and #144, which change no agent, command or eval task.
Brief length: runs came out at 233 to 351 words, some over the 250 asked for; the eval does not check length and did not before.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8k6pARTxXUBWyicCX
