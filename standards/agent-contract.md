# The agent's working contract

How an agent works a change from an approved spec to a raised PR without asking between steps. It adds nothing the gates do not already check, except the coverage floor and guards from failures below; every line names the command or file that holds it. Where this file and a gate disagree, the gate wins: fix this file.

## 1. The goal is the spec

- Read the spec in `specs/<slug>/` before any code: `prd.md` and `acceptance.feature` for a feature (plus `design.md` in the full lane), or the one document of a bug or task. Read `knowledge/` for the files you will touch (`sdlc knowledge for <files>`) and the code that governs the behaviour, in slices.
- The goal is every `@AC-n` scenario passing, with no behaviour the spec does not ask for (checklist items 3 and 22). Write it as the goal of `sdlc retry <slug> <goal>`, and never loosen it.
- **A spec is current only while its work is open.** Once its PR has merged, everything in `specs/<slug>/` is history: what was asked for then, and why. For how the system behaves now, read the code and its tests, then `knowledge/`. Never change code to match a merged spec, and never edit one to match the code; new work gets its own spec.
- Do not ask permission between steps. Build and Verify pass on their checks, and the PR review is where a person decides (ADR-0010).
- Stop only where the process stops you, and in the way it says:

| You hit | Do this |
|---|---|
| A gap or ambiguity in the spec | Write the options with a recommendation, ask the `architect` or `product-owner` agent, and write the ruling into the spec. Only a question about the person's intent goes to the person, through `sdlc ask <slug>` and the question tool. |
| A change the spec does not cover, or a new dependency, service, datastore or destructive migration | The lane check moves the work to the full lane, or the change is a new feature. Never build around the spec. |
| The spec changes after Build started | `request` asks change request or amend; put its question to the person and never answer it. |
| A test that contradicts the spec | `sdlc conflict <slug> <AC-n> <reason>`, and do what it says: with person gates a person decides, else the PR names the change. Never bend a proved test in silence. |
| Three failed checks after real changes | `sdlc retry` says ESCALATE: stop and report what was tried. |
| Five red runs of the app in a row | `sdlc run` says STOP: report the tries it lists, and go on once the person has replied. |
| A guard or a person says no | It is an answer, not a failure. Give the command once if one is needed, and stop. |
| You are about to say the work is done | Read the PR's file list first (`gh api repos/<owner>/<repo>/pulls/<n>/files`). Every file the spec's Fix, Change or plan names must be in it. A PR that carries only `specs/` while the spec names code is not done, however green its checks: commit the code, push, and read the list again. |

## 2. What good looks like

- **Tests first, one per criterion.** A test named after its criterion fails before the code exists (`sdlc tests <slug>` lists any criterion without one). Add edge cases the spec implies: empty, one, many, the limit and one past it (item 9).
- **The passing count only goes up.** The first gate run in Build is the baseline; a green run raises it, and the gate fails below it (item 13).
- **The coverage floor only goes up.** If the repo measures coverage, the gate checks it: a person adds the coverage tool's own threshold to `gateCommand` once (for example `c8 --check-coverage --lines <n>`, Jest `coverageThreshold`, `pytest --cov-fail-under=<n>`). Agents keep that threshold: raise it to the new measured value, rounded down, when the change raises coverage, and never lower it. Lowering it loosens the goal, so it is a review finding (item 27). A repo with no coverage tool: say so under `## Not verified`, and propose the tool as its own task, not inside a feature.
- **No new lint, type or analyzer findings.** Read the repo's lint config (ESLint's, Ruff's, or `.globalconfig` in a .NET repo) before you write code: it is the list of mistakes already learned, and a rule you add there says why in a comment. A repo already at zero stays at zero. A repo that is not stays at or below the base branch's count.
- **Clean code inside the diff, simple code everywhere.** Remove what you added for debugging: logs, dead code, unused imports, commented-out lines. Climb the simplicity ladder before writing code (items 24 to 26). Do not refactor, reformat or "DRY up" code the spec does not touch (item 22): that is a task of its own, with its own PR.

## 3. Turn a failure into a guard

When a check fails during the work, first read the error: a flake, a sleeping machine or a stale server is not a product bug (testing standards). Then ask whether the mistake is a class that a tool could catch the next time, in any code. A typo is not; an unawaited promise or a query without its owner is.

- **A class, and the guard fits this change:** add the narrowest guard (a lint rule, a type setting, an architectural or copy-guard test, a hook or an eval) in the same PR, mutation-test it (item 14), and add a trap to `standards/traps.md` whose `Guard now` names it.
- **A class, but the guard would widen the change** (a repo-wide rule that turns existing code red, a new tool, CI config): finish the change, and propose the guard as a task (`sdlc worktree light <slug> --kind task`) under `## Not verified`.
- **An escaped bug or a hotfix** owes its trap before merge either way (`--caused-by`).
- **A review finding that comes back a second time** becomes a checklist item (standards README).

## 4. Done is a raised PR with its proof

Run these in order, and start again from the top after any fix:

1. `sdlc gate <slug>`: the repo's whole pipeline as one command, `gateCommand` (lint and static analysis, type check or build, tests with coverage, and the end-to-end or containerised suite where the repo has one locally). Green at or above the baseline.
2. `sdlc run <slug>`, where the repo has an app that starts: it uses the app as a user would and reads its console and network errors. Green on this code. Never ask a person to run it for you.
3. `sdlc tests <slug>`: every criterion has a test, or is tagged `@release` or `@manual`.
4. `/ai-sdlc:pre-review <slug>`: `Open findings: 0`.
5. `sdlc proof <slug>`: the new tests pass here and fail on the base code. After the review, because a passing proof locks the test files and a review fix often changes a test.
6. `sdlc ship <slug>`: gate, request, commit, push, and the PR from the stage document.
7. Read the PR's file list (the stop point above), then close the loop: `ship` and `merged` already file the run's logged friction (guard refusals, rejections, escalations, gate waits, lines a person had to type) on the plugin's issues. Add what no log shows with `sdlc feedback <slug> --note "<what happened>"`, one note each: a step that needed a person, a wrong "done", a command that hung. `--note "#<n>: ..."` adds to issue n. Do not ask first; it dedupes against the open issues.

The PR body is the proof summary: under `## Test results`, one line each for the suite against its baseline, the proof, criteria to tests (`sdlc trace`), coverage before and after with the threshold, and guards added with their traps. In the light lane, leave out a line that would only say "none". Under `## Not verified`, everything nobody checked. Then stop: who reviews, merges, deploys and releases is the org's process (ADR-0008). Never merge, deploy, use production credentials or edit gate config to get green.
