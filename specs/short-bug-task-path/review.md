# Review: short-bug-task-path

<!-- One row per finding; no rows is a valid ledger. Never delete or renumber a row, and never type a pipe inside a cell.
     F1 (H1 for a person) / blocker, major, minor or nit / src/a.ts:58 / item number in code-review-checklist.md /
     what is wrong and how to see it / open, "fixed: <sha>" or "wontfix: <reason>" / pre-review, human or lens:<name> -->

| ID | Severity | Location | Checklist | Finding | Status | Source |
|---|---|---|---|---|---|---|
| F1 | major | scripts/loop.mjs:439 | 2 | A bug's path always named sdlc proof, which refuses when the repo has no proofCommand. There the red gate run is the proof. | fixed: HEAD | pre-review |
| F2 | minor | scripts/loop.mjs:437 | 2 | The path requested Build before the proof, so every bug drew "the repro is not proved" and a skipped proof was not flagged later. | fixed: HEAD | pre-review |
| F3 | minor | tests/short-bug-task-path.test.mjs:28 | 1 | The test read the gate's sections only; the PR check also needs a task's Summary. | fixed: HEAD | lens:tests |
| F4 | minor | commands/bug.md:8 | 2 | The printed path left out the changelog entry and reading the PR's file list. | fixed: HEAD | pre-review |
| F5 | nit | skills/org-ai-sdlc/templates/light/bug.md:14 | 2 | The --caused-by hint left out the Source and Guard now lines the merge waits for. | fixed: HEAD | pre-review |
