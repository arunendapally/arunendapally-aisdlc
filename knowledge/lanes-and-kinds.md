---
type: component
title: Lanes, stages and kinds
description: The two lanes (full, light) and the bug, task and hotfix kinds of the light lane, what each kind adds, and why every lane ends at Verify with a raised PR.
sources:
  - resource: scripts/lib.mjs
  - resource: scripts/sdlc.mjs
  - resource: docs/adr/0003-simple-default-path.md
  - resource: docs/adr/0008-the-plugin-stops-at-a-raised-pr.md
  - resource: tests/lanes.test.mjs
generated: { by: ai-sdlc/architect, at: 2026-12-13T10:40:00Z }
verified:
  - { by: ai-sdlc/architect, at: 2026-12-13T10:40:00Z }
  - { by: ai-sdlc/tech-lead, at: 2026-12-14T17:30:00Z }
verified_commit: d5ce467
confidence: Established
---

## What it is

A lane is the path a piece of work takes through the stages; a kind is a label that adds sections and owners to whatever lane the work runs in. Both are data in scripts/lib.mjs (STAGES at :10, LANES at :29, KINDS at :53), read by `stageSpec` (scripts/lib.mjs:81) to tell the CLI and hooks which document, headings and owner a stage has. The session picks them when it opens the work with `sdlc worktree <lane> <slug>` (scripts/sdlc.mjs worktree).

## How it works

Stages keep their old numbers; there is no stage 2 any more, and stage 6 (Release) survives only so a feature an older plugin left there can complete (scripts/lib.mjs:8, scripts/sdlc.mjs:505).

| Stage | Name | Artefact | Default owner |
|---|---|---|---|
| 1 | Define | prd.md (+ acceptance.feature) | product lead |
| 3 | Design | design.md | architect + product lead |
| 4 | Build | tasks.md | checks (gate green, small diff) |
| 5 | Verify | pr.md | checks (gate green, review clean) |

| Lane (kind) | Stages | One document | Branch prefix | PR line limit |
|---|---|---|---|---|
| full | 1, 3, 4, 5 | no | feature/ | 400 |
| light | 1, 4, 5 (design is "## Approach" in tasks.md, its task list optional; the PRD requires only Intent, Requirements and Out of scope, the rest is one warning; short templates in templates/light/) | no | feature/ | 300 |
| light (bug) | 4, 5 | bug.md | bugfix/ | 200 |
| light (task) | 4, 5 | task.md | chore/ | 200 |
| light (hotfix) | 4, 5 | hotfix.md | hotfix/ | 100 |

Since 0.13.0 there are two lanes, light and full (Arun, 2026-12-18). Bug, task and hotfix are kinds of the light lane: the state stores `lane: "light"` and the kind first in `kinds`, and `shapeOf(state)` (scripts/lib.mjs) gives the shape whose stages, document and headings `LANES` holds under the kind's name. Config keys (`maxPrLines`, `reviewSlaHours`, `branchNames`, trust keys) stay keyed by that shape. Work from before 0.13.0 stored the kind as its lane and reads the same. `laneName` prints "light lane (bug)". `sdlc pr` labels the PR `lane:light` plus `kind:bug`.

Lanes from scripts/lib.mjs:29-50; line limits from `maxPrLines` in DEFAULT_CONFIG (scripts/lib.mjs:175).

1. The CLI's init command creates a light-lane feature at Define unless `--full` is given (scripts/sdlc.mjs:292). It is refused while the error budget is frozen, or while `wipLimit` gates wait on a person (scripts/sdlc.mjs:279-283). `sdlc worktree <bug|task|light|full> <slug>` runs the same commands in a new worktree on the lane's branch.
2. The bug and task commands start at Build in their one-document lanes. A hotfix is declared only by a person: hotfix is one of the human verbs the CLI refuses an agent (deployPatterns, scripts/lib.mjs:126).
3. Kinds (`--kind a,b`, or the kind command): brownfield adds "## Current system" and characterisation tests (before the first brownfield feature, `sdlc assess` assesses the whole repo once into a technical backlog and golden test plan; it is not a lane and changes no code); perf adds a budget and before and after benchmarks; api adds "## API changes"; data moves its sections into db-design.md, owned by the DBA at Design (scripts/lib.mjs:53-70).
4. Each stage passes through its gate (see [[gates]]); `advanceFeature` (scripts/loop.mjs:263) moves to the lane's next stage via `nextStage` (scripts/lib.mjs:709). After Verify the feature is closed at a raised PR. Work whose PR merged before Verify closed it is closed from the merge: `sdlc merged` (`closeIfMerged`, scripts/sdlc.mjs) reads the PR and its check runs through REST and calls `completeFeature` (scripts/loop.mjs) with the merge time, recording `merged` (PR, merger, merge commit, checks). Starting new work runs it for every open feature.

