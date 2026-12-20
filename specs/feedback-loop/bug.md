<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBEvgeyd35CAQ1KM77LcnF19)_

## Repro

Test: tests/feedback-loop.test.mjs "the repro: guard refusals in a run are filed as one issue per guard, with a marker to dedupe on"
Steps: start bug work in a product repo; two guard refusals happen during the run; the run ends
Report: Arun, in the project thread: "shall we make sure after every end of the process we do the feedback loop and update the aisdlc issues". Today's lessons (#119 to #124) reached the plugin's issues only because a person asked a thread to file them by hand.

## Expected and actual

Expected: every run that ends a piece of work (ship, merged, assess) files the friction it met on the plugin's issues without asking anyone, commenting on an open issue instead of opening a duplicate.
Actual: friction is written to the audit log of the repo it happened in and goes nowhere. `sdlc retro` reads it only when someone runs it, and proposes a PR rather than recording issues; the agent's own observations (a wrong "done", a step that needed a person) are recorded nowhere.

## Root cause

scripts/sdlc.mjs `ship`, `merged` and `assess` end the run without reading what the run cost; the only reader of the audit log, scripts/retro.mjs `collect`, is a separate manual step aimed at a plugin PR, not at the issue tracker.
Trap: a feedback loop that depends on someone remembering to run it is not a loop (the lessons of 2026-12-20 were found, then nearly lost, the same way).

## Fix

- scripts/feedback.mjs (new): `collectFriction` reads the audit log since the last feedback run (or since the work started): guard refusals grouped by guard, rejections by gate, lines a person typed by verb; and the features' states: escalations past the retry cap, gates that waited past their deadline. Agent notes (`--note`) add what no log shows; `#n: text` names an issue. `planFiling` dedupes against the open issues: the `<!-- ai-sdlc-feedback: key -->` marker first, then the issue a note names, then a title that says the same thing; otherwise a new issue. `runFeedback` reads the open issues through REST, comments or opens through `gh api`, audits a `feedback` event so the next run reports only what came after, and never fails.
- Privacy: filing from a product repo to another repo sends guard names, stages, verbs and counts only, never command text, rejection words, paths, the repo or the feature. Detail goes only to the repo's own issues.
- scripts/sdlc.mjs: `ship`, `merged` (for work it closed) and `assess` end with the loop; new `sdlc feedback [slug] [--note <text>]... [--dry-run]`. `feedbackRepo` in config picks the target (default the plugin's repo); `""` turns it off.
- scripts/retro.mjs: `readAudit` exported for reuse.
- standards/agent-contract.md (and the repo template copy): a stop point to read the PR's file list before saying work is done (#120), and step 6, the feedback loop with notes.
- commands bug, task, verify, hotfix, assess and retro; the org-ai-sdlc skill; docs/getting-started.md; knowledge/plugin-structure.md; changelog.d/feedback-loop.md.
- tests/helpers.mjs turns the loop off in every test (`AI_SDLC_FEEDBACK=off`), so the suite never files a real issue; the new tests turn it on against a stand-in gh.
- Filed by hand with this change, deduped against #89: #119 ship commits only specs, #120 PR file list before done, #121 hook files cannot be committed, #122 intent from a thread, #123 code with no open spec, #124 gates ask for what evidence proves.

## Test results

Repro: tests/feedback-loop.test.mjs red on the base (196adf4, module missing, recorded by `sdlc gate feedback-loop` before the fix), 8 of 8 green on this commit
Suite: 477 passing, 0 failed (baseline 469 before the new tests)
Gate: green, PR size 185 of 200 code lines (`sdlc gate feedback-loop`)
Removed, skipped or quarantined: none

## Pre-review

## Not verified

A live run against github.com: the filing was tested against a stand-in gh only. The six issues above were filed by hand with `gh api`, not by the new command.
Label creation: an agent's `gh api .../labels` POST is refused by the guard as human-action, so the `feedback` label may not exist; the new code retries without the label when GitHub refuses it [unconfirmed against GitHub's behaviour for a missing label].
Title matching is a word-overlap heuristic; it can miss a duplicate worded differently, or match an unrelated issue that shares most words. The marker is the reliable path; the retro still reads every feedback issue.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp6WukfWgs4hmMMnVT7
