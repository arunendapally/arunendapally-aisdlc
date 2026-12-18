# PRD: two-lanes

## Intent

- Change: fold the lanes into two, light and full; bug, task and hotfix become kinds of the light lane that keep their one document (bug.md etc.) and start at Build
- Smallest: bug and task documents, checks and evals stay as they are; only the lane table and how work is named change
- Drop if: teams can no longer tell a bug's PR from a feature's at a glance (Arun chose "Kinds of the light lane" on 2026-12-18)

## Problem

The plugin has five lanes (full, light, bug, task, hotfix), and a new user has to learn all five before opening any work. The plugin review of 2026-12-13 recommended two (https://claude.ai/artifact/PbmifQMAeRYVAPVCR3yjyk, recommendation step 5), and Arun chose to fold them in 0.13.0.

## Users and jobs

- Developer: when I open a bug, I want to know it is light-lane work, so I learn two lanes and a few kinds instead of five lanes.
- Reviewer: when I scan the PR list, I want the lane and the kind as labels, so I can filter bugs from features.

## Questions asked

- Q1: Fold bug, task and hotfix how? A: Kinds of the light lane, keeping their one document and starting at Build. (Arun, decision card, 2026-12-18)

## Assumptions

- A1: Existing work in repos that use the plugin stores the kind as its lane and must keep working. [unconfirmed]
- A2: Repos that set maxPrLines, reviewSlaHours or branchNames for bug, task or hotfix keep those keys. [unconfirmed]

## Requirements

- R1. (must) A bug, task or hotfix starts in the light lane, of its kind, at Build, with its one document. Needs: which kind of work it is.
- R2. (must) Work started before 0.13.0, whose lane is bug, task or hotfix, runs the same stages and checks as before. Needs: nothing new.
- R3. (must) A bug, task or hotfix kind cannot be added to work already started. Needs: nothing new.
- R4. (must) People see the lane and the kind together, for example "light lane (bug)", and a PR carries a lane label and a kind label. Needs: nothing new.
- R5. (should) A bug keeps its 200-line limit, 8-hour review deadline and bugfix/ branch prefix. Needs: nothing new.

## Non-functional requirements

- Performance: None, because only how state is read changes
- Security and privacy: None, because no new data is stored or sent
- Accessibility: None, because there is no new screen
- Limits and quotas: R5

## Never

- Never let the light lane's Define or a PRD be required of a bug, task or hotfix.
- Never change who may declare a hotfix: only a person.

## Out of scope

- Renaming the bug, task and hotfix commands: they stay as shortcuts.
- Slimming the agents: a later 0.13.0 slice.
- Rewriting the state of work started before 0.13.0: it is read as is (R2).

## Outcome metric

Metric: None, because this is a plugin change with no product users to measure; the PR review judges it.

## Open questions

- A1: who: Arun. Recommend: keep reading the old lane values (R2), as this does.
- A2: who: Arun. Recommend: keep the keys by kind, as this does.

## Definition of done

- [x] Open questions answered or owned
- [x] Every requirement has a scenario in acceptance.feature
- N/A: no screen in this change
- N/A: no API or data change
- [x] Assumptions confirmed or owned
