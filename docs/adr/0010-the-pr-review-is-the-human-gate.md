# ADR-0010: The PR review is the human gate by default

Status: accepted
Date: 2026-12-14
Decided by: Arun (plugin owner), 2026-12-13, choosing "Slim to a checks kit" in the plugin review thread

## Context

The plugin review of 2026-12-13 (https://claude.ai/artifact/PbmifQMAeRYVAPVCR3yjyk, problem 4) found that a gate waiting for a person, and a feature's intent, can only be answered by a typed command at the start of a prompt or a click in the question tool (scripts/hooks/user-prompt.mjs, scripts/hooks/answers.mjs). A Claude project thread has neither: the person's message arrives inside the platform's envelope, and decisions come back as decision cards. So a feature in a project thread stopped at Define until the person went to a terminal. ADR-0007 already passes Define and Design on checks on a feature branch, ADR-0008 ends every lane at a raised PR, and autonomy (`sdlc autonomy on`) already showed that gates on checks plus the PR review keep the guards and the evidence.

## Options

- **No person gates by default; a repo opts back in with personGates or gateOwners:** might win: work finishes from any surface, and the PR review, which every surface reaches, is where a person decides. Might lose: the intent is written into the PRD by the agent from the person's words, not typed by them, so a misread intent is caught only at the PR.
- **Teach the hooks to read decision cards and project envelopes:** might win: people keep their gates in projects. Might lose: a peer Claude's relay looks much like the person's message, so it needs platform trust the plugin cannot verify.
- **Leave it:** might lose: the plugin cannot finish features in projects.

## Decision

No person gates by default. `autonomy()` (scripts/lib.mjs) returns a grant "by the PR review" when the repo has no AUTONOMY file, `personGates` is not true and `gateOwners` names nobody. Every request then passes on its checks, as under autonomy: the PRD must carry `## Intent`, risky work still moves itself to the full lane, and every guard stays. A repo that sets `personGates: true` or names `gateOwners` gets the person paths of ADR-0007 and before, answered in a terminal or with the question tool.

Confirmed by: tests/pr-is-the-gate.test.mjs.

## Consequences

- `sdlc status` says gates pass on their checks and the PR review decides, instead of an AUTONOMY line.
- The tests' helper repo names a gate owner, so the person paths keep their tests; tests of the branch rule set personGates.
- The typed-verb and question-tool recording stays for repos that opt in; retiring it is a later step of the slim.
