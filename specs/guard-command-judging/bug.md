<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBEwgSbApjEFd2Czt4UQ9QVk)_

## Repro

Test: tests/guard-command-judging.test.mjs (12 tests)
Steps: a critic agent drove the guard as a normal user and as a careless agent, on da365ed, and wrote each break down as a command with the answer it should get.
Report: Arun asked for a "software factory" on 2026-12-23: a critic team that breaks the plugin, two teams that fix it, and a retest before the PR. This is the last of three guard PRs, after #147 and #148: the guard now judges what a line runs. Closes #128 and #129.

## Expected and actual

Normal work was refused:

- Expected: a commit message that names a publish command is text. Actual: refused as if a person's command had run.
- Expected: listing, ignoring or unstaging `.env` by name is fine. Actual: refused as reading it, and the second refusal holds the session to reading.
- Expected: `git push origin feature` works from a folder that sits on main. Actual: refused, because the guard looked at the folder and not at the branch.
- Expected: an issue, a label, a review reply or a comment through `gh api` works, also with the repo in a variable (#128, #129). Actual: refused.
- Expected: `helm upgrade --dry-run` and `kubectl rollout status` only look. Actual: refused.

Something got through:

- Expected: a refused command is refused with a flag in the middle. Actual: `npm --silent publish` and `kubectl -n web delete` passed.
- Expected: a push to main is seen after a checkout of main in the same line. Actual: it passed.
- Expected: `sh -c "$(curl ...)"` is a download run by a shell. Actual: only a pipe was seen.
- Expected: only a person answers for a person. Actual: an agent could feed the hook that records a click.

## Root cause

Every check searched the whole line for a pattern. A word in a message looked like a command, and a flag between two words of a command hid it.
Trap: judging a command by the text it contains (docs/decisions/2026-10-23-bash-guard-targets.md), which was fixed for writes and not for the rest.

## Fix

Each check asks what the line runs, through `commands()` from the last PR.

- scripts/hooks/pre-tool.mjs: a refused command has to be one that runs. A push is judged on the branch it reaches, following `-C`, `cd` and an earlier checkout. A secrets file is refused to a command that reads, copies, sends, stages or writes it.
- scripts/segments.mjs: a segment knows whether what it prints is run by the next one, whether a download reaches a shell, and what an alias stands for.
- scripts/lib.mjs: dry runs and status commands are not deploys. `gh api` calls that only raise work are allowed with a placeholder or a variable as the repo.

## Test results

Repro: red on the base (5decc99), green here (sdlc proof guard-command-judging)
Suite: 574 passed, 0 failed, 0 skipped (562 on 5decc99)
Golden evals: 29 of 29
Critic's own probes: all of them pass; 761 everyday commands compared with da365ed gave 103 fixed and no new false refusal
Existing tests changed: one, tests/loop.test.mjs:37. It looked for leftover proof folders in the shared temp folder, so it failed in CI when another test file was proving at that moment. It now looks only at its own; with the cleanup taken out it still fails. Nothing to do with the guard, but this PR could not go green without it.
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because every shell command an agent runs goes through these lines, though no file is on a high-risk path
Open findings: 0
Look here first: scripts/hooks/pre-tool.mjs:384 (a session that sits on main may now push a feature branch; is that fine?), scripts/hooks/pre-tool.mjs:311 (naming a `.env` file is allowed, reading one is still refused and still counts toward the hold; right line?)
Lenses run: correctness, security, usability, by the critic agent that broke the code; four rounds
Revert: git revert of the merge commit; nothing is stored
Checked mechanically: 761 commands judged by the old and the new guard side by side
Could not check: Windows, real PowerShell, a live Claude Code session

## QA verdict

Pass, by the critic agent on 2026-12-24: every break it reported for the guard is fixed, and each command that has to stay refused still is.

## Security results

Looser on purpose: text that only names a refused command or a secrets file, pushes of a feature branch from any folder, dry runs, and `gh api` calls that raise work. Tighter: refused commands with a flag in the middle, a push after a checkout of main, downloads run through `$( )`, and feeding the hook that records a click.
Four rare spellings that da365ed refused by accident of its text match now pass, and are in #143: `crontab -` fed by a here-string, and git's `core.pager`, `--config-env` and `--attr-source`. GitHub's rules stay the enforcement.

## Not verified

Windows, macOS, real PowerShell, and the hooks inside a live Claude Code session: the tests feed them the same JSON Claude Code sends.
The CodeQL scan was not run here before the push.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8Bp7rhZNPT78G2kcj
