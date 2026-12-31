# Tasks: run-tokens

Spec: specs/run-tokens/prd.md, specs/run-tokens/acceptance.feature
Baseline: 597 tests (sdlc gate run-tokens before any change)
Budget: about 70 counted code lines of 300 (light lane)
Read first: standards/engineering-standards.md, standards/testing-standards.md, standards/traps.md

## Approach

`scripts/tokens.mjs` reads the session records Claude Code already keeps, so there is no new hook, no new state and nothing to switch on. A session belongs to the work when one of its answers was given on the work's branch, or ran the plugin's CLI with the work's slug: in a cloud thread the session's folder can sit outside the repo, and its branch is then empty. The answers in such a session's turns, from the one that opened the work to the one that completed Verify, are added up by message id, because an answer with several parts is written once per part with the same usage. `sdlc metrics` and `sdlc ship` print the result.
The arguable choice: reading an undocumented format instead of recording usage in a hook. A hook gets the path of the same file and would have to read the same format, with state of its own to keep.

## Tasks

- [x] T1 [R1, R2, R3, R4] files: scripts/tokens.mjs, scripts/sdlc.mjs, tests/run-tokens.test.mjs test: AC-1, AC-2, AC-3 depends-on: [] The metrics show the tokens of the work.
  - done when: AC-1 to AC-3 pass, and a real run's number matches the one Claude Code reports for it.
  - traps: none
- [x] T2 [R5] files: scripts/sdlc.mjs, tests/run-tokens.test.mjs test: AC-4 depends-on: [T1] Ship ends with the tokens.
  - done when: AC-4 passes.
  - traps: none
- [x] T3 [R1] files: docs/getting-started.md, docs/enterprise-adoption.md, changelog.d/run-tokens.md test: AC-1 depends-on: [T1, T2] The docs say where the number comes from and what it includes.
  - done when: both docs name it.
  - traps: none

## Definition of done

- [x] Tests failed first, then pass
- [x] Gate green at or above the baseline
- [x] Every task done
- [x] Diff within the size limit
