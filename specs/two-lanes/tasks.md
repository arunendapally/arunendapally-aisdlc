# Tasks: two-lanes

Spec: specs/two-lanes/prd.md, specs/two-lanes/acceptance.feature
Baseline: 431 tests before the change (npm test on 0036ca5)
Budget: about 80 counted code lines of 300 (light lane)
Read first: knowledge/lanes-and-kinds.md, knowledge/gates.md

## Approach

`LANES` keeps the five shapes, so stages, documents and headings do not move. The state stores `lane: "light"` and the kind first in `kinds`, and `shapeOf(state)` in scripts/lib.mjs gives the shape: the kind for light-lane work of a work kind, the stored lane for work from before 0.13.0 (R1, R2). Every check that used `state.lane` as a shape or a config key now calls `shapeOf`, so limits, deadlines, branch names and trust keys stay keyed by kind (R5). `laneName` prints "light lane (bug)" wherever a lane was shown, and `sdlc pr` adds `lane:light` and `kind:bug` labels (R4). The arguable choice: keeping the shapes under the kind's name in `LANES` instead of moving bug, task and hotfix into `KINDS`, because kinds add sections while these replace the document; moving them would touch every heading rule for no user-visible gain.

## Tasks

- [x] T1 [R1] files: scripts/lib.mjs, tests/two-lanes.test.mjs test: AC-1, AC-2 depends-on: [] `shapeOf`, `laneName`, and `createFeature` storing a work kind as light-lane work of that kind.
  - done when: AC-1 and AC-2 pass.
  - traps: none
- [x] T2 [R2] files: scripts/sdlc.mjs, scripts/loop.mjs, scripts/retro.mjs, scripts/review.mjs, scripts/hooks/pre-tool.mjs, scripts/hooks/user-prompt.mjs, scripts/hooks/session-start.mjs, templates/repo/.github/scripts/check-pr-size.mjs test: AC-3, AC-4, AC-5 depends-on: [T1] Every lane check reads the shape; messages name the lane and kind; the PR gets both labels.
  - done when: AC-3, AC-4 and AC-5 pass, and the existing lane, hook and eval suites pass with only wording changes.
  - traps: none
- [x] T3 [R4] files: skills/org-ai-sdlc/SKILL.md, knowledge/lanes-and-kinds.md, README.md, docs/org-ai-sdlc-process.md, docs/coming-from-scrum.md, commands/bug.md, commands/task.md, commands/hotfix.md, commands/incident.md, .claude/rules/ai-sdlc.md, templates/repo/.claude/rules/ai-sdlc.md, changelog.d/two-lanes.md test: AC-1 depends-on: [T2] Docs and rules name two lanes and the kinds.
  - done when: no doc tells a user to open work with the old five-lane spelling.
  - traps: none

## Definition of done

- [x] Tests failed first, then pass
- [x] Gate green at or above the baseline
- [x] Every task done
- [x] Diff within the size limit
