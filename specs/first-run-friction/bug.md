<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBFofCmFWW4BKyLL8vZ5XFLW)_

## Repro

Test: tests/first-run-friction.test.mjs, 17 tests, all red on the base (8e521c8)
Steps: install the plugin from main as the README says, run `sdlc init-repo` and ask for one small change in plain words, in copies of three published packages: humanize 4.12.3 (Python), go-humanize 1.0.1 (Go), heck 0.5.0 (Rust). Each ran in its own headless Claude Code session.

## Expected and actual

Expected: setup works from the README, and a small change reaches the PR step with nothing typed but the request.
Actual, on main:
- `sdlc: command not found`: every session searched the plugin folder for the script first.
- Go: Verify was refused until a person typed a proof command, and every test count was 0, so the "count never drops" check held nothing.
- Python: with `.venv` not active, the gate ran the system pytest and failed on imports. Ruff with `fix = true` rewrote files in the gate.
- Rust: `init-repo` found no test command and did not say so.
- Every repo: em dashes were refused in the customer's own files, and removing the setting did not turn that off, because config lists only add to the defaults.
- The stop hook called `init-repo`'s own files code without a spec.
- An agent that opened work without `--request` deleted the branch and started again to attach the intent.
- `cargo publish`, `twine upload` and others were not refused; only `npm publish` was.

## Root cause

The defaults were shaped by this repo (Node, one maintainer, its own house style) and by tests that call the script by its path. No run had started from the README in someone else's repo.

## Fix

A first run in a Go or Python repo gets to the PR step without a typed command, and other stacks say what to set.
- scripts/hooks/session-start.mjs: the banner gives the full command behind `sdlc`, and says when a repo is not set up. Not a `bin/` folder: [the plugin reference](https://code.claude.com/docs/en/plugins-reference) says claude.ai does not install a plugin that has one.
- scripts/lib.mjs, scripts/loop.mjs: a Go gate and proof, `{packages}` and `{tests}` for the proof command, a count of `--- PASS` lines, and `toolEnv`, which puts the project's virtual environment first on the PATH.
- scripts/checks.mjs: Ruff runs with `--no-fix`.
- scripts/sdlc.mjs: `init <slug> --request <n>` attaches the intent to work that has none; `init-repo` names what to set in a stack it does not know.
- scripts/hooks/stop.mjs: the setup branch's own kit files are not work without a spec.
- scripts/lib.mjs, scripts/permissions.mjs: package publishing is refused in the other common stacks too.
- templates/repo: no banned text and no house style line.
- README.md: opens with what a reviewer gets, with an excerpt from a real PR, and says where to type `sdlc`.
- scripts/lib.mjs, scripts/loop.mjs, scripts/sdlc.mjs: in a Python worktree the gate and the proof run that worktree's code, not the editable install of the main checkout (the gate half of #138; PR 165 did the proof half, now shared in `toolEnv`), and files the build wrote, such as `_version.py`, are copied in.

## Test results

Suite: 619 passed, 0 failed, 0 skipped, and 29 of 29 golden evals (`sdlc gate first-run-friction` on e9de60e, with main merged in)
Repro: 17 tests red on the base (8e521c8), green on this commit
Same customers again, from scratch, on this branch: Go went from stuck at Verify to pushed and ready for its PR, with nothing typed but the request (34 tests counted, 0 before). Python did too, with no virtual environment active; it took 286 seconds, then 139 once the gate ran the worktree's own code. Rust was told which two commands to set.
Removed, skipped or quarantined: none. tests/hooks.test.mjs now sets the house style it tests; tests/lint-in-gates.test.mjs follows the new Go and Ruff commands.

## Pre-review

Risk: medium, because it changes gate, proof, hook and publish-guard code, and touches no high-risk path
Open findings: 0 (8 found over three rounds, all fixed)
Look here first: scripts/lib.mjs:923 (should a worktree borrow the main checkout's virtual environment, with its own code put first on Python's path?), scripts/loop.mjs:209 (is a Go proof per file enough evidence, given the limits under Not verified?), scripts/lib.mjs:159 (are these the publish commands that must always wait for a person?)
Lenses run: correctness, simplicity, tests, security, operability
Revert: git revert of the merge commit; no data to back out. Go repos set up in between keep a proof command with {packages} and {tests}, which older versions do not understand: reset it with sdlc proof-command
Checked mechanically: on 437bca9, the full suite and evals; all 17 new tests fail on main (ce1923f) and pass here; the reproductions of F1 to F6 rerun and fixed
Could not check: Windows; a real pip install -e in the review (simulated with a .pth file); Go workspaces and nested modules; the customer runs, which the reviewer did not repeat

## Not verified

- No PR was opened for the trial repos: their origin was a local folder on purpose, so opening the PR itself was not tried.
- Windows: the `.venv\Scripts` path and the quoting of the Go proof in cmd.exe were not run.
- Limits of the Go proof, for a person to catch: `t.Skip`, a `TestMain` that always exits 0, one file that names two criteria, and a test that needs a helper defined in another test file.
- Go workspaces and nested modules were not tried.
- Rust, Java and Ruby were not taken past setup: a person has to send their commands.
- The README's "tells the reviewer where to look" is what the PRs contain; whether it saves reviewers time has not been measured.

Left for later: #167 (Rust tests cannot be proved) and #168 (a folder origin is read as a GitHub repo).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWp74R5dUYiLxxc3oqkt
