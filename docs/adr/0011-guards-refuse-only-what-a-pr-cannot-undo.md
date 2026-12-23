# ADR-0011: Guards refuse only what a PR cannot undo

Status: accepted
Date: 2026-12-21
Decided by: Arun (plugin owner), 2026-12-21, on a call and then in writing ("Yes, please"), in the project thread "Replace guards with permissions and PR gates"

## Context

ADR-0010 made the PR review the human gate: specs, the required checks, the review and the person's merge decide what reaches main. The pre-tool hook still refused ordinary steps of a change, each refusal final: staging the prompt hook's file, a commit message or script that named a state or settings file, `--no-verify`, a local commit on main, code before Build, a plan before Define, a PRD before the intent, a bug fix touching a dependency, an edit to a proved test. On 2026-12-21 a `git add` of the prompt hook was refused, so a reviewed fix (PR 125) sat unpushed until Arun typed it.

## Options

- **Refuse only what a PR cannot undo; put the hard limits in Claude Code permission rules:** might win: normal work finishes without a hand-back, and the limits read like every other Claude Code limit. Might lose: a change the old guard stopped early (a plan before Define, an edited proved test) is caught later, at the gate or the review.
- **Keep the guards and keep adding exceptions (guard-friction, guard-false-blocks):** might lose: every exception is another pattern to get wrong, and the refusals kept coming.
- **Drop the hook entirely:** might lose: secrets, force pushes and deletes outside the repo cannot be undone by a PR, and permission rules cannot scan text for a secret.

## Decision

The pre-tool hook refuses only: a secret in a command or a written file; a force push or a push to a protected branch; a tree delete outside the repo; a secrets file read or written; a download piped into a shell; a production command that is not a read-only probe; a deploy, publish, merge or release command; a command that runs a person's verb (judged where a command starts, so a message, a file or `git add` that names one is never refused); a shell or Write-tool write whose target is a guardrail, CI or ownership file, and any program that names Claude's own settings file (its targets cannot be seen, and a loosened permission takes effect before any review); a gate question an agent fills in; a pause; the MCP rules (unchanged). It keeps the read-slices advice, house style and `.only` refusals, which cost one retry and never a hand-back.

Removed, because the PR gates catch them: no-verify, commit on a protected branch, the text check on guardrail names, start-first, code-before-build, artefact-order, intent-first, bug-scope, hotfix-scope, test-lock (the proof's file hashes still refuse a changed locked test at Verify), skipped-test (the test floor), deploy-in-script, and the CI and high-risk asks.

`sdlc init-repo` writes Claude Code permission rules into `.claude/settings.json` (scripts/permissions.mjs), added to whatever the file holds: deny reading or editing secrets files, force pushes, pushes to the protected branches, deploy, publish, merge and release commands, and an agent editing its own settings; ask before an edit of CI, ownership, agent config and the repo's high-risk paths. Plugins cannot ship permission rules, so the setup command writes them.

## Consequences

- Fewer refusals in normal work; the feedback loop's guard counts should show it (outcome metric in specs/guard-permissions/prd.md).
- A repo that has not re-run `sdlc init-repo` has no CI or high-risk asks until it does.
- An inline program that rewrites a state file is no longer refused; the PR diff shows it, and the gates read state through the CLI.
