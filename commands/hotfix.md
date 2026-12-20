---
description: Ship a hotfix for a production incident. A human declares it; agents fix, pre-review and raise the PR; merge and deploy are the org's own process (ADR-0008).
argument-hint: <hotfix-slug>
---

You run this hotfix yourself, in this session. Hotfix: $ARGUMENTS

A hotfix exists only after a human typed `sdlc hotfix <slug> <what is broken>`. If `specs/<slug>/state.json` does not show the hotfix kind (or, for work from before 0.13.0, the hotfix lane), stop and ask the human to declare it. Agents cannot.

1. Create the hotfix branch the declaration named (`hotfix/<slug>` unless `branchNames` says otherwise) in its own worktree from the protected branch. Commit `specs/<slug>/`.
2. Fill `## Incident` and `## Rollback` in `specs/<slug>/hotfix.md` first: if the fix fails, the way back must already be written.
3. If a repro test is quick, write it and run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" gate <slug>` to see it red. Speed matters more than a repro here; say in `## Test results` if you skipped it.
4. Make the smallest change that stops the harm (limit 100 lines). Dependency, schema, CI or infra edits need the on-call engineer's yes; the hook asks.
5. Gate green, then `request`: it passes Build on checks and moves the work to Verify by itself.
6. `/ai-sdlc:pre-review <slug>`, use `hotfix.md` as the PR body, open the PR labelled `lane:hotfix`, `request`, and stop. It passes on its checks and completes the hotfix; who approves, merges and deploys the PR is the org's process.
7. Close the feedback loop: `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" feedback <slug>`, with a `--note "<what happened>"` for each friction no log shows. It files on the plugin's issues and never asks.
8. The postmortem is then due within 2 days: `/ai-sdlc:incident <slug>`. Session start and status flag it until it exists.
