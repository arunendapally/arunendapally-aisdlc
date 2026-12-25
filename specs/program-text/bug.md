<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB4QzWsUogXGnca3nqhZ2xXt)_

## Repro

Closes #164
Closes #149
Closes #130

Test: tests/program-text.test.mjs, 2 tests; the first is red on the base, the second keeps what was refused refused
Steps: run a python heredoc that writes a document or a test whose text names a merge or gate command
Report: issues #164 and #149. #130 is already fixed on main: a program whose text names the repo's config path is allowed (probed on 8e521c8)

## Expected and actual

Expected: a script that only edits files may write such a sentence. Actual: refused as human-action, and two refusals hold the session

## Root cause

scripts/segments.mjs `commands` reads every string of an inline program as a command that may run, whether or not the program can run anything.

## Fix

scripts/segments.mjs `onlyEdits`: a node or python program given on the line, importing only file and text modules, with no word that starts a process and no script it writes, is text. Not when its output is piped, redirected or in a `$( )`, or when the line also runs a shell or a file.
scripts/hooks/pre-tool.mjs: the human-action and production checks skip such a program. Secrets, secrets files, deletes and Claude's settings file are judged as before (ADR-0011).

## Test results

Repro: tests/program-text.test.mjs red on the base, green here
GATELINE
Removed, skipped or quarantined: none

## Pre-review

PREREVIEW

## Not verified

The list of words that mean a program can run something is a list: a contrived program can avoid it. The guard stops honest mistakes; merging and publishing are also limited by the branch rules and the token.
PowerShell programs are judged as before.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8usCF9BaeC84HcQgK
