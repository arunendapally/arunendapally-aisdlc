<!-- Bug lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. -->

## Repro

tests/config-fail-closed.test.mjs: a repo whose .ai-sdlc/config.json has a trailing comma, then a push to main, a Write and `sdlc status`; and a feature state file with merge conflict markers, then a Write.
Found in the release-readiness sweep Arun asked for (2026-12-14), by feeding each hook and command malformed input.

## Expected and actual

Expected: the guards stay on, writes and commands wait until a person fixes the file, and the message names it.
Actual: loadConfig threw a SyntaxError, the pre-tool hook exited 1, and Claude Code treats that as a non-blocking hook error, so the push and the write ran unguarded. `sdlc status` printed a stack trace.

## Root cause

scripts/lib.mjs loadConfig (and readState, for feature state) called JSON.parse on the person's config with no catch, on the assumption that the file always parses. A crash in a PreToolUse hook fails open, so one typo in a file agents cannot edit switched every guard off.

## Fix

scripts/lib.mjs: loadConfig keeps the defaults when the config does not parse and sets `configError`, naming the file and the parse error.
scripts/hooks/pre-tool.mjs: with `configError`, only the read-only tools (Read, Glob, Grep) are allowed; every other tool is refused with that message, as when agents are paused.
scripts/sdlc.mjs: every command fails with the message, not a stack trace.
scripts/hooks/pre-tool.mjs: any other crash in the guard (such as feature state with conflict markers, which also crashed it) refuses every tool but Read, Glob and Grep, naming the error.
scripts/hooks/session-start.mjs: the banner says CONFIG BROKEN with the message.
The other hooks now load the defaults instead of crashing; nothing else changed.

## Test results

Suite: 413 passed, 0 failed, 0 skipped (sdlc gate config-fail-closed; baseline 413)
Proof: the repro failed on ceb5bca and passes here (sdlc proof config-fail-closed --files tests/config-fail-closed.test.mjs)
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because scripts/hooks/pre-tool.mjs is the guard every tool call passes through
Open findings: 0
Look here first: scripts/hooks/pre-tool.mjs the config-broken line (is refusing Bash reads too strict while the config is broken?); scripts/lib.mjs loadConfig (defaults hold while the file is broken, so a repo's own extra deny paths are not applied until it parses, but nothing but reads runs then)
Lenses run: correctness, security (fail-open paths)
Revert: git revert of the merge commit; no data to back out
Checked mechanically: every hook fed empty, non-JSON and partial input; only pre-tool crashed, on a missing tool_name, which Claude Code always sends
Could not check: a live Claude Code session with a broken config

## Not verified

A live Claude Code session: the test drives the hooks the way Claude Code does, through stdin and the JSON decision.
