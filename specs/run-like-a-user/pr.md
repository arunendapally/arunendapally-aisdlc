<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBYYqejFpEz29LvbUCTVeSZp)_

## Summary

The agent runs the app itself. `sdlc run <feature>` starts it, takes the steps a user would, and reads console and network errors (the runner is #192). The agent fixes what it finds and runs again. After 5 red runs in a row it stops, reports what it tried and waits for a person. Spec: `specs/run-like-a-user/prd.md`.

In six real Builds of a small web shop, each from one request with nothing typed after it, the agent ran the app by itself every time:
- Four were green on the first run.
- One went red on a mistake in its own steps, fixed it and went green.
- One took out its own double-click guard to see whether the run would notice. It went red on a 404, and green with the guard back.

No run met an error the agent had not expected in the app itself.

Choices to change here if you disagree:
- In a repo with an app that starts, a feature is refused at Build and Verify without a green run on its code. `--skip "<why>"` is the way out, only for an app that never answered here, and the reviewer sees the reason.
- Bugs are held to it only once they have steps to run.

## Test results

Suite: 724 passed, 0 failed (712 before this PR)
Proof: AC-1 to AC-6 fail on the base and pass here (sdlc proof)

## Pre-review

Risk: medium
Open findings: 0
Look here first: scripts/journey.mjs `runProblems` (is refusing right for a feature?) and `hasApp` in scripts/lib.mjs (which repos it holds to this)
Lenses run: correctness, security, tests, by the pre-reviewer in two rounds
Revert: git revert of the merge; no data to back out

## Not verified

- A real product. The six Builds used a shop made for this, with a stand-in for GitHub; four of them ran before the review fixes.
- The reviewer did not look again at the fixes for its second round; they have tests.
- Windows was not run. Command-line programs and phone apps are out of scope.
- Steps written by the agent can be weak: the review packet points the reviewer at them and lists every error they allow.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp9AuKDjVPz5V3UkxBP
