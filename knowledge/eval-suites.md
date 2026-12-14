---
type: component
title: Eval suites and tests
description: The plugin's three proof layers (unit tests, golden evals, agent evals), what each runs, which run in CI, and how the F1 to F5 failure coverage is checked.
sources:
  - resource: evals/run.mjs
  - resource: evals/agents.mjs
  - resource: evals/golden
  - resource: evals/agents
  - resource: evals/failures.json
  - resource: tests/helpers.mjs
  - resource: tests/failures.test.mjs
  - resource: package.json
  - resource: .github/workflows/evals.yml
  - resource: .ai-sdlc/config.json
  - resource: docs/adr/0004-gates-that-catch-real-failures.md
generated: { by: ai-sdlc/architect, at: 2026-12-13T10:40:00Z }
verified:
  - { by: ai-sdlc/architect, at: 2026-12-13T10:40:00Z }
  - { by: ai-sdlc/tech-lead, at: 2026-12-14T17:30:00Z }
verified_commit: d5ce467
confidence: Established
---

## What it is

Three suites prove the plugin keeps its promises. Unit tests (tests/*.test.mjs, 409 passing at d5ce467) test the scripts and hooks; golden evals (evals/golden/, 29 tasks) replay each process promise step by step; agent evals (evals/agents/, 10 tasks since the CTO's 4 went with it in 0.11.0) run real agents through `claude -p` and cost tokens. This repo's gate command is `npm test && npm run eval` (.ai-sdlc/config.json), and CI runs the same two (.github/workflows/evals.yml).

## How it works

1. **Shared harness.** tests/helpers.mjs `makeRepo` builds a throwaway git repo per test (main branch, user "Test Human", Define and Design owned by "Test Human" by default) and drives the hooks and CLI as Claude Code would: `r.tool`, `r.bash`, `r.write` go through pre-tool.mjs; `r.say` goes through user-prompt.mjs; `r.sdlc` runs the CLI. Both tests and golden evals use it (evals/run.mjs:13).
2. **Unit tests**: `npm test` runs `node --test "tests/*.test.mjs"` (package.json). Many files are named after the feature or bug that added them (tests/branch-autonomy.test.mjs, tests/light-branches.test.mjs).
3. **Golden evals**: `npm run eval` runs evals/run.mjs with `--baseline evals/baseline.json`. Each JSON file has a `name`, a `promise` and `steps`; a step is one of put, fill, config, git, gate, setState, remote, land, sayIn, tool, sdlc, say, bash, write, state or trust, with an expected result (evals/run.mjs:19-71). Without a baseline the run fails when any task fails; with one (as npm and CI run it) it fails only when a task that passed in the baseline fails now (a regression) or when a real failure has no passing task (evals/run.mjs:118-123).
4. **Failure coverage**: evals/failures.json lists real failures F1 to F5 (a denial retried as a failure, context spent before the source of truth, a branch deploy erased by the next merge, a review loop that never converges, a person's command lost). A golden task claims them with `"catches": ["F3"]`; `coverage` reports CAUGHT or NOT CAUGHT for each (evals/run.mjs:93-97). At d5ce467 all five are caught.
5. **Agent evals**: `npm run eval:agents` runs evals/agents.mjs. Each task names a role, a prompt, optional fixture files and `mustMatch` and `mustNotMatch` regexes; every answer also fails on an em dash (evals/agents.mjs:21-30). It runs with `--strict-mcp-config` and project settings only, so an eval never acts on the person's accounts (evals/agents.mjs). It runs on demand on the signed-in person's Claude Code quota, with no API key; `npm run eval:agents:check` compares with evals/agents-baseline.json and fails only on a regression, and `--save` records a new baseline. It is not in CI: most developers have a subscription quota, not a billed key.

## Rules that must hold

- A change must keep every golden task that passed in the baseline. Guarded by: evals/run.mjs `regressions`, run in .github/workflows/evals.yml.
- Every real failure in evals/failures.json has a passing golden task. Guarded by: evals/run.mjs `coverage` (the run exits 1 otherwise); tests/failures.test.mjs replays F1 to F3 directly.
- A retro that changes an agent, command or skill must not lower the agent eval pass rate. Guarded by: evals/agents.mjs `agentRegressions` (`npm run eval:agents:check`), run by hand and in every retro; not in CI.

## Gotchas

- Symptom: a new golden task fails in CI though it passes alone. Cause: `--only` skips the coverage check, the full run does not (evals/run.mjs:115). Do: run `npm run eval` before pushing.
- Symptom: a new golden task fails but `npm run eval` still exits 0. Cause: with a baseline only regressions and coverage gaps fail the run, and evals/baseline.json changes only with `--save` (evals/run.mjs:122). Do: read the FAIL lines, and save the baseline after the new task passes, in the same PR, so it is protected from then on.
- Symptom: CI asks for git identity. Cause: makeRepo commits; CI sets a global user first (.github/workflows/evals.yml). Do: the same locally on a fresh machine.
- Symptom: the full unit suite takes about 40 seconds. Cause: each test makes real git repos and spawns hook processes. Do: run one file with `node --test tests/<name>.test.mjs` while iterating.

## Related

- [[guardrail-hooks]]: what most golden tasks exercise.
- [[gates]]: the gate behaviour the lane and autonomy tests check.
- [[plugin-structure]]: where tests and evals sit.
- docs/adr/0004-gates-that-catch-real-failures.md: why failures are named and coverage is checked.
- commands/retro.md: the retro proves its plugin changes with these suites.

## Open questions

- The golden file numbers skip 14 and 22. Were those tasks retired, and why? Who might know: Arun; CHANGELOG.md may say.
- None about the agent evals: evals/agents-baseline.json was saved again on 2026-12-14 at 10 of 10. The two baseline files are not sources of this page, since every saved run changes them.
