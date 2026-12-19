# Tasks: light-prd-weight

Spec: specs/light-prd-weight/prd.md, specs/light-prd-weight/acceptance.feature
Baseline: 431 tests before the change (npm test on 0036ca5)
Budget: about 30 counted code lines of 300 (light lane)
Read first: knowledge/lanes-and-kinds.md, knowledge/gates.md

## Approach

The light lane's Define headings live in `LANES.light.headings[1]` (Requirements, Out of scope) with `advisory: [1]`, so `missingHeadings` refuses only on those (R1, R3). In the request, a light Define sends the full lane's other PRD headings, the PRD's open Definition of done items, assumption problems and non-functional problems to the warnings list instead of the refusals (R2). The Intent keeps its own check, and the high-risk security route to the full lane is untouched (R5). The full lane reads `STAGES[1].headings` as before (R4). The arguable choice: acceptance.feature stays required in the light lane, because it is what links requirements to tests at Verify.

## Tasks

- [x] T1 [R1] files: scripts/lib.mjs, tests/light-prd-weight.test.mjs test: AC-1, AC-4 depends-on: [] The light lane requires only Requirements and Out of scope at Define, plus the Intent.
  - done when: AC-1 and AC-4 pass.
  - traps: none
- [x] T2 [R2] files: scripts/sdlc.mjs, scripts/loop.mjs, tests/light-prd-weight.test.mjs, tests/definition-of-done.test.mjs, tests/nonfunctional.test.mjs test: AC-2, AC-3, AC-5, AC-6 depends-on: [T1] The rest of a light PRD warns; the full lane and the security route are unchanged.
  - done when: AC-2, AC-3, AC-5 and AC-6 pass, and the full-lane refusals in definition-of-done and nonfunctional tests still hold.
  - traps: none
- [x] T3 [R1] files: skills/org-ai-sdlc/templates/prd.md, skills/org-ai-sdlc/SKILL.md, docs/coming-from-scrum.md, knowledge/gates.md, knowledge/lanes-and-kinds.md, changelog.d/light-prd-weight.md test: AC-1 depends-on: [T1] The template, skill, Scrum guide and knowledge pages say what the light lane requires.
  - done when: each names Intent, Requirements and Out of scope as the light lane's required PRD sections.
  - traps: none

## Definition of done

- [x] Tests failed first, then pass
- [x] Gate green at or above the baseline
- [x] Every task done
- [x] Diff within the size limit
