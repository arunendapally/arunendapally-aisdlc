# PRD: light-prd-weight

<!-- Light lane: only Intent, Requirements and Out of scope are required. This PRD is the first one written under that rule. -->

## Intent

- Change: in 0.13.0 the light-lane PRD requires only Intent, Requirements and Out of scope; other sections warn
- Smallest: the full lane keeps all of its sections
- Drop if: teams start shipping light work whose PR review cannot tell why it was built (Arun, 2026-12-15, deciding item 1 of the Scrum/SAFe critic report)

## Problem

A light story costs a 137-line PRD before any code: ten required sections, five Definition of done ticks and four non-functional lines (Scrum/SAFe critic report, item 1, https://claude.ai/artifact/NkNmCu6pRRUY4eXJcpJjYq). A Scrum team already has the story and its acceptance criteria in its tracker.

## Requirements

- R1. (must) A light-lane feature passes Define with only Intent, Requirements and Out of scope filled in, plus its acceptance criteria. Needs: which lane the feature is in.
- R2. (must) In the light lane, each other PRD section, an open Definition of done item, an untagged assumption or a missing non-functional line is named as a warning when Define is requested. Needs: nothing new.
- R3. (must) A light-lane feature with no Requirements or no Out of scope is refused at Define. Needs: nothing new.
- R4. (must) A full-lane feature is refused at Define for any missing PRD section, as before. Needs: nothing new.
- R5. (must) A light-lane feature whose security need touches auth, payments or personal data still needs the full lane. Needs: nothing new.

## Out of scope

- Dropping acceptance.feature from the light lane: it stays required, since it is what traces requirements to tests.
- Folding the bug, task and hotfix lanes into two lanes: a later 0.13.0 slice, waiting on Arun's choice.
- Changing the full lane's PRD: unchanged.

## Changes since v1

- AC-6 now says the work moves to the full lane: under autonomy the script moves it rather than refusing, which the test showed. No requirement changed.
