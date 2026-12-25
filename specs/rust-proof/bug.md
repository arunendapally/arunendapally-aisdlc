<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyB4QzWsUogXGnca3nqhZ2xXt)_

## Repro

Closes #167

Test: tests/rust-proof.test.mjs, red on the base
Steps: run `sdlc init-repo` in a Rust repo, then `sdlc proof` for a feature
Report: issue #167

## Expected and actual

Expected: a repo with a Cargo.toml gets its checks set, as Python, Go and .NET repos do. Actual: "No test command was found", and Verify is refused until a person finds a proof command. cargo takes no test files, so `{files}` cannot be used

## Root cause

scripts/lib.mjs `detectChecks` has no Rust entry, and scripts/loop.mjs has no way to turn test files into what cargo takes.

## Fix

scripts/lib.mjs, scripts/checks.mjs: Cargo.toml gives `cargo test --workspace`, with Clippy when it passes, and the proof command.
scripts/rust.mjs, scripts/loop.mjs: `{targets}` becomes the crate and the `--test` of each file in tests/. The base run counts as red only when cargo built or ran that very test; a base that does not build for another reason is refused with cargo's own error. The base gets the branch's test helpers: files in tests/, dev-dependencies, and crates only the tests use. The proof also refuses, in words, a test inside the code it tests, a file with no test and an ignored test.
scripts/loop.mjs: for every language, a base run stopped by the time limit is not a red one.
scripts/testmatrix.mjs, scripts/lib.mjs: files in tests/ count as tests, for the matrix and the PR size.

## Test results

Repro: tests/rust-proof.test.mjs red on the base, green here
Suite: 672 passed, 0 failed, 0 skipped, and the golden evals (sdlc gate rust-proof)
Real crates: itoa 1.0.11 and semver 1.0.23. The setup, the gate, a proof that passes and a test of old code that is refused ran on both. semver as published turns test discovery off, so there the proof ran after that was turned on
Removed, skipped or quarantined: none. One older test used a Rust repo as its example of an unknown stack; it now uses a Ruby one

## Pre-review

Risk: medium
Open findings: 0
Look here first: scripts/rust.mjs `unbuiltWhy` (what counts as red for cargo) and `shareDevDependencies` (what the base run gets from the branch)
Lenses run: correctness, tests and simplicity, by the pre-reviewer in two rounds. Its findings are fixed or answered in review.md; after the second round its own probes were run again and gave the wanted answers
Revert: git revert of the merge commit; no data to back out
Checked mechanically: lint clean, no new dependencies, about 25 throwaway Rust repos
Could not check: see Not verified

## Not verified

A test of old code that reads a new file outside tests/ while it runs still passes the proof, as in every language; the docs say to keep such files in tests/.
Windows. Crates from the registry in the proof itself. A large workspace of many crates. CI has cargo only if its image holds it: without it the tests that run cargo are skipped.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp8usCF9BaeC84HcQgK
