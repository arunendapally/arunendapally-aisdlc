---
description: Fix a bug: light-lane work of the bug kind. One document, repro test first, small diff, and the PR review is the only human gate.
argument-hint: <bug-slug> [what is wrong]
---

You fix this bug yourself, in this session. Bug: $ARGUMENTS

Step 1 prints every step to the raised PR. Follow those, and use the rest of this list when one is unclear or refused. After the PR, do step 9.

1. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" worktree bug <bug-slug>` (add `--issue <n>` to fill the Report line from a GitHub issue): it creates the repo's bug branch (`bugfix/<bug-slug>` unless `branchNames` says otherwise; add `--ticket <id>` when the bug has a tracker id) in its own worktree from the default branch and starts the bug there. Work inside that worktree.
2. Commit `specs/<bug-slug>/`. If the bug came from work shipped through this process, add `--caused-by <that-feature>` to that command: it charges the escape to the gates that let it through.
3. Fill `## Repro`, `## Expected and actual` and `## Root cause` in `specs/<bug-slug>/bug.md`.
4. Write the test that reproduces it. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" gate <bug-slug>`: it must go red. That run records the repro.
5. Make the smallest change that turns it green. No dependency, schema, CI or infrastructure changes; the hooks refuse them in this lane, except a version-only bump of `package.json` with the Edit tool. If the fix needs them, stop: it is a feature (open it with `sdlc worktree <light|full> <slug> [--kind bug|task]`).
6. Run the gate again until green and at or above the baseline (cap 3, `sdlc.mjs retry <bug-slug> fix`). Fill `## Fix` and `## Test results`. When a user meets the bug in the running app, run it like a user too: `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" run <bug-slug>` (`/ai-sdlc:build`, step 3).
7. `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" request <bug-slug>` passes the Build gate on checks and moves the bug to Verify by itself.
8. Run `/ai-sdlc:pre-review <bug-slug>`, then `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" ship <bug-slug>`: it runs the gate, passes Build and Verify on their checks, commits `specs/<bug-slug>/`, pushes and opens the PR from `bug.md` labelled `lane:bug`. If the repo keeps a `CHANGELOG.md`, write the entry as `changelog.d/<slug>.md`, never in `CHANGELOG.md` itself, so parallel PRs do not conflict; `sdlc changelog` folds the fragments in at release. Where the repo's own rules say how its changelog is kept (for example CHANGELOG.md in the same commit), follow those instead. Stop there: review and merge are the org's (ADR-0008). Independent bugs can each run in their own worktree at the same time.

9. Read the PR's file list and check the fix is in it, then close the feedback loop: `ship` filed the run's logged friction on the plugin's issues; add what no log shows with `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" feedback <bug-slug> --note "<what happened>"` (`standards/agent-contract.md`, section 4). Do not ask first.

If the diff is over the bug limit (200 lines), split it or make it a feature.