## Rules that must hold

- A feature starts light; one approval covers the PRD and its acceptance criteria. Guarded by: evals/golden/18-light-by-default.json.
- A light PRD needs only Intent, Requirements and Out of scope; the full lane needs every section. Guarded by: tests/light-prd-weight.test.mjs.
- A light feature, a bug and a task start from the short templates (`templateFor`, scripts/lib.mjs) and starting one prints its whole path (`shortPath`, scripts/loop.mjs), so an agent does not read the command files to find the next step. Guarded by: tests/short-light-path.test.mjs, tests/short-bug-task-path.test.mjs.
- A destructive migration, a high-risk path, or a task naming a second repo cannot pass Build in the light lane. Guarded by: tests/lanes.test.mjs "the light lane refuses destructive migrations and high-risk paths: those need the full lane" and "issue #27: a task in a second repo moves light-lane work up to the full lane"; evals/golden/19-risk-leaves-the-light-lane.json.
- A schema change outside a data feature is refused until it is marked data. Guarded by: tests/lanes.test.mjs "a change to the schema must be marked as data work; an additive one stays in the light lane".
- A bug fix touches no dependencies, schema, CI or infra and stays small. Guarded by: tests/lanes.test.mjs "bug lane: no repro, no pass; too big, no pass; schema work is refused"; evals/golden/03-bug-stays-small.json.
- Only a person lightens a lane; moving to full during Build goes back to Design. Guarded by: tests/hooks.test.mjs "only a human lightens the lane; moving to full during Build goes back to Design".
- A bug, task or hotfix starts in the light lane, of its kind; work from before 0.13.0 with the kind as its lane reads the same. Guarded by: tests/two-lanes.test.mjs.
- Work closes from its merged PR only when it merged into a protected branch with every check green, and a PR from another branch only if it carries the spec; a person's close is kept for work that will not ship. Guarded by: tests/merged-closes-spec.test.mjs.
- Only a person declares a hotfix. Guarded by: tests/lanes.test.mjs "hotfix: only a human declares it; Build and Verify pass on checks, and a postmortem is due"; evals/golden/04-hotfix-is-human-declared.json.

## Gotchas

- Symptom: a bug or task request prints WARNING lines instead of refusing. Cause: in those lanes missing evidence is advisory, because the PR review is the check (ADR-0009, scripts/sdlc.mjs:539). Do: still fill the sections; the reviewer sees the gaps.
- Symptom: under autonomy a light feature jumps to full at Design by itself. Cause: with autonomy the move to full only adds checks, so the script makes it without a person (scripts/sdlc.mjs:570-579). Under the ADR-0010 default (no person gates) this is the normal path. Without autonomy the request is refused and a person moves it.
- Symptom: a data feature started long ago has no db-design.md. Cause: features without `state.dataDoc` keep the legacy section homes so their approvals hold (scripts/lib.mjs:85-86). Do: leave them.

## Related

- [[gates]]: who or what passes each stage.
- [[plugin-structure]]: where these files sit.
- docs/adr/0003-simple-default-path.md: why there is one spec gate and Build runs on checks.
- docs/adr/0009-light-feature-branches.md: why bug and task evidence only warns.

## Open questions

- None open. (Answered: a full or light feature opens its outcome follow-up when Verify completes, scripts/loop.mjs:263-273 via `outcomeFollowUp` at :217; bug, task and hotfix open none, :228.)
