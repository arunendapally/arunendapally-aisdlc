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

scripts/hooks/pre-tool.mjs: the two guardrail-command checks run only when the targeted repo has an ai-sdlc config or a feature (4 lines). Every other guard is unchanged in every repo.
hooks/hooks.json: a timeout on every hook (30s, Stop and SubagentStop 60s); the PreToolUse matcher lists Bash, PowerShell, Read, the write tools, AskUserQuestion, WebFetch, WebSearch, Agent, Task, Skill and mcp__.* (Glob, Grep, ToolSearch and TodoWrite are read-only to it already).
agents/{product-owner,ux-designer,sre,dba,performance-engineer,design-reviewer}.md: model opus to sonnet; docs/org-ai-sdlc-process.md agent table to match.

## Test results

Repro: tests/doctor-fixes.test.mjs red on the base (sdlc gate, 386 passing), 5 of 5 green on this commit
Suite: 389 passing, 0 failed (baseline 389) (sdlc gate doctor-fixes)
Gate: green, PR size 20 of 200 code lines
Removed, skipped or quarantined: none

## Pre-review

<!-- Written by the pre-reviewer agent before any human looks. Keep each line prefix exactly as shown: the gate reads them. Example:
Risk: medium, because it changes code (src/stock/events.ts) and touches no high-risk path
Open findings: 0
Look here first: src/stock/events.ts:31 (one UPDATE over every saved row: is the item index enough at 3 M rows?)
Lenses run: correctness, data, tests
Revert: git revert of the merge commit; no data to back out
Checked mechanically: checklist 1 to 9, 13 to 16; the repro fails on the base; no secrets
Could not check: the UPDATE time at production volume

Risk: never below the floor the change sets; the gate refuses a lower label.
  low     only *.md, *.txt, docs/ and specs/ files (a file on a high path stays high)
  medium  any other change, behind a flag or not, including copy inside code files
  high    auth, payments or migrations folders, infra/, terraform/, .github/, CODEOWNERS, .claude/agents/, .claude/hooks/, .mcp.json,
          a .sql or Prisma schema that drops, renames or alters, and any path in the repo's highRiskPaths or askPaths
Open findings: open blocker, major and minor rows in specs/<feature>/review.md. Must be 0; open nits may stay, named: "Open findings: 0 (nits left open: F5)".
Look here first: two or three file:line places that need human judgement, each with the question to decide. Never a place you already proved.
Lenses run: the lenses that ran, by name. An empty ledger is valid; this line says what was looked at.
Revert: the one step that undoes this (git revert of the merge, a flag off), and whether data must be backed out first. -->

## Not verified

<!-- What nobody checked, and why, one line each. The gate prints this section to the approver. Example:
The UPDATE time on 3 M saved rows: ran on 10 k rows only.
     Or: None, because the repro and every changed line are covered by the suite above. -->
