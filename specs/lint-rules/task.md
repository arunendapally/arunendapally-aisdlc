<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB7mKdTXpPk8LNsmLtPNrDmJ)_

## Summary

Lint this repo before its tests, with a short list of bug-catching rules that each say why they exist, so code problems are found at build and the list grows as mistakes are learned.

## Change

- eslint.config.mjs: new. ESLint's recommended rules plus 9 of ours, each with its reason in a comment. One comes from a known trap: a subtest that is not awaited.
- package.json, package-lock.json: `npm run lint` installs the locked linter and runs it; `pretest` runs it before every `npm test`, so the gate and CI get it with no change to their config. Three dev dependencies: eslint, @eslint/js, globals.
- tests/lint-rules.test.mjs: new. Every rule must have a bad example that it catches.
- scripts/ (assess, review, lib, hooks/stop) and tests/ (review, systems, test-lock): the findings fixed: unused imports, a needless escape, and a reason written in each empty `catch`.
- standards/agent-contract.md (and its template copy), standards/traps.md: agents read the lint config before writing code and add a rule there with its reason; the subtest trap names its lint rule.

## Why

Arun asked for linting, analyzers and a remembered ruleset of good code, so problems are found at build and fixes come with tests (project thread, 2026-12-24), without over-engineering. The repo had tests, evals and a CodeQL scan before push, but no linter. Left out as not worth it now: a TypeScript check (57 errors on scripts/, read through: gaps in inferred types, no bug seen), complexity limits, and style rules such as prefer-const.

## Behaviour change

None in the plugin's code, because the script edits are comments and an escape that means the same inside a character class. One line of guidance does reach users: repos set up from now on get an agent contract that tells agents to read the repo's lint config first. The linter is a dev dependency of this repo; no plugin script imports it.

## Test results

Suite: 533 passed, 0 failed (529 before this change), golden evals green, lint clean (`sdlc gate lint-rules`)
Break-it check: with `a == 0` added to a script, `npm test` stops at lint with exit 1 and no test runs
Guards added: lint rule no-restricted-syntax (traps.md: Subtests that were never awaited)
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because it changes scripts and adds three dev dependencies that every `npm test` installs; no high-risk path
Open findings: 0 (nits left open: F4)
Look here first: package.json:6 (is it fine that `npm test` runs `npm install`, which rewrites a lockfile that disagrees with package.json?), templates/repo/standards/agent-contract.md:27 (is this the instruction you want in every new repo?)
Lenses run: correctness, simplicity, tests, security
Revert: git revert of the merge commit; no data to back out
Checked mechanically: on 30c934b, eslint clean and 4 of 4 tests in tests/lint-rules.test.mjs pass; the old code gave 13 findings under the first config (3 from prefer-const, since dropped); a broken file in .claude/worktrees no longer fails lint; the edited regex matches the same characters; on 4f69fe8, whose lockfile is unchanged since, a fresh clone stayed clean after install with npm 10 and 11, all 79 locked packages had integrity hashes and no install scripts, and npm audit found 0 vulnerabilities
Could not check: Windows; the full suite and evals (the gate runs them); whether Claude Code ever installs a plugin's npm dependencies

## Not verified

- The lint step on Windows: only run on Linux with Node 22.
- Offline: the first `npm test` in a fresh clone or worktree now needs the npm registry once.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp95hnRcjsX3vB5QTW2
