# Tasks: guard-permissions

Spec: specs/guard-permissions/prd.md, specs/guard-permissions/acceptance.feature
Baseline: 486 tests and 29 golden tasks before the change (npm test and npm run eval on 8ba5c1e)
Budget: about 90 counted code lines of 300 (light lane); most of the change deletes guard code
Read first: knowledge/guardrail-hooks.md, docs/adr/0010-the-pr-review-is-the-human-gate.md

## Approach

The pre-tool hook (scripts/hooks/pre-tool.mjs) keeps only refusals a PR cannot undo (R3, R4): secrets, force push and protected-branch push, deletes outside the repo, secrets files, `curl | sh`, production, deploy and merge commands, a write whose target is a guardrail file, and running a person's verb. The verb patterns in `deployPatterns` (scripts/lib.mjs) now match only where a command starts, so `git add` of the prompt hook or a commit message naming a verb passes (R1). The process-order guards and the text check on guardrail names are deleted (R2); the proof's file hashes and the test floor keep what test-lock and skipped-test caught. scripts/permissions.mjs builds Claude Code permission rules from the config and `sdlc init-repo` merges them into `.claude/settings.json` (R5-R7). The arguable choice: house style, `.only` and read-slices stay in the hook, since they cost one retry and never a hand-back.

## Tasks

- [x] T1 [R1] files: scripts/lib.mjs, scripts/hooks/pre-tool.mjs, tests/guard-permissions.test.mjs, tests/human-verbs.test.mjs, tests/hooks.test.mjs test: AC-1 depends-on: [] Verbs are refused only where a command runs them.
  - done when: AC-1 passes and the human-verbs tests still refuse a run verb.
  - traps: none
- [x] T2 [R2, R3, R4] files: scripts/hooks/pre-tool.mjs, tests/*.test.mjs, evals/golden/*.json test: AC-2, AC-3, AC-4 depends-on: [T1] Remove the guards a PR can undo; keep the security ones.
  - done when: AC-2, AC-3 and AC-4 pass, every other test and 29/29 golden tasks pass, and each moved assertion names guard-permissions.
  - traps: none
- [x] T3 [R5, R6, R7] files: scripts/permissions.mjs, scripts/sdlc.mjs, scripts/lib.mjs, tests/guard-permissions.test.mjs test: AC-5, AC-6, AC-7 depends-on: [] init-repo writes the permission rules and keeps existing settings.
  - done when: AC-5, AC-6 and AC-7 pass.
  - traps: none
- [x] T4 [R1] files: docs/adr/0011-guards-refuse-only-what-a-pr-cannot-undo.md, knowledge/guardrail-hooks.md, changelog.d/guard-permissions.md test: AC-1 depends-on: [T2, T3] The ADR, knowledge page and changelog say what the guard refuses now.
  - done when: each names the kept refusals and the permission rules.
  - traps: none

## Definition of done

- [x] Tests failed first, then pass
- [x] Gate green at or above the baseline
- [x] Every task done
- [x] Diff within the size limit
