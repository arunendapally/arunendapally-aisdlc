<!-- Stage 5 Verify. This file is the PR body. -->

## Summary

A light-lane PRD now needs only Intent, Requirements and Out of scope; the other sections, the Definition of done, assumption tags and non-functional lines are printed as warnings instead of refusing Define. The full lane is unchanged, acceptance.feature stays required, and a security need touching auth, payments or personal data still moves the work to the full lane, where the whole PRD is checked again.
Spec: specs/light-prd-weight/prd.md (R1 to R5). Item 1 of the Scrum/SAFe critic report, decided by Arun on 2026-12-15. Not in this PR: folding the lanes into two, short PR titles, and the other 0.13.0 items.

## Test results

Suite: 436 passed, 0 failed, 0 skipped (sdlc gate light-prd-weight on 647666f; baseline 431 before the change)
Golden evals: 29/29 pass (npm run eval)
New: tests/light-prd-weight.test.mjs (AC-1 to AC-6). Changed: tests/definition-of-done.test.mjs and tests/nonfunctional.test.mjs now prove the refusal in the full lane and the warning in the light lane; tests/do-later-defects.test.mjs checks the new stage-start line.
Removed, skipped or quarantined: none
Dogfooded: this item ran the light lane itself; its PRD has only Intent, Problem, Requirements and Out of scope, and Define passed with seven warnings.

## Pre-review

Risk: medium, because scripts/sdlc.mjs and scripts/lib.mjs change what the Define gate refuses
Open findings: 0 (nits left open: none; F2 wontfix)
Look here first: scripts/sdlc.mjs:582-590 and :668 (is it right that an open Definition of done item in a light PRD only warns?); skills/org-ai-sdlc/templates/prd.md (does the light-lane note read clearly at the top of the template?)
Lenses run: correctness, tests (mutation: removing `advisory: [1]` from LANES.light fails 3 of 5 new tests)
Revert: git revert of the merge commit; no data to back out
Checked mechanically: npm test, npm run eval, sdlc knowledge check (pages were already stale since d5ce467; this PR updates lanes-and-kinds and gates but does not re-verify the others)
Could not check: how the shorter PRD reads to a real Scrum team

## Not verified

A real team's light story through Define: only the tests and this item ran it.
Existing light features part-way through Define: they now get the lighter check on their next request; none were tried.

## Definition of done

- [x] Every acceptance criterion traced to a test
- [x] Gate green on this commit
- [x] Pre-review written, open findings 0
- [x] Not verified section filled in
