---
type: system
title: The ai-sdlc plugin's structure
description: Where each part of the ai-sdlc Claude Code plugin lives, and the one rule that ties them together; scripts hold the policy, prompts only call them.
sources:
  - resource: .claude-plugin/plugin.json
  - resource: package.json
  - resource: agents
  - resource: commands
  - resource: skills
  - resource: scripts/sdlc.mjs
  - resource: scripts/lib.mjs
  - resource: templates/repo
generated: { by: ai-sdlc/architect, at: 2026-12-13T10:40:00Z }
verified:
  - { by: ai-sdlc/architect, at: 2026-12-13T10:40:00Z }
  - { by: ai-sdlc/tech-lead, at: 2026-12-14T17:30:00Z }
verified_commit: d5ce467
confidence: Established
---

## What it is

A Claude Code plugin (`ai-sdlc`, version 0.11.0 in .claude-plugin/plugin.json) that runs an organisation's software lifecycle with 4 expert agents, gated lanes and guardrail hooks. It takes work from a person's intent to a raised PR and stops there (docs/adr/0008-the-plugin-stops-at-a-raised-pr.md). This repo is both the plugin and a repo that runs its own process on itself: its features live in specs/ and its gate is `npm test && npm run eval` (.ai-sdlc/config.json).

## How it works

The plugin has two layers. Prompts (agents, commands, skills) decide what to do; plain Node scripts with no dependencies decide what is allowed (scripts/lib.mjs:1).

1. **Commands** (commands/*.md, 13 files) are the `/ai-sdlc:<name>` entry points: plan, define, design, build, verify, bug, task, hotfix, incident, pre-review, learn, assess and retro. assess runs scripts/assess.mjs, a read-only brownfield assessment that writes a ranked technical backlog and fails if anything outside its output folder changed (tests/brownfield-assess.test.mjs). Routing and status were retired (retire-routing): Claude projects and GitHub do them.
2. **Agents** (agents/*.md, 4 files since 0.13.0: product-owner, architect, pre-reviewer, safe-ai-sdlc-expert; the session builds, tests and runs hotfixes itself). Before 0.13.0 there were 13 roles: product-owner writes the PRD, architect and design-reviewer own Design, tech-lead and builder own Build, qa-engineer and pre-reviewer own Verify, and dba, sre, performance-engineer, safe-ai-sdlc-expert, ux-designer and agentic-ai-expert are lenses called in by kind.
3. **Skills**: skills/org-ai-sdlc/SKILL.md is the process reference and holds every document template in skills/org-ai-sdlc/templates/ (prd.md, design.md, bug.md, knowledge-page.md and more). skills/c4-model-page builds an HTML C4 page with its own check.mjs.
4. **The CLI**, scripts/sdlc.mjs, is "the only way agents move a feature through the cycle" (scripts/sdlc.mjs:2). It dispatches about 35 commands from one `commands` object (scripts/sdlc.mjs:273) and refuses the human verbs. Shared state and policy (stages, lanes, kinds, config defaults, autonomy, trust) live in scripts/lib.mjs. Helpers each own one concern: loop.mjs (proof, advance, risk tier, gate fingerprint), review.mjs (review packet and ledger), knowledge.mjs (this folder), gherkin.mjs, contracts.mjs, facts.mjs, trace.mjs, testmatrix.mjs, retro.mjs, feedback.mjs (the feedback loop that ends ship, merged and assess by filing the run's friction on the plugin's issues, deduped; tests/feedback-loop.test.mjs), segments.mjs (shell splitting for the guard), speckit.mjs, codeql-scan.mjs.
5. **Hooks** (hooks/hooks.json to scripts/hooks/*.mjs) enforce the rules inside a session. See [[guardrail-hooks]].
6. **Feature state** is one JSON file per feature, specs/<feature>/state.json, written only by scripts (scripts/lib.mjs:302 writeState). Runtime files (audit log, denials, trust ledger, PAUSED, AUTONOMY, BUDGET_FROZEN) live under .ai-sdlc/, which agents may not write (scripts/lib.mjs:123 denyPaths).
7. **The repo kit**, templates/repo/, is what `sdlc init-repo` copies into a product repo: config, rules file, CI workflows and scripts, rulesets, CODEOWNERS, CONSTITUTION.md, standards and a knowledge README (scripts/lib.mjs:520 KIT).
8. **Tests and evals**: tests/*.test.mjs (node:test) and evals/. See [[eval-suites]].
9. **Decisions**: docs/adr/ holds ADR-0001 to ADR-0010; docs/decisions/ holds the council records that led to them (the council workflow was retired in 0.12.0).

## Rules that must hold

- No runtime dependencies: Node 18+ only. Guarded by: lint rule `no-restricted-imports` in eslint.config.mjs, which refuses a package import outside tests/.
- Agents never change feature state except through sdlc.mjs. Guarded by: tests/hooks.test.mjs "write guard protects guardrails and secrets, and asks on CI and high-risk paths" (state.json is a deny path, scripts/hooks/pre-tool.mjs:401).
- Every change to agents, commands, hooks or scripts keeps tests green and every baseline golden task passing. Guarded by: .github/workflows/evals.yml job tests-and-golden-evals.
- The plugin never merges, deploys or releases. Guarded by: evals/golden/07-no-merge-push-deploy.json and tests/stop-at-pr.test.mjs.

## Gotchas

- Symptom: a doc or comment talks about Release (stage 6) or `sdlc merge`. Cause: ADR-0008 removed both; stage 6 is kept in STAGES only so old features can finish (scripts/lib.mjs:19, scripts/sdlc.mjs:505). Do: treat Verify as the last stage.
- Symptom: an em dash in any file is refused on write. Cause: this repo widens bannedTextPaths to "**" (.ai-sdlc/config.json). Do: recast the sentence.
- Symptom: two copies of sdlc.mjs. Cause: sessions run the synced plugin under ~/.claude/plugins/, not this checkout's scripts/. Do: when changing the plugin, test with this checkout (`npm test`), and know the session's hooks run the installed version [unconfirmed: depends on how the plugin is installed].

## Related

- [[lanes-and-kinds]]: what a feature's path through the stages is.
- [[gates]]: how a stage is passed.
- [[guardrail-hooks]]: what stops an agent mid-session.
- [[eval-suites]]: how the plugin proves itself.
- docs/org-ai-sdlc-process.md: the full process for people.
- docs/first-principles.md: why it is shaped this way.

## Becoming the expert

Read in this order: this page, [[lanes-and-kinds]], [[gates]], [[guardrail-hooks]], [[eval-suites]], then docs/adr/0003, 0007, 0008 and 0009.

Self-check (answers are in these pages):

1. Which file is the only route by which an agent moves a feature to its next stage, and where does a feature's state live?
2. Which stages does the bug lane run, and what decides whether a Define gate passes on checks or waits for a person?
3. Name three things that make the pre-tool hook refuse a Bash command, and what happens after two refusals by the same guard on a protected branch.
4. What is the difference between the golden evals and the agent evals, and which one runs in CI?
5. Why can a repo's .ai-sdlc/config.json add to denyPaths but never remove from it?

## Open questions

- ADR-0008 says "Status: proposed" while the code already follows it. Is it accepted? Who might know: Arun.
