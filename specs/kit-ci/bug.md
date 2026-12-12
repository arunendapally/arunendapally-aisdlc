<!-- Bug lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. Gate: a CODEOWNER engineer, asked with "sdlc ask <feature>"; under autonomy it passes on its checks.
     One file from start to merge, and the PR body. Build passes on checks: the repro red before the fix,
     the gate green after, under the line limit (tasks.md Budget), and no change to dependency manifests,
     migrations, .github, infra or terraform (those make it a feature). Write Repro and Expected and actual
     before any fix.
     A required section with only a comment in it is empty, and the gate refuses it. Keep every "## " heading
     exactly as written; never start a line with "# " or "## " inside a section.
     Every line states a fact with its source: a test, a command run on this commit, a file:line or a link;
     end one you did not check with [unconfirmed]. -->

## Repro

Test: tests/kit-ci.test.mjs (five tests, one per kit finding)
Steps: in a Node repo with no package-lock.json and a GitHub remote, run "sdlc init-repo --ci", open a PR, edit its body, then submit a review
Report: specs/repo-setup/review.md F1, F2, F4, F5, F6, fixed in this repo's own .github but not in templates/repo (Todoist 6j4Q5p7Gq6RcmHJ9)

## Expected and actual

Expected: the kit's checks go green on a plain PR, rerun when the body is edited, stay green after a review, and CODEOWNERS names a real owner
Actual: test-levels runs npm scripts the repo lacks and npm ci with no lockfile; an edited body does not rerun pr-body; a review turns secrets and dependencies red; CODEOWNERS names only @your-org placeholders, which GitHub ignores

## Root cause

templates/repo/.github was written for a full Node stack with a lockfile, every test script and a GitHub org with teams, and was never run on a repo without them. The repo-setup fixes went into this repo's .github only.
Trap: a fix made in a copy (this repo's .github) and not in its source (templates/repo)

## Fix

templates/repo/.github/workflows/test-levels.yml: npm install when there is no lockfile, no setup-node npm cache, every npm run with --if-present, and the api and e2e levels skip when the repo has no Postman collection or Playwright config (F1, F2).
templates/repo/.github/workflows/ai-sdlc-gate.yml: pull_request types include edited (F5); secrets and dependencies run only on pull_request (F4); the gate job installs without a lockfile (F2).
scripts/sdlc.mjs init-repo: with --ci, CODEOWNERS gets the GitHub owner of origin in place of the @your-org teams, or a line saying the placeholders remain (F6).
Left alone: F3 (gate-approvals in a one-person repo) and nits F7 and F8, which the Todoist task does not list.

## Test results

Repro: tests/kit-ci.test.mjs red on the base, green here (sdlc proof kit-ci, against a2e2f92)
Suite: 389 passing, 0 failed (baseline 389) (sdlc gate kit-ci)
Gate: green, PR size 63 of 200 code lines
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because templates/repo/.github and CODEOWNERS are the CI every new repo starts from
Open findings: 0
Look here first: scripts/sdlc.mjs:1311 (one owner for every path: right for a personal repo, but should an org keep its teams?); templates/repo/.github/workflows/test-levels.yml:44 (skipping api and e2e when their files are absent: could a repo silently lose a level it meant to have?)
Lenses run: correctness, security, tests, simplicity
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the repro fails on the base (sdlc proof); suite green; no secrets; changelog fragment present
Could not check: the workflows on GitHub Actions

## Not verified

The template workflows on GitHub Actions: tests read the YAML text; no repo ran them.
An org remote: CODEOWNERS then names the org, which GitHub may not accept as an owner; teams still need a person to set.
