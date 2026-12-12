<!-- Task lane. Owner: builder agent; the pre-reviewer agent writes Pre-review. Gate: a CODEOWNER engineer, asked with "sdlc ask <feature>"; under autonomy it passes on its checks.
     No new behaviour: a dependency bump, config, a refactor, docs, tooling. If a user could notice the
     change, stop: it is a bug or a feature. This file is the PR body; the line limit is in tasks.md Budget.
     A required section with only a comment in it is empty, and the gate refuses it. Keep every "## " heading
     exactly as written; never start a line with "# " or "## " inside a section.
     Every line states a fact with its source: a test, a command run on this commit, a file:line or a link;
     end one you did not check with [unconfirmed]. -->

## Summary

Run CodeQL's code-scanning suite locally before a push, failing only on results in files the branch changes.

## Change

scripts/codeql-scan.mjs: builds a database, runs codeql/javascript-queries code-scanning suite, prints one line per result in a changed file and exits 1; skips with a line when no CLI is found.
package.json: npm run codeql.
.githooks/pre-push: runs the scan; on once per clone with git config core.hooksPath .githooks.
tests/codeql-scan.test.mjs: SARIF to lines, the changed-files filter, the skip with no CLI.

## Why

CodeQL alerts reached main and were fixed after the fact (PR #74, 16 alerts). Todoist 6j4QF8859G7gGjqh asks for a local scan before push.

## Behaviour change

None for the plugin's users, because nothing in the plugin, its hooks or its templates calls the script; it runs only when a person turns on the hook or runs npm run codeql.

## Test results

Suite: 393 passing, 0 failed (baseline 393) (sdlc gate codeql-local)
Scan: CODEQL_CLI=C:/Users/arune/tools/codeql/codeql.exe npm run codeql on this branch: no results in changed files, 1 already on main (js/clear-text-logging scripts/hooks/user-prompt.mjs:21)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it adds a script and a git hook, and touches no high-risk path
Open findings: 0
Look here first: scripts/codeql-scan.mjs:45 (only results in changed files fail: is a new alert in an unchanged file through a changed caller acceptable to miss?); .githooks/pre-push:3 (a scan takes about 5 minutes per push: worth it, or run it only from npm run codeql?)
Lenses run: correctness, security, simplicity
Revert: git revert of the merge commit; no data to back out
Checked mechanically: the scan ran on this branch with the real CLI; tests cover parsing, filter and skip; no secrets
Could not check: the pre-push hook in a clone with core.hooksPath set

## Not verified

The pre-push hook firing on a real push: core.hooksPath is a person's local setting and was not set.
The Actions-language queries CI also runs: the local scan covers JavaScript only.
