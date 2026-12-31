<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBYYqejFpEz29LvbUCTVeSZp)_

## Summary

A runner that starts an app, takes the steps a user would, reports console, network and step errors, and stops the app again. First of two PRs: nothing calls it yet. The second adds `sdlc run`, the 5 tries and the check at Build and Verify; together they are over the 300-line limit. Spec: `specs/app-runner/prd.md`.

Choices to change here if you disagree:
- It uses the product's or the machine's own Playwright. The plugin still ships no browser.
- A page may read a font, a script or a frame from another machine. Going there or sending something there is refused.

## Test results

Suite: 712 passed (baseline 707, taken with this PR's first tests in it)
Proof: AC-1 to AC-3 fail on the base and pass here (sdlc proof)

## Pre-review

Risk: medium
Open findings: 0
Look here first: scripts/journey-runner.mjs `leaves` (what may reach another machine) and `finish` (is everything stopped?)
Lenses run: correctness, security, tests, by the pre-reviewer in two rounds
Revert: git revert of the merge; no data to back out

## Not verified

- The reviewer did not look again at the fixes for its second round (F16 to F19); they have tests.
- A request the app itself redirects to another machine makes the run red, but it has been sent by then. WebSockets to another machine are not stopped.
- Windows, HTTPS and IPv6-only apps were not run.
- Without a browser on the machine, the browser tests are skipped. Whether CI has one was not checked.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp9AuKDjVPz5V3UkxBP
