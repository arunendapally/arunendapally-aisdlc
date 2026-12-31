# PRD: run-tokens

## Intent

- Change: "find work, talk to customers and keep improving the product" (Arun, 2026-12-25)
- Smallest: show the tokens each run used, if a small change can do it (the coordinator's note on that message, from the research's second item)
- Drop if: "we will not over engineer and keep in mind about deminishing returns" (Arun, 2026-12-24)

## Problem

The plugin runs on a developer's Claude subscription, and developers drop spec-driven tools over the quota they use. Today nobody can see what one piece of work cost. In a comparison on 2026-12-25 three small tasks, each done twice, cost about 2.7 times as much with the plugin as without it (Claude Code's own list-price figure), and that had to be measured by hand.

## Changes since v1

- Whole turns count (A2, R3, AC-2). Version 1 counted only from the moment the work was opened until Verify completed, and on three real runs that missed 27% to 50% of the new input. Arun chose to amend the spec for it (2026-12-31).
- A turn shared by two pieces of work is out of scope, and says so.

## Users and jobs

- Developer on a subscription: when a piece of work ends, I want to see what it used, so I can judge whether the process was worth it.
- Team lead running a pilot: when I read the flow numbers, I want the tokens beside the hours, so I can compare them with the team's other work.

## Constraints

- No API key and no billing data: only what is already on the developer's machine. (project memory, Arun)

## Assumptions

- A1: Claude Code keeps its session transcripts under `~/.claude/projects` (or `CLAUDE_CONFIG_DIR`), one JSON line per message with its branch, session, time and token usage. Checked on 2.1.358. It is not a documented format, so a change there must end in "not found", never in a wrong number or a crash. [confirmed]
- A2: A session counts for a piece of work when it was on that work's branch or ran the plugin's CLI for it, and its whole turns count, from the message that led to the work being opened to the end of the turn that completed Verify. Counting only from the opening to the completion missed 27% to 50% of three real runs' new input. Widened during testing; Arun chose to amend the spec for it on a decision card (2026-12-31). [confirmed]

## Requirements

- R1. (must) A developer can see how many tokens one piece of work used, split into new input, cache reads and output. Needs: the sessions that did the work.
- R2. (must) The number covers the helper agents the work started, and counts each answer once. Needs: the helpers' own sessions.
- R3. (must) Turns before and after the work, and sessions that did not do it, are not counted. Needs: when the work was opened and completed, and its branch.
- R4. (must) When the sessions are not on this machine, the developer is told so, and no number is shown.
- R5. (should) The number is shown when the pull request is raised, without asking for it.

## Non-functional requirements

- Performance: None, because it reads only session files changed since the work was opened, and only when metrics are asked for or a PR is raised.
- Security and privacy: None, because only counts are read out of a session: no message text is printed, stored or sent.
- Accessibility: None, because it is a line of terminal text.
- Limits and quotas: None, because it calls no service.

## Out of scope

- Prices: a subscription has no price per token.
- Putting the number in the PR body or sending it anywhere.
- Adding up the sessions of several machines.
- Splitting a turn between two pieces of work done in it: each is shown the whole turn.
- A budget or a limit that stops work.

## Outcome metric

Metric: None, because it is a measuring tool; what it shows feeds the next comparison.

## Open questions

- None.

## Definition of done

- [x] Open questions answered or owned
- [x] Every requirement has a scenario in acceptance.feature
- [x] N/A: no screen, so no UX design
- [x] N/A: no API or data change
- [x] Assumptions confirmed or owned
