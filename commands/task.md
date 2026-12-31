---
description: A small change users would not notice (dependency bump, config, refactor, docs, tooling). One document, gate on checks, and the PR review is the only human gate.
argument-hint: <task-slug> [what to change]
---

You do this task yourself, in this session. Task: $ARGUMENTS

Step 1 prints every step to the raised PR. Follow those, and use the rest of this list when one is unclear or refused. After the PR, do step 7.

1. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" worktree task <task-slug>`: it creates the repo's task branch (`chore/<task-slug>` unless `branchNames` says otherwise; add `--ticket <id>` when there is one) in its own worktree and starts the task there. Work inside it.
2. Commit `specs/<task-slug>/`.
3. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" gate <task-slug>` before any change: it records the baseline.
4. Make the change. Fill `## Change`, `## Why` and `## Behaviour change`. If behaviour changes, stop: it is a bug or a feature (open it with `sdlc worktree <light|full> <slug> [--kind bug|task]`).
5. Gate green at or above the baseline, then `request`: it passes Build on checks and moves the work to Verify by itself.
6. `/ai-sdlc:pre-review <task-slug>`, then `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" ship <task-slug>` (gate, Build and Verify on checks, commit, push, PR from `task.md` labelled `lane:task`), and stop. If the repo keeps a `CHANGELOG.md`, write the entry as `changelog.d/<slug>.md`, never in `CHANGELOG.md` itself, so parallel PRs do not conflict; `sdlc changelog` folds the fragments in at release. Where the repo's own rules say how its changelog is kept (for example CHANGELOG.md in the same commit), follow those instead. Limit 200 changed lines; review deadline 8h.
7. Read the PR's file list and check the change is in it, then close the feedback loop: `ship` filed the run's logged friction on the plugin's issues; add what no log shows with `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" feedback <task-slug> --note "<what happened>"`. Do not ask first.
