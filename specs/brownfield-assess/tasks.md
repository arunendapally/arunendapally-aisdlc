# Tasks: brownfield-assess

Spec: specs/brownfield-assess/prd.md, specs/brownfield-assess/acceptance.feature
Research: /mnt/project-files/brownfield-research/reports/Brownfield assessment process.md (project files)
Baseline: the full suite on a9d52dc, before any change (see the gate run)
Budget: about 290 counted code lines of 300 (light lane); tests and specs do not count.
Read first: standards/engineering-standards.md, standards/testing-standards.md, standards/traps.md

## Approach

One new zero-dependency script, scripts/assess.mjs, reached as `sdlc assess [--out dir] [--offline]` and
driven by a new /ai-sdlc:assess command (R1-R7). It detects stacks from manifests, runs each installed
scanner from a fixed table (Opengrep, OSV-Scanner, Trivy, Gitleaks, scc) with SARIF or JSON output into the
output folder only, and lists missing ones as gaps with an install hint (R2). Findings become SARIF-shaped
records with a fingerprint that ignores line numbers; secrets keep rule, file and line, never the snippet
(R6, Never). Bands: KEV or secret P0, EPSS at least 0.1 with severity 7 P1, severity 7 P2, else P3 (R3).
Hotspots are 12 months of commits per file times scc complexity (R4, A3); runtimes past end of life come
from endoflife.date, skipped with --offline (A2). Golden test items go to hotspots no test file names
(R5), and a refactor item depends on its golden item (R7). Items are grouped by the fix (one package
upgrade, one rule) and scored WSJF-style with the arithmetic shown (R6). A git status check before and
after refuses the run if anything outside the output folder changed (R1).
The arguable choice: the script runs the scanners itself rather than only reading SARIF a person made,
because "run it on a brownfield project" means one step; reading existing SARIF stays possible with --from.

## Tasks

- [x] T1 [R1, R2, R3, R4, R5, R6, R7] files: tests/brownfield-assess.test.mjs test: AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8 depends-on: [] Write the eight criteria as tests and show them red on a9d52dc.
  - done when: every test fails on a9d52dc because scripts/assess.mjs does not exist.
  - traps: none
- [x] T2 [R1, R2, R3, R4, R5, R6, R7] files: scripts/assess.mjs, scripts/sdlc.mjs test: AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8 depends-on: [T1] Detect, scan, score, plan and write the backlog; `sdlc assess` runs it.
  - done when: AC-1 to AC-8 pass; the full suite stays at or above the baseline.
  - traps: none
- [x] T3 [R1, R2, R5, R6] files: commands/assess.md, skills/org-ai-sdlc/SKILL.md, docs/org-ai-sdlc-process.md, README.md, knowledge/lanes-and-kinds.md, changelog.d/brownfield-assess.md test: AC-1 depends-on: [T2] Add the Assess command for agents, the process docs and the changelog entry.
  - done when: the command says it never fixes or files anything, and names who reviews the backlog.
  - traps: none

## Characterisation tests

None, because no existing behaviour changes: the script and command are new, and sdlc.mjs only gains one
command that delegates to it. tests/cli-friction.test.mjs pins the short help, which is unchanged.

## Definition of done

- [x] Every task's done-when met
- [x] N/A: no schema or API change
