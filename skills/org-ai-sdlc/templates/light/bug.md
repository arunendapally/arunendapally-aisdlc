<!-- The bug's one document and its PR body. Aim for 200 words: say each thing once, and leave out a line that would only say "none".
     Example lines are guidance: replace them. No change to dependencies, schema, CI or infrastructure in a bug fix. -->

## Repro

<!-- The failing test's file and name, and the steps in one line. -->

## Expected and actual

<!-- Two lines of observed values: Expected: ... and Actual: ... -->

## Root cause

<!-- Why, at its file:line. Opened with --caused-by: name the trap added to standards/traps.md, or the merge waits. -->

## Fix

<!-- What changed, in one or two sentences, and any choice the report left open. -->

## Test results

<!-- Example:
Repro: red on the base, green here (sdlc proof)
Suite: 141 passed (baseline 140) -->

## Pre-review

<!-- Keep each prefix as written: the gate reads them. Risk is medium for any code. Example:
Risk: medium
Open findings: 0
Look here first: src/stock.ts:31 (is one update for every row enough?)
Lenses run: correctness, tests
Revert: git revert of the merge; no data to back out -->

## Not verified

<!-- What nobody checked, one line each, or: None, because <reason>. -->
