<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB3g53eu9zz72ELCKSrsg3Ln)_

## Summary

A team taking over an existing repo can now run `/ai-sdlc:assess` (or `sdlc assess`) once. It runs the free scanners installed for the repo's stacks (Gitleaks, OSV-Scanner, Opengrep, Trivy, scc), finds hotspots from 12 months of git history, checks pinned runtimes against end-of-life data, and ranks vulnerabilities by CISA KEV, then EPSS, then severity. It plans golden tests for the hotspots with no tests and writes `docs/assessment/<date>/`. That folder holds a health card (separate numbers, no blended grade), a golden test plan, and a ranked backlog in markdown, JSON and CSV. Each item carries its evidence, score arithmetic, effort and acceptance criteria, and a refactor waits for its golden tests. Nothing is fixed, upgraded or filed. A secret's value is never printed. A run that changes anything outside its folder fails.
Spec: specs/brownfield-assess/prd.md (R1 to R7). The tool choices and scoring come from the research report in the project files ("Brownfield assessment process"). Not in this PR: writing or running the golden tests (each becomes light-lane work), installing scanners (gaps are backlog items), and reachability beyond what a scanner reports.

## Test results

Suite: 469 passed, 0 failed (baseline 459 on a9d52dc), from sdlc gate brownfield-assess
Golden evals: 29/29 pass
New tests: tests/brownfield-assess.test.mjs (AC-1 to AC-8, plus a real OSV-Scanner SARIF shape and a scanner that edits a modified file)
Real run: this repo with gitleaks, osv-scanner 2.8.0 and scc 3.7.0 installed. It found the test fixture key in tests/hooks.test.mjs as P0 (redacted), named opengrep and trivy as gaps, and left git status clean.
Real run: a fixture repo with lodash 4.17.15 and OSV-Scanner's offline database (SARIF passed in with --from). It produced one item, "Upgrade lodash (5 vulnerabilities)", with 5 fingerprints.
Coverage: no coverage tool in this repo
Guards added: none
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because scripts/assess.mjs is new code that spawns scanners and makes network calls
Open findings: 0 (F4 wontfix with reason)
Look here first: scripts/assess.mjs:60 (are the P0 to P3 bands and the KEV, then EPSS 0.1, then severity 7 order the policy we want as the default?), scripts/assess.mjs:134 (score weights are a proposal: value + time + enables, x2 for hotspots, divided by T-shirt size), commands/assess.md step 1 (Opengrep runs with --config auto, which fetches Semgrep-maintained rules under the Semgrep Rules License: fine for internal use, not for redistribution)
Lenses run: correctness, security, tests
Revert: git revert of the merge; nothing else reads the new script
Checked mechanically: checklist 1, 2, 9, 12, 13, 21, 22, 24 (no dependency added); the new tests failed before scripts/assess.mjs existed (module not found on a9d52dc); every packet signal cleared
Could not check: online EPSS and endoflife.date calls (this session's network blocks api.first.org and endoflife.date); Opengrep and Trivy runs (not installable here)

## Not verified

EPSS (api.first.org) and end-of-life lookups (endoflife.date) were never called live: the session's network blocks both hosts. The code paths are written to the published APIs and report "could not be fetched" when a call fails.
CISA KEV came from the GitHub mirror (cisagov/kev-data) here, because cisa.gov is blocked; the CISA URL itself is unverified.
Opengrep and Trivy were not run: neither could be installed in this session. Their arguments follow their docs, not a run.
OSV-Scanner online matching (api.osv.dev) was blocked; the run used its offline database. With the API blocked the scanner exits 127, and the health card now says its findings may be incomplete.
Windows: not run there. The scanners are spawned by name, so on Windows they must be on PATH as .exe files.

## Definition of done

- [x] Pre-review has no open findings
- [x] Not verified is honest
- [x] Work committed on the feature branch
