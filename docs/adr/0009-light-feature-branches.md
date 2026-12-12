# ADR-0009: On a feature branch only the hard guards stop an agent

Status: accepted
Date: 2026-12-12
Decided by: Arun (plugin owner), 2026-12-12

## Context

A WSJF sweep session in this repo was held twice in one day by harmless commands: a read naming feature state, and a heredoc writing a doc that used the word "paused". Each hold stopped an unattended run until a person typed. Feature work happens on a branch in its own worktree and reaches main only through a PR that CI and a person review (ADR-0007, ADR-0008). In-session checks that repeat what the PR checks cost agents time and cost people interruptions, and catch nothing the PR would miss.

## Options

- **Keep only the hard guards on a feature branch, judge writes not words, hold only on security, and make the bug and task lanes' evidence advisory:** might win: the stops that remain are the ones a PR cannot undo. Might lose: a bug PR may arrive without a proved repro, and the reviewer has to notice.
- **Only fix each false refusal as it is reported:** might win: no change of principle. Might lose: the next word-match costs the next session, as this one did.
- **Drop every in-session gate on a feature branch:** might lose: the full lane's Define and Design evidence (intent, acceptance criteria, design review) exists to be read before Build, which a PR review is too late for.

## Decision

Keep only the hard guards on a feature branch, judge writes not words, hold only on security, and make the bug and task lanes' evidence advisory.

- Hard guards stay everywhere: push or commit to a protected branch, force push, merge, deploy and other human actions, production, secrets and secrets files, deleting outside the repo, piping a download into a shell, --no-verify, and a person's pause.
- The guardrail-command guard matches file paths (state.json, .ai-sdlc, settings.json, .github/workflows, CODEOWNERS), not the bare words PAUSED or BUDGET_FROZEN, which live under .ai-sdlc.
- On a branch that is not protected, a refusal counts towards the session hold (ADR-0004 F1, denialCap) only for secret, secrets-file and production. Every refusal still says it is an answer, not an error. On a protected branch the hold is unchanged.
- In the bug and task lanes, test-lock is off, and the request warns instead of refusing on empty document sections, a missing failing gate run and an unproved repro. The full and light lanes keep all three.
- ADR-0004 F1 and the test-lock decision are superseded for the cases above; everything else in them stands.

Confirmed by: tests/light-branches.test.mjs.

## Consequences

- Good: an agent on a feature branch is stopped only by what a PR could not undo.
- Downside: a bug or task PR can arrive with thin evidence; the PR body shows the warnings, and the reviewer sends it back.
- Risk: an agent may loop on a non-security refusal now that it is not held. The refusal text still tells it to stop; revisit if a run shows more than three repeats of one refusal.
