<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBEwgSbApjEFd2Czt4UQ9QVk)_

## Repro

Test: tests/command-line-reading.test.mjs (6 tests)
Steps: a critic agent gave the guard ordinary command lines on da365ed and compared how it split them with how a shell does.
Report: Arun asked for a "software factory" on 2026-12-23: a critic team that breaks the plugin, two teams that fix it, and a retest before the PR. This is the second of three guard PRs, after #147: how a command line is read. The third makes the guard judge what the line runs.

## Expected and actual

- Expected: `npm test # don't skip`, then `git status` on the next line, is two commands. Actual: the apostrophe in the comment made the guard give up on the line and judge all its text as one piece.
- Expected: a heredoc closed by `END-X`, or opened with `<<\EOF`, is a heredoc. Actual: the guard gave up there too.
- Expected: a line that cannot be parsed still shows its pipes. Actual: they were lost, so a download piped into a shell after an unclosed quote was not seen as one.
- Expected: the guard can tell the command a line runs from the words it only carries. Actual: nothing could; the checks matched patterns against text.

## Root cause

The splitter knew only where a segment starts and ends. It did not know its words, its redirects or what stands inside `$( )`, and it treated a comment as code.
Trap: reading a command with patterns instead of the way a shell does.

## Fix

- scripts/segments.mjs: `segments()` reads words, redirects, comments, substitutions and every heredoc spelling. It still says "unsure" when a quote or bracket never closes.
- scripts/segments.mjs: `commands()` is new. It lists the commands a line really runs, also inside `sh -c`, `$( )` and a heredoc fed to a shell, and marks text that is only carried, such as a commit message. An unsure line is cut into pieces, so nothing in it hides.

The guard uses the better split from this PR on. It does not call `commands()` until the next PR, so that change can be judged by itself.

## Test results

Repro: red on the base (94f98e6), green here (sdlc proof command-line-reading)
Suite: 562 passed, 0 failed, 0 skipped (556 on 94f98e6)
Golden evals: 29 of 29
Critic's own probes: all pass on the three guard PRs together; 761 everyday commands compared with da365ed gave 103 fixed and no new false refusal
Existing tests changed: none
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because every shell command an agent runs is read by these lines, though no file is on a high-risk path
Open findings: 0
Look here first: scripts/segments.mjs:163 (a line that cannot be parsed is cut into pieces and each is judged; is that enough, or should such a line be refused?), scripts/segments.mjs:139 (these lists say which tools only carry text and which run it; a mistake here shows only once the next PR is in)
Lenses run: correctness, security, performance, by the critic agent that broke the code; four rounds
Revert: git revert of the merge commit; nothing is stored
Checked mechanically: 100 KB lines of many shapes are read in linear time; 761 commands judged by the old and the new guard side by side
Could not check: real PowerShell; its quoting is handled in the pre-tool hook

## QA verdict

Pass, by the critic agent on 2026-12-24: lines it had shown to be misread are read the way Bash reads them.

## Security results

No command is run by this code: it only reads text. Nesting deeper than 50 brackets counts as unsure, so a crafted line cannot hang the guard.
Known limits, all minor, are in #143.

## Not verified

Windows, macOS, real PowerShell, and a live Claude Code session.
The CodeQL scan was not run here before the push.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8Bp7rhZNPT78G2kcj
