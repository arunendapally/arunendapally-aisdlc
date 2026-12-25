# Tasks: lint-in-gates

Spec: specs/lint-in-gates/prd.md, specs/lint-in-gates/acceptance.feature
Baseline: 589 tests on 9f176a0 (specs/dotnet-proof/bug.md)
Budget: about 80 counted code lines of 300 (light lane)
Read first: standards/engineering-standards.md, standards/testing-standards.md, standards/traps.md

## Approach

The rules live in `templates/dotnet/.globalconfig`, which the .NET compiler reads from any parent folder of a project, so no project file changes. It turns on three categories of the SDK's own analyzers plus three single rules, all as warnings, so the test proof still compiles old code. The gate is what fails on them: `STRICT_BUILD` in `scripts/checks.mjs` builds with warnings as errors, then the tests run. `--no-incremental` is needed: without it, a project that is already built prints no warnings and the gate passed on planted bugs. The same file lists a repo's own lint, type check, Ruff or `go vet` (R5). `sdlc init-repo` tries each check once and puts in the gate only those that pass (R3); `sdlc ask`, which cannot try them, still proposes the tests alone. A red gate records the rule names, and the feedback loop reports the repeats (R6).
The arguable choice: SDK analyzers only, with no third-party package. The PRD's Out of scope has the comparison.

## Tasks

- [x] T1 [R1, R2, R3, R4] files: templates/dotnet/.globalconfig, scripts/checks.mjs, scripts/sdlc.mjs, scripts/lib.mjs, tests/lint-in-gates.test.mjs, tests/dotnet-proof.test.mjs test: AC-1, AC-2, AC-3, AC-4 depends-on: [] Setup gives a .NET repo its rules and the strictest gate it passes.
  - done when: AC-1 to AC-4 pass, and the real SDK gives the catalog the strict gate and a copy with planted bugs the plain one.
  - traps: none
- [x] T2 [R5] files: scripts/checks.mjs, scripts/lib.mjs, tests/lint-in-gates.test.mjs test: AC-5 depends-on: [] The gate runs the repo's own lint and type checks first.
  - done when: AC-5 passes.
  - traps: none
- [x] T3 [R6] files: scripts/feedback.mjs, scripts/sdlc.mjs, tests/lint-in-gates.test.mjs test: AC-6 depends-on: [T1] The feedback loop reports rules that keep stopping the build.
  - done when: AC-6 passes.
  - traps: none
- [x] T4 [R1, R5] files: docs/getting-started.md, standards/agent-contract.md, templates/repo/standards/agent-contract.md, changelog.d/lint-in-gates.md test: AC-1 depends-on: [T1, T2, T3] The docs say what the gate now runs and where the rules are.
  - done when: each names the rules file.
  - traps: none

## Definition of done

- [x] Tests failed first, then pass
- [x] Gate green at or above the baseline
- [x] Every task done
- [x] Diff within the size limit
