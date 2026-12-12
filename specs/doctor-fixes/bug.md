<!-- Bug lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. Gate: a CODEOWNER engineer, asked with "sdlc ask <feature>"; under autonomy it passes on its checks.
     One file from start to merge, and the PR body. Build passes on checks: the repro red before the fix,
     the gate green after, under the line limit (tasks.md Budget), and no change to dependency manifests,
     migrations, .github, infra or terraform (those make it a feature). Write Repro and Expected and actual
     before any fix.
     A required section with only a comment in it is empty, and the gate refuses it. Keep every "## " heading
     exactly as written; never start a line with "# " or "## " inside a section.
     Every line states a fact with its source: a test, a command run on this commit, a file:line or a link;
     end one you did not check with [unconfirmed]. -->

## Repro

Test: tests/doctor-fixes.test.mjs (five tests, doctor items 4 to 6)
Steps: in a repo with no ai-sdlc feature, run `find . -path "*/specs/*/state.json"`; open hooks/hooks.json; read the model line of agents/product-owner.md
Report: /doctor field report items 4 to 6 (Todoist 6j7hhWpqvRcCqccj)

## Expected and actual

Expected: the read runs in a repo with no ai-sdlc feature; every hook ends within a timeout; PreToolUse runs only on the tools it judges; the six advisory agents run on sonnet
Actual: the read is refused (guard: guardrail-command); no hook has a timeout (two PreToolUse hangs of about 94 minutes, UserPromptSubmit timed out at 199s); PreToolUse matches `.*`; the six agents run on opus

## Root cause

scripts/hooks/pre-tool.mjs:383 applies the guardrail-command check in every repo, assuming any folder the plugin runs in is an ai-sdlc repo. hooks/hooks.json sets no timeout, so a stuck git or node call holds the session for the client's default, and its `.*` matcher starts node on every tool call. The agents' model lines predate sonnet covering advisory work.
Trap: a guard written for ai-sdlc repos applied to every folder the plugin is installed in

## Fix

scripts/hooks/pre-tool.mjs: in a repo with no ai-sdlc config or feature, a segment that only reads may name a guardrail file; one that can write (redirect, cp/mv/tee/sed -i, find -exec or -delete, an inline program, a heredoc) is still refused (5 lines). Every other guard is unchanged in every repo.
hooks/hooks.json: a timeout on every hook (30s, Stop and SubagentStop 60s); the PreToolUse matcher lists Bash, PowerShell, Read, the write tools, AskUserQuestion, WebFetch, WebSearch, Agent, Task, Skill and mcp__.* (Glob, Grep, ToolSearch and TodoWrite are read-only to it already).
agents/{product-owner,ux-designer,sre,dba,performance-engineer,design-reviewer}.md: model opus to sonnet; docs/org-ai-sdlc-process.md agent table to match.

## Test results

Repro: tests/doctor-fixes.test.mjs red on the base, green here (sdlc proof doctor-fixes, against a2e2f92)
Edge: tests/doctor-fixes-writes.test.mjs, writes from a non-ai-sdlc repo still refused (pre-review F1)
Suite: 390 passing, 0 failed (baseline 390) (sdlc gate doctor-fixes)
Gate: green, PR size 20 of 200 code lines
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because hooks/hooks.json and agents/ change how the plugin guards and which model runs
Open findings: 0
Look here first: hooks/hooks.json:10 (the PreToolUse matcher: does any tool the hold must stop fall outside the list?); scripts/hooks/pre-tool.mjs:325 (is "only reads skip the guard outside ai-sdlc repos" the right line?)
Lenses run: correctness, security, tests, simplicity
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the repro fails on the base (sdlc proof); suite 390 green; no secrets; changelog fragment present
Could not check: the hook timeouts and matcher inside a live Claude Code session

## Not verified

Hook timeouts and the narrowed matcher in a live Claude Code session: only the hooks.json shape is tested.
Whether sonnet is good enough for the six advisory agents: no eval compares their output.
