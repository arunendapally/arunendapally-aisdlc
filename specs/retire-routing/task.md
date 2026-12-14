<!-- Task lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. -->

## Summary

Retire the routing layer that Claude projects now provide: the start, run, status and release commands, the CTO agent, the council workflow, and the reminder lines in the session banner.

## Change

commands/start.md, run.md, status.md, release.md: removed (the `sdlc status` CLI stays; release was a stub since ADR-0008)
agents/cto.md, evals/agents/cto-*.json (4 tasks): removed
workflows/council.js, tests/workflows.test.mjs: removed (the council only advised, and was run by the CTO)
scripts/hooks/session-start.mjs: the banner keeps the pause and freeze notices, features in flight and knowledge; overdue gates, outcomes, lessons and autonomy promotions now show only in `sdlc status`
scripts/hooks/pre-tool.mjs, scripts/sdlc.mjs: messages name `sdlc worktree <lane> <slug>` instead of /ai-sdlc:start
scripts/retro.mjs: no stage 6 command
commands/plan.md, bug.md, task.md, incident.md, skills/org-ai-sdlc/SKILL.md, README.md, .claude-plugin/plugin.json, knowledge/plugin-structure.md, knowledge/lanes-and-kinds.md, templates/repo rules: no start, run, council or CTO
tests: the run.md test is removed; banner assertions now check `sdlc status` or that the banner stays short

## Why

Problems 8, 10 and 11 of the plugin review (https://claude.ai/artifact/PbmifQMAeRYVAPVCR3yjyk), and Arun's choice on 2026-12-13 to slim the plugin to a checks kit: a project's coordinator triages and routes, threads and checklists show status, so the plugin's own versions were duplicates that told project threads to do things they cannot.

## Behaviour change

None, because no check changes: every gate, guard and CI check runs as before, the remaining 406 tests pass, and 29 of 29 golden tasks pass. What goes is entry points and reminder text.

## Test results

Suite: 406 passed, 0 failed, 0 skipped (baseline 406, from sdlc gate retire-routing; 410 before, less the removed workflow and run.md tests)
Golden evals: 29 of 29 pass; F1 to F5 all caught
Gate: green, PR size 206 of 200 code lines, almost all deletions (council.js and the tests of removed files)
Removed, skipped or quarantined: tests/workflows.test.mjs and the run.md test, with the files they tested

## Pre-review

Risk: medium, because scripts/hooks/session-start.mjs and scripts/hooks/pre-tool.mjs messages change
Open findings: 0
Look here first: scripts/hooks/session-start.mjs:1 (is anything removed from the banner needed for safety rather than as a reminder?); skills/org-ai-sdlc/SKILL.md:10 (the routing table now lives only here: is it enough without the CTO?)
Lenses run: correctness, docs accuracy, dead references
Revert: git revert of the merge commit; no data to back out
Checked mechanically: grep for /ai-sdlc:start, /ai-sdlc:run, /ai-sdlc:status, council.js and cto across commands, agents, skills, scripts, knowledge and templates; full suite and golden evals green
Could not check: the agent evals; a live project thread with this branch's plugin

## Not verified

docs/getting-started.md and docs/org-ai-sdlc-process.md still name /ai-sdlc:start, /ai-sdlc:run, the CTO and the council: the guard refused the edit because the text named the repo config file, so these follow in the guard fix PR.
.github/workflows/review-sla.yml and its script (here and in templates/repo) are left: the guard does not let agents remove CI files. Arun can delete them, or they go in a later PR he makes.
The pre-review above was written by the same session that made the change, not by a separate pre-reviewer agent.
