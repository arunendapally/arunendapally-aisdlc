<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBEwgSbApjEFd2Czt4UQ9QVk)_

## Repro

Test: tests/guard-files-and-stop.test.mjs (15 tests) and one new test in tests/ship-and-worktree.test.mjs
Steps: a critic agent drove the hooks as a normal user and as a careless agent, on da365ed, and wrote each break down as a command with the answer it should get.
Report: Arun asked for a "software factory" on 2026-12-23: a critic team that breaks the plugin, two teams that fix it, and a retest before the PR. PR 137 was the gates half. This is the first of three guard PRs: files, deletes and the Stop hook. Closes #135, #136 and #141.

## Expected and actual

Normal work was refused:

- Expected: `d=$(mktemp -d); rm -rf "$d"` and `rm -rf "$OUT"` with `OUT=dist` are cleanups (#136). Actual: refused, and nothing in the refusal helped.
- Expected: `.env.example` is an ordinary file (#135). Actual: refused, twice in a row holds the session to reading.
- Expected: `.vscode/settings.json` or an app's `src/state.json` can be written. Actual: refused as a guardrail, by name.
- Expected: a slug like `reduce-risk-of-double-charges-in-checkout` is text. Actual: refused as a key, because of the "sk-" in "risk-".
- Expected: a click on "Approve (Recommended)" approves. Actual: recorded as a rejection. A typed `sdlc Approve` was too.
- Expected: after `sdlc ship` the Stop hook is quiet (#141). Actual: "changes code with no open spec".

Something got through:

- Expected: the Stop hook looks for secrets in every new file. Actual: one dangling link or nested repo crashed it, so nothing was checked.
- Expected: Claude's settings are off limits in any folder. Actual: a write to `sub/.claude/settings.json`, or to the one in the home folder, passed.
- Expected: PowerShell is read by its own rules. Actual: a backtick at the end of a line, or inline code in a commit message, hid the command after it, a delete or a force push included.

## Root cause

The guard judged files by name instead of by place, read a delete's path without the variables the line itself had just set, and read PowerShell with Bash's quoting. The Stop hook let one unreadable file end the whole check.
Trap: a check that stops at the first thing it cannot read, and reports nothing.

## Fix

Files and deletes are judged by where they land, and what the guard cannot place is still refused.

- scripts/hooks/pre-tool.mjs: a delete follows a variable the line sets once, to plain text or to `mktemp`. Guarded files are a list of places (`PLACES`). PowerShell quoting is put into the form the checks read (`plainPowerShell`).
- scripts/lib.mjs, scripts/permissions.mjs: an env template (`.example`, `.sample`, `.template`, `.dist`) is an ordinary file. An `sk-` key has to start a word and hold a digit.
- scripts/hooks/stop.mjs: a file it cannot read is skipped, the rest is checked. A branch's work ends when its PR merged, not when Verify passed.
- scripts/hooks/answers.mjs, scripts/hooks/user-prompt.mjs: "(Recommended)" is dropped from an offered label, a verb counts in any case, and only the word reject rejects.
- scripts/sdlc.mjs: `sdlc merged` also records the merge of work Verify already closed.

A repo that ran `sdlc init-repo` before keeps its old rule for `.env.*` files until a person removes that line from its Claude settings.

## Test results

Repro: both test files red on the base (3673f53), green here (sdlc proof guard-files-and-stop)
Suite: 545 passed, 0 failed, 0 skipped (529 on 3673f53)
Golden evals: 29 of 29
Critic's own probes: all pass on the three guard PRs together; 761 everyday commands compared with da365ed gave 103 fixed and no new false refusal
Existing tests changed: none
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because every shell command an agent runs goes through these lines, though no file is on a high-risk path
Open findings: 0
Look here first: scripts/hooks/pre-tool.mjs:408 (`PLACES`: a shell may now write any `settings.json` or `state.json` that is not Claude's or a feature's; is the list complete for your repos?), scripts/hooks/answers.mjs:30 (a typed "approve" in any case is a yes, "approve." with a full stop is not; right line?)
Lenses run: correctness, security, usability, by the critic agent that broke the code; four rounds, two sent back for majors the fixes caused (F1 to F3 here)
Revert: git revert of the merge commit; nothing stored changes shape
Checked mechanically: 761 commands judged by the old and the new guard side by side
Could not check: Windows, real PowerShell, a live Claude Code session

## QA verdict

Pass, by the critic agent on 2026-12-24: every break it reported for this slice is fixed, each command that has to stay refused still is.

## Security results

Looser on purpose: env templates, settings and state files that are not Claude's or a feature's, and deletes of what the line itself made. Tighter: Claude's settings in any folder, sed's own write command, redirects such as `>&`, PowerShell line joins, and secrets next to an unreadable file.
Known limits, all minor, are in #143. GitHub's rules stay the enforcement; the guard only makes a breach fail early.

## Not verified

Windows, macOS, real PowerShell, and the hooks inside a live Claude Code session: the tests feed them the same JSON Claude Code sends.
docs/security-and-governance.md does not yet say that an env template is an ordinary file: the guard running in this session, still the old one, refused that edit. It goes in with the next guard PR.
The CodeQL scan was not run here before the push.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8Bp7rhZNPT78G2kcj
