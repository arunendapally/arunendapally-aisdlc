<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBRkoDVrrUJgDP5kny4VtRxV)_

## Summary

Three rules of this repo that were only sentences are now checks in `npm test`, and the rules file loses the lines that checks already hold.

## Change

- House style: a test finds banned text in every file. The write hook sees only the Write and Edit tools, so a shell command got past it, and `standards/traps.md` named a test that did not exist.
- Changelog: a change to the plugin needs a `changelog.d/` entry, and only a release edits `CHANGELOG.md`.
- No runtime dependencies: lint rule `no-restricted-imports`, for everything but tests.
- `.claude/rules/ai-sdlc.md`: 16 lines to 13. Out went what a check or the pipeline already says (the em dash rule, what a release PR carries, what to do when main moves) and what Arun's own CLAUDE.md already holds (short answers, say what you did not verify). The copy `init-repo` gives other repos keeps those two, because their people do not have that file.

## Why

Rules written as prose drift: 5 of the last 50 PRs changed the plugin with no changelog entry (98, 105, 116, 156, 157).

## Behaviour change

None, because no file the plugin runs or copies into a repo changed.

## Test results

Suite: 684 passed (677 before; 5 are new here, 2 came with main), golden evals 29 of 29, lint clean

Each check was broken in this repo, seen failing, then fixed and seen passing:

- An em dash written by a shell command into `docs/`: "Banned text (house style...). Recast each sentence."
- `scripts/trace.mjs` changed with no entry: "scripts/trace.mjs is part of the plugin... Add changelog.d/<slug>.md."
- `import 'eslint'` in `scripts/trace.mjs`: "No runtime dependencies: use node: modules or a file in this repo."

## Pre-review

Risk: medium
Open findings: 0
Look here first: tests/repo-rules.test.mjs:42 (is every folder in this list one whose changes users should hear of?)
Lenses run: correctness, tests, simplicity
Revert: git revert of the merge; no data to back out

## Not verified

- Windows.
- Cloud sessions do not load Arun's own CLAUDE.md, so there the two removed lines come only from the project's instructions.
- A dynamic `import('pkg')` is not caught; no script has one.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp6fVTFuH93KCoWVMqo
