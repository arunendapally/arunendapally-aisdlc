# PRD: brownfield-assess

## Intent

- Change: "I want a process in our sdlc, I run that on brown field project, it identifies all issues using few code scanning tools, analyzes how much stale and venerable it is, prepares a golden tests suit to have good coverage. Nothing executes it just prepares a techinical backlog." (Arun, plugin owner, 2026-12-20)
- Smallest: one command, run on an existing repo, that scans it with free tools, scores how stale and how vulnerable it is, plans the golden tests, and writes a ranked technical backlog, changing nothing else
- Drop if: teams run it and never pick an item from the backlog it writes

## Problem

A team that takes over an existing product has no picture of what is wrong with it before it changes it: which dependencies are exploited, which runtimes are past end of life, which files change most and have no tests (research report: /mnt/project-files/brownfield-research/reports/Brownfield assessment process.md). The plugin's brownfield kind asks for "## Current system" and characterisation tests per feature (F1), but nothing assesses the whole repo once. Today a person runs scanners by hand, reads thousands of results and guesses an order.

## Users and jobs

- Tech lead taking over a brownfield repo: when I inherit a codebase, I want every known issue found and ranked, so I can plan the first sprints on evidence.
- Engineer about to change legacy code: when I pick a hotspot, I want the golden tests it needs written down first, so I change it without breaking behaviour nobody documented.
- Security lead: when a repo arrives, I want exploited vulnerabilities and leaked secrets at the top, so they are handled before anything else.

## Questions asked

- Q1: Does the process fix anything? A: No. "Nothing executes it just prepares a techinical backlog." (Arun, 2026-12-20)
- Q2: Which tools? A: "few code scanning tools"; the research picked free tools that need no paid licence, server or API key, because the plugin must run within a developer's Claude subscription (project memory, Arun).

## Constraints

- Free tools only, no paid API or API key (Arun, project memory: plugin must work within a dev's subscription quota).
- The plugin stops at a raised PR and never files tickets itself (ADR-0008; plan-roadmap Never).

## Assumptions

- A1: Scanners a developer has not installed are reported as gaps, not installed by the process. [unconfirmed]
- A2: Public exploit data (CISA KEV, FIRST EPSS) may be downloaded when online; an offline run skips it and says so. [unconfirmed]
- A3: Hotspots over the last 12 months of history are a fair proxy for where change and defects concentrate (Tornhill, in the research report). [unconfirmed]

## Requirements

- R1. (must) A person runs one assessment on an existing repo, and the repo's own files are unchanged afterwards. Needs: which files the repo had before.
- R2. (must) The assessment finds issues with each free scanner present for the repo's stacks, and names each missing scanner as a gap. Needs: which stacks the repo uses, which scanners are installed.
- R3. (must) A vulnerability that is known to be exploited, or a leaked secret, ranks above every other item. Needs: the public list of exploited vulnerabilities.
- R4. (must) The assessment reports how stale the repo is: runtimes past end of life and the files that change most. Needs: the repo's runtime versions, its change history.
- R5. (must) The assessment plans golden tests for the most changed files that have no tests, each with its technique, inputs and coverage target. Needs: which files have tests.
- R6. (must) The backlog groups findings into items a team can pick up, each with its evidence, priority arithmetic, effort and acceptance criteria. Needs: nothing new.
- R7. (must) A refactor of a file is ordered after the golden tests that protect it. Needs: nothing new.

## Non-functional requirements

- Performance: None, because it runs once per repo and its time is the scanners' own.
- Security and privacy: R3; a secret's value never appears in the output.
- Accessibility: None, because the output is markdown and JSON.
- Limits and quotas: None, because it calls no paid service.

## Never

- Never change, fix, upgrade or format the repo's code, dependencies or lockfiles.
- Never file an issue, ticket or alert in a tracker.
- Never print a secret's value.
- Never blend staleness and vulnerability into one grade: each number stands alone.

## Out of scope

- Writing or running the golden tests: the backlog items are built later, each through the light lane.
- Installing scanners: the gaps list says what to install.
- Reachability analysis beyond what a scanner reports: marked unknown.
- Uploading SARIF to GitHub code scanning: a person may do it from the merged file.

## Current system

- F1: The brownfield kind adds "## Current system" and characterisation tests to one feature (knowledge/lanes-and-kinds.md, scripts/lib.mjs KINDS); there is no repo-wide assessment.
- F2: scripts/codeql-scan.mjs already reads SARIF results into lines; it runs only CodeQL.

## Outcome metric

Metric: backlog items from an assessment that a team starts within 30 days
Baseline: none (no assessment today)
Target: at least the top three
Owner: Arun, plugin owner
Objective: brownfield repos start on evidence

## Open questions

- A1: who: Arun. Recommend: accept; installing tools is a change to the developer's machine.
- A2: who: Arun. Recommend: accept; only public CVE ids leave the machine, and --offline sends nothing.
- A3: who: Arun. Recommend: accept, with the window configurable.

## Definition of done

- [x] Open questions answered or owned
- [x] Every requirement has a scenario in acceptance.feature
- [x] N/A: UX design, the change has no screen
- [x] N/A: API or data needs, the change adds no API or data
- [x] Assumptions confirmed or owned
