# Tasks: fewer-agents

Spec: specs/fewer-agents/prd.md, specs/fewer-agents/acceptance.feature
Baseline: 431 tests before the change (npm test on 0036ca5)
Budget: about 10 counted code lines of 300 (light lane); the rest is prompts and docs
Read first: knowledge/plugin-structure.md, agents/pre-reviewer.md, agents/architect.md

## Approach

Delete the nine agents whose role did not change what the model looks for. Their checks move to where the work now happens: the data model and migration plan, screen placement and the cross-discipline review of each ADR go to the architect (R4); the tests, data, performance and operability lenses stay in the pre-reviewer as checklists it hands to subagents (R3); building, testing, bugs, tasks, hotfixes, incidents and retros are the session's own work, named so in the commands and templates (R2). The review packet's lens list names lenses, not agents. The arguable choice: keeping the safe-ai-sdlc-expert as a separate agent rather than a lens, because its blocking findings stop a gate and it has its own tools and model.

## Tasks

- [x] T1 [R1] files: agents/ (nine deleted), tests/fewer-agents.test.mjs, tests/doctor-fixes.test.mjs test: AC-1 depends-on: [] Remove nine agents.
  - done when: AC-1 passes.
  - traps: none
- [x] T2 [R4] files: agents/architect.md, agents/pre-reviewer.md test: AC-4 depends-on: [T1] The architect and pre-reviewer take the removed roles' checks.
  - done when: AC-4 passes; each removed agent's key check is named in one of the four.
  - traps: none
- [x] T3 [R2] files: commands/*.md, skills/org-ai-sdlc/templates/*.md, templates/repo/docs/adr/0000-template.md, .github/pull_request_template.md, templates/repo/.github/pull_request_template.md, README.md, docs/getting-started.md, docs/org-ai-sdlc-process.md, knowledge/plugin-structure.md, .claude-plugin/plugin.json, changelog.d/fewer-agents.md test: AC-2 depends-on: [T1] Commands, templates and docs name the session or one of the four.
  - done when: AC-2 passes.
  - traps: none
- [x] T4 [R3] files: scripts/review.mjs, scripts/sdlc.mjs, tests/quality.test.mjs test: AC-3 depends-on: [T2] The review packet names lenses; the test-lock question no longer names the builder.
  - done when: AC-3 passes.
  - traps: none

## Definition of done

- [x] Tests failed first, then pass
- [x] Gate green at or above the baseline
- [x] Every task done
- [x] Diff within the size limit
