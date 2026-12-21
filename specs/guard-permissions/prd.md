# PRD: guard-permissions

## Intent

- Change: "specs, required tests, PR review and his merge already gate main, so the guard should stop blocking normal work such as staging hook files" (Arun, voice call 2026-12-21, confirmed "Yes, please" in writing)
- Smallest: keep blocks only for irreversible local actions a PR cannot undo (secrets in commits, force-push, deleting outside the repo, reading secret files), as Claude Code permission deny and ask rules where possible, and hooks only for what permissions cannot express (secret scanning)
- Drop if: a guard that is removed lets through something the PR review and the required checks cannot catch or undo

## Problem

The pre-tool guard refuses ordinary steps of a change: staging a hook file, a commit message or shell edit that names a settings or state file, code written before a stage, a test file the proof locked. Each refusal is final and costs a hand-back to Arun (PR 125, 2026-12-21: `git add` of the prompt hook was refused, so the fix sat unpushed). The PR review, the required checks and Arun's merge already decide what reaches main (ADR-0010).

## Users and jobs

- Agent working a change: when I stage, commit and edit files on a feature branch, I want only truly dangerous steps refused, so I can finish the change and raise the PR without a person typing for me.
- Person reviewing the PR: when the agent is done, I want every change in the diff and on the checks, so I decide at the PR, not in the middle of the work.
- Team adopting the plugin: when I set up a repo, I want its hard limits in Claude Code's own permission settings, so they read and work like every other Claude Code limit.

## Questions asked

- Q1: Which blocks stay? A: only irreversible local actions a PR cannot undo: secrets in commits, force-push, deleting outside the repo, reading secret files; deploys, publishes and merges stay refused (repo rules). (Arun, 2026-12-21, through the coordinator)

## Constraints

- Hard limits are Claude Code permission deny and ask rules where those can say them; a hook stays only for what a rule cannot express, such as scanning text for secrets. (Arun, 2026-12-21)
- The work ends at a raised PR; main takes only PRs. (repo rules)

## Assumptions

- A1: Claude Code plugins cannot ship permission rules themselves, so a repo gets them from the plugin's setup command. [unconfirmed]
- A2: Every change the removed guards used to stop shows in the PR diff or fails a required check. [unconfirmed]

## Requirements

- R1. (must) An agent on a feature branch can stage and commit any file of the repo, whatever its path or the words in its message, without a refusal. Needs: nothing new.
- R2. (must) An agent can write code, tests and spec documents in any order on a feature branch; the gates at the PR judge the result. Needs: nothing new.
- R3. (must) A command or written file that carries a secret is still refused, and the session still cannot finish with one in its added lines. Needs: nothing new.
- R4. (must) A force push, a tree delete outside the repo, a read or write of a secrets file, piping a download into a shell, a production command that is not a read-only probe, and a deploy, publish, merge or release command are still refused. Needs: nothing new.
- R5. (must) Setting up a repo adds Claude Code permission rules that deny reading and editing secrets files, force pushes, pushes to the protected branches, and deploy, publish, merge and release commands, and that deny an agent editing its own permission settings. Needs: the repo's protected branches.
- R6. (should) Setting up a repo adds permission rules that ask a person before an edit of CI, ownership, agent or guardrail config files and of the repo's high-risk paths. Needs: the repo's high-risk paths.
- R7. (must) Setting up a repo that already has Claude Code settings keeps every setting and rule it had and adds only the missing rules. Needs: nothing new.

## Non-functional requirements

- Performance: None, because the guard only does less work per tool call.
- Security and privacy: R3, R4, R5
- Accessibility: None, because there is no screen.
- Limits and quotas: None, because nothing new is stored or called.

## Never

- Never let an agent change its own permission settings without a person.
- Never describe a removed guard as still protecting anything.

## Out of scope

- The MCP tool guard (merge, deploy and settings-shaped MCP actions, browser tools): unchanged here; a later change can move it to an explicit tool list.
- Recording a person's decision (the prompt hook and the question tool): unchanged, except that naming its file is no longer refused.
- The read-slices advice for large files: kept; it is never counted toward the hold and has its own golden task (F2).
- Branch protection on GitHub: the repo's own settings, made by a person.

## Outcome metric

Metric: guard refusals of non-security rules per merged PR, read from .ai-sdlc/audit.jsonl and the feedback issues
Baseline: PR 125 needed a person to run a commit the guard refused (2026-12-21)
Target: none outside the kept security rules over the next ten merged PRs
Owner: Arun
Read on: 2027-01-31

## Open questions

- A1: who: the architect, from the Claude Code docs. Recommend: write the rules into the repo's .claude/settings.json from `sdlc init-repo`.
- A2: who: Arun, at the PR review. Recommend: accept; the review sees every file and the required checks run every test.

## Definition of done

- [x] Open questions answered or owned
- [x] Every requirement has a scenario in acceptance.feature
- [x] N/A: no screen, so no UX design
- [x] N/A: no API or data change
- [x] Assumptions confirmed or owned
