<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBTjRcHaJ4529H6S3oi1bekN)_

## Summary

Release v0.14.0. Once this merges, the pipeline publishes it.

Closes #128, closes #129, closes #135, closes #136, closes #141.

## Change

.claude-plugin/plugin.json: version 0.13.0 to 0.14.0
CHANGELOG.md, changelog.d/: the fragments folded into a dated 0.14.0 section
docs/releases/v0.14.0.md: release notes, with what to run after the update
evals/agent-runs/v0.14.0.json: the agent eval run the pipeline asks for, 10 of 10 passed
evals/agents/: the six reviewer evals ask for the agent's text word for word; what they must and must not match is unchanged

## Why

Arun, 2026-12-24: "I want things automated. if you can imagine pipeline build > test > publish > next". Everything since v0.13.0 is on main.

The first eval run for this release passed 9 of 10: review-sql-injection had no readable "Risk:" line. Across 14 runs it failed 5 times, and the four failures whose output was kept all said "**Risk:** high", which the pattern does not read. Traces of 8 runs show the reviewer wrote the line plainly every time, and the session that prints its answer added the bold in one of them. review-missing-authorisation failed once with the same message. With the new prompts they passed 13 of 13 and 5 of 5 runs.

The five issues were fixed by PRs #147 (#135, #136, #141) and #150 (#128, #129), whose merges did not close them. Each fix has a test in tests/guard-files-and-stop.test.mjs or tests/guard-command-judging.test.mjs.

## Behaviour change

None, because only the version, the changelog, the release notes and this repo's own evals change.

## Test results

Suite: 574 passed, 0 failed, 0 skipped; 29 of 29 golden evals (sdlc gate release-v0-14-0)
Agent evals: 10 of 10 passed (node evals/agents.mjs --json), on the code of PR #151 plus the new eval prompts
Removed, skipped or quarantined: none

## Pre-review

## Not verified

The publish step has never made a real release; this is its first.
Whether a pipeline merge now closes the issues named above; that permission came with PR #151.
Syncing the marketplace in claude.ai stays with Arun.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8k6pARTxXUBWyicCX
