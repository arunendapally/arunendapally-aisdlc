# PRD: lint-in-gates

## Intent

- Change: "lets use feedback loop to learn, linting and code quality package with all the analyzers" (Arun, 2026-12-25)
- Smallest: "make sure we find things in build stage" (Arun, 2026-12-24)
- Drop if: "we will not over engineer and keep in mind about deminishing returns" (Arun, 2026-12-24)

## Problem

A repo that adopts the plugin gets a gate that runs its tests and nothing else: its own linter is not run, and a .NET repo has no analyzers beyond the few that are on by default. The two .NET catalog runs (2026-12-20, 2026-12-25) scored 5/5 on the build, but nothing in them would have caught a weak hash or a lost cancellation token.

## Users and jobs

- Agent building a feature: when I write a known kind of mistake, I want the build to stop me with the reason, so I fix it before a reviewer sees it.
- Team adopting the plugin: when I set up a repo, I want its checks switched on for me, so nobody has to choose rules.
- Plugin owner: when the same rule keeps stopping work, I want to hear about it, so the mistake is prevented or the rule is dropped.

## Constraints

- A rule earns its place by catching bugs; naming, layout and other taste stay out. (Arun, 2026-12-24)

## Assumptions

- A1: The coordinator's reading is right: the message is about repos that use the plugin, .NET first, since this repo has had a linter since PR 145. [unconfirmed]

## Requirements

- R1. (must) A new .NET repo that is set up with the plugin fails its gate on any compiler or analyzer finding, before a test runs. Needs: nothing new.
- R2. (must) Setting up a .NET repo gives it a readable list of its rules, each with the mistake it stops. Needs: nothing new.
- R3. (must) A repo that does not pass one of these checks today keeps a gate it can pass and is told what failed. Needs: the result of one try of each check.
- R4. (must) A rules file the repo already has is never changed. Needs: nothing new.
- R5. (must) A newly set up repo that has its own lint or type check gets it in its gate, before its tests. Needs: the checks the repo already declares.
- R6. (should) A rule that stops the build in two gate runs or more of a piece of work is reported by the feedback loop, by rule name and count only. Needs: which rules stopped each gate run.

## Non-functional requirements

- Performance: None, because the strict gate took 7.7 s on the catalog against 6.8 s for its tests alone.
- Security and privacy: R6
- Accessibility: None, because there is no screen.
- Limits and quotas: None, because each check is tried once at setup and is stopped after five minutes.

## Never

- Never change a gate a person has set.
- Never send code, paths or a private rule's name out of the repo it came from.

## Out of scope

- Third-party analyzer packages. Tried on the catalog and 16 planted mistakes, on top of these rules: SonarAnalyzer caught 4 more but raised 7 findings on good code, and its licence needs a company's own review; Roslynator caught 1 more; Meziantou and the Visual Studio threading analyzers caught none at their default levels.
- ESLint core and Ruff rule names in reports sent to another repo: a team's own rule can look the same, so they stay in the repo they came from. The .NET and typescript-eslint names are sent.
- A formatting check: it catches no bugs.
- Changing the gate of repos already set up: a person's choice.

## Outcome metric

Metric: analyzer findings that reach the review of a .NET autonomy run
Baseline: not measured; the second run's code has none under these rules (2026-12-25)
Target: none in the third run
Owner: Arun
Read on: 2027-01-31

## Open questions

- A1: who: Arun, at the PR. Recommend: accept.

## Definition of done

- [x] Open questions answered or owned
- [x] Every requirement has a scenario in acceptance.feature
- [x] N/A: no screen, so no UX design
- [x] N/A: no API or data change
- [x] Assumptions confirmed or owned
