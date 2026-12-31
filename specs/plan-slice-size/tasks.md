# Tasks: plan-slice-size

Spec: specs/plan-slice-size/prd.md, specs/plan-slice-size/acceptance.feature

## Approach

`scripts/slices.mjs` judges one slice line; `sdlc init --capability` refuses on it before creating anything, and `sdlc status` prints the same problems for slices placed now and not started. It runs at the start, not at Build, because the PR line limit already finds an oversized slice, but only once the code is written.
The size is an estimate: 60k tokens for the work itself, plus the slice's files at 2.3 characters a token, at most 10k a file (big files are read in parts) and 3k for a file not written yet. 60k comes from the runs of 2026-12-25 (a session starts at about 25k; a small feature added 40k to 78k); 2.3 was measured on this repo's tool output. The limit is `sliceTokens`, 100k, half of a 200k context.
The arguable choice: estimating from files the plan names, not asking the agent for a number. An agent's own guess cannot be checked; a file list can, in the review.
