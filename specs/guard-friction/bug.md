<!-- Bug lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. Gate: a CODEOWNER engineer, asked with "sdlc ask <feature>"; under autonomy it passes on its checks.
     One file from start to merge, and the PR body. -->

<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB83NZPa39QEBe7daFBxZ4oe)_

## Intent

Arun, 2026-12-15: "Why is AI SDLC pain in the ass? Like when people are using it, right, they are facing all the small issues. Like the guard should be helping them, protecting them, not like stopping them to work."

## Repro

Test: tests/guard-friction.test.mjs (7 tests, one per refusal below)
Steps: each case was refused in a real Claude project session: a Read of an uploaded screenshot over 100KB; `sed -i` on a doc whose new text names state.json; a quoted heredoc writing a .mjs test or probe file that mentions a person's verb; `gh api .../issues -f title=...` to open an issue; `cd <scratch> && rm -rf build` in the temp directory; `publish_version` of a private artifact and `memory_delete` of the agent's own note; a deletion-heavy PR counted over the size limit.
Report: project notes of 2026-12-13 to 2026-12-15 (ai-sdlc guard quirks), and Arun's message above.

## Expected and actual

Expected: the guard refuses what does real harm (writing a guardrail file, running a person's verb, merging, deleting someone else's tree) and lets reads, notes, scratch work and private publishing through.
Actual: each of the seven cases was refused on main (c945b9c) with a "final answer" denial, so the agent had to stop and hand the person a command.

## Root cause

scripts/hooks/pre-tool.mjs:139 (base) refused any Read over 100KB or 1500 lines, though the Read tool cannot slice images or PDFs.
scripts/hooks/pre-tool.mjs:384 (base) refused any segment whose text named a guardrail path, even when the files it writes are known and are not guardrail files.
scripts/hooks/pre-tool.mjs:325 (base) treated a quoted heredoc as text only into .md or .txt, stricter than the Write tool, which asks only for `scriptPaths`.
scripts/lib.mjs:113 (base) let a gh api POST raise and assign a PR but not open or comment on an issue, and only with a literal number.
scripts/hooks/pre-tool.mjs:381 (base) refused every tree delete outside the session's repo, scratch folders included.
scripts/lib.mjs:151 (base) matched "publish" and "delete" in the agent's own private artifact and memory tools.
scripts/lib.mjs:479 (base) counted removed lines toward the PR size limit.
Trap: a guard that judges the words a call carries instead of what it targets (same root as guard-false-blocks and docs/decisions/2026-10-23-bash-guard-targets.md).

## Fix

scripts/hooks/pre-tool.mjs:126: `isBinary` (extension, or a NUL byte or PNG, JPEG, GIF, PDF or RIFF header in the first 8000 bytes) skips read-slices; a Read with `pages` is a slice.
scripts/hooks/pre-tool.mjs:422: a plain writer (sed, echo, printf, cat, cp, mv, tee, touch, truncate and their PowerShell names, with no substitution and no interpreter) is judged on the files it writes; sed `w` or `e` next to a guardrail path keeps the old text check. `shellWrites` now splits on quotes and leaves out sed's script.
scripts/hooks/pre-tool.mjs:346: a quoted heredoc is text unless written to a `scriptPaths` file or a file with no extension, like the Write tool.
scripts/lib.mjs:113: a gh api POST may also open an issue or comment on one, and the number may be xargs' `{}` or a shell variable. Closing, editing, deleting and merging stay refused.
scripts/hooks/pre-tool.mjs:405: a tree inside the system temp directory may be deleted when it is not the temp directory, not a checkout and holds none, unless the session's repo itself lives in the temp directory.
scripts/lib.mjs:156: `mcpSafePattern` lets claude-artifacts publish and edit (artifacts start private) and the memory server's own tools past the default MCP deny; a repo's own deny pattern still applies.
scripts/lib.mjs:485: only added lines count toward the PR size limit.
Left alone: interpreters (python, node) are still judged on their text, since their targets cannot be seen; push, secret, production and kill-switch checks; the Write-tool checks.
Tests changed on purpose: tests/hooks.test.mjs now allows `cat .ai-sdlc/config.json > copy.json` (a copy out writes copy.json) and adds a redirect into the guardrail file as the refused case; tests/guard-false-blocks.test.mjs no longer expects memory_delete and publish_version to be refused.
knowledge/guardrail-hooks.md: Gotchas updated.

## Test results

Repro: tests/guard-friction.test.mjs 7 of 7 red on the base (c945b9c, "sdlc gate" recorded the repro red with 414 passing), green on this commit
Suite: 421 passed, 0 failed, 0 skipped (npm test)
Golden evals: 29 of 29 pass; F1 to F5 all caught (npm run eval)
Removed, skipped or quarantined: none

## Pre-review

Risk: high, because it changes scripts/hooks/pre-tool.mjs, the guard itself
Open findings: 0
Look here first: scripts/hooks/pre-tool.mjs:424 (is the plain-writer list safe: can echo, cat, cp or mv write a file they do not name?); scripts/lib.mjs:116 (should agents open issues and comment by default, or only behind bashAllow?); scripts/hooks/pre-tool.mjs:417 (is a non-checkout folder in the temp directory always safe to delete?)
Lenses run: correctness, security
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the repro fails on the base; full suite and golden evals green; no secrets
Could not check: behaviour in a live Claude project session until the next release is synced

## Not verified

The pre-review above was written by the same session that made the fix, not by a separate pre-reviewer agent.
Agent evals (npm run eval:agents) were not run; they are opt-in and cost tokens.
Not checked on Windows or PowerShell: os.tmpdir() there is %TEMP%, and the PowerShell writer names are covered only by the shared code path.
