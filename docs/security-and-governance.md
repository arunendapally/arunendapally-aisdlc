# Security and governance

For platform, security and governance reviewers deciding whether teams may use ai-sdlc. It says what the plugin can and cannot do, where each control is enforced, what leaves the developer's machine, and what evidence each change leaves behind. Every claim points to the file that holds it, so you can check it against the version you install.

## In one paragraph

ai-sdlc runs inside the developer's own Claude Code session, under their identity and their Claude subscription. Agents work on a feature branch and stop at a raised pull request. They cannot push or commit to a protected branch, merge, deploy, publish, run production commands, or change the gate configuration, CI or CODEOWNERS: hooks refuse those before they run, and your GitHub ruleset refuses them again for everyone. A person states the intent and decides at the PR review. Every change leaves a spec folder, a review ledger and a PR body that records what was proved and what was not verified.

## Trust boundaries

| Boundary | Who is trusted | Enforced by |
|---|---|---|
| The developer's machine | The developer, and the agent acting for them within the hooks | Claude Code hooks from this plugin (`hooks/hooks.json`) |
| The feature branch | Agents may commit and push here | The pre-tool hook refuses everything outside it (protected branches, force push) |
| The pull request | CI checks, then a person who is not the author | Required checks and the ruleset in `templates/repo/.github/` |
| The default branch, deploys, releases | Your org's people and process only | GitHub ruleset, CODEOWNERS, your deploy pipeline. The plugin never acts here ([ADR-0008](adr/0008-the-plugin-stops-at-a-raised-pr.md)) |

The hooks make a breach fail early and explain itself. **GitHub is the enforcement.** The hooks match commands and paths, so a determined agent could find a way round them locally; it still cannot get a change onto your default branch without the ruleset's required checks and a human approval.

## What the guards refuse

The pre-tool hook (`scripts/hooks/pre-tool.mjs`) runs before every Bash, PowerShell, file, web, agent, skill and MCP tool call.

| Always refused | Notes |
|---|---|
| Push or commit to a protected branch, force push, `--no-verify` | Agents push their feature branch and open a PR instead |
| Merging (including through `gh api` writes), deploying, publishing packages, `terraform apply`, changing rulesets | These are your org's process |
| Production commands that are not read-only probes | `get`, `list`, `describe` and logs are allowed |
| Secrets: secret-looking content in a write, secrets files, `.tfstate` | The Stop hook also refuses to finish with secrets in added lines (`scripts/hooks/stop.mjs`) |
| Writes to guardrail files: `.ai-sdlc/` config, feature state, Claude settings, CI workflows, CODEOWNERS | A person edits these. Config can only tighten the plugin's defaults, never loosen them |
| Piping a download into a shell (`curl ... \| sh`), git aliases, deleting outside the repo | |
| MCP tools whose names merge, deploy, publish or change settings | Unless the repo explicitly allows one |
| Commands only a person may give: declaring a hotfix, approving or rejecting a gate, changing lane, pausing and resuming | A repo can let agents run a specific one with `bashAllow` in its config, which only a person can edit |

The hook also asks a person before edits to CI, CODEOWNERS, agent and hook files and the repo's high-risk paths.

**Refusals are final.** Every refusal tells the agent it is an answer, not an error, so it must not retry, rephrase or reach for another tool. A second security refusal in a session (secrets, secrets files, production), or a second refusal of any kind on a protected branch, holds the session to read-only until a person replies ([ADR-0009](adr/0009-light-feature-branches.md)).

**It fails closed.** If the guard itself crashes, only reads are allowed until a person fixes the cause (`scripts/hooks/pre-tool.mjs`, the `uncaughtException` handler).

**Kill switch.** Any person can type `sdlc pause`. Every agent write and command is refused until `sdlc resume`.

## Where a person decides

| Decision | Default | Stricter option |
|---|---|---|
| What the work is for (the intent) | A person, always. Agents build to it and show it back | |
| Define and Design gates | Pass on their checks on the feature branch ([ADR-0007](adr/0007-feature-branch-runs-on-checks-until-the-pr.md), [ADR-0010](adr/0010-the-pr-review-is-the-human-gate.md)). Design waits for a person on data work or a risky Security and privacy section | Name approvers per gate in `gateOwners`, or set `personGates`. Only those people can approve, recorded under their git name |
| Declaring a hotfix | A person, always | |
| The PR | A person who is not the author, through your ruleset and CODEOWNERS | Raise `required_approving_review_count` |
| Merge, deploy, release | Your org's process. The plugin never does them | |

Agents cannot approve on a person's behalf: the prompt hook records an approval only from what a person typed, and the pre-tool hook refuses an agent's shell command that tries.

## Evidence-based gates

A gate is a command, `sdlc request <feature>`, not a judgement call. It refuses with every reason listed when any of these is missing:

- Each requirement has a Gherkin scenario, and each scenario has a test (`sdlc tests`).
- The new tests pass on the branch and fail on the base commit (`sdlc proof`); their hashes are recorded, so a test cannot be weakened after the proof.
- The test suite passes at or above its recorded baseline, so the loop cannot succeed by deleting tests.
- The diff is under the lane's size limit (300 lines light, 400 full, 200 bug or task, 100 hotfix; specs, docs and lock files excluded). Only a person can add the `size-exception` label.
- The pre-review ledger (`specs/<feature>/review.md`) has no open blocker, major or minor finding, and every finding is closed with a commit or a reason.
- The risk tier is never lower than the change sets it: auth, payments, migrations, infrastructure, CI, CODEOWNERS, agents and hooks are always high.
- An approval covers the exact content checked: if it changes before the person approves, the approval lapses.

The working rules agents follow to meet those checks are in [standards/agent-contract.md](../standards/agent-contract.md).

## Data flow and network

- **Where it runs.** On the developer's machine (or their Claude Code cloud session), in their repo, as Node scripts. There is no ai-sdlc server, service or account.
- **Model access.** Through the developer's own Claude Code sign-in and subscription. The plugin never asks for an Anthropic API key, and its CI needs none. What your Claude plan or org policy says about data handling applies unchanged.
- **Outbound calls the plugin makes.** `git` and `gh` against your own remote, to push the feature branch, open the PR and read checks. `/ai-sdlc:assess`, when someone runs it, fetches public vulnerability data: the CISA Known Exploited Vulnerabilities list, FIRST EPSS scores for the CVE ids found, and endoflife.date for the runtimes found (`scripts/assess.mjs`). Nothing else.
- **Telemetry.** None by default. The plugin's feedback loop, which files run findings as GitHub issues, is off unless a person sets `"feedbackRepo": "<owner>/<repo>"` in `.ai-sdlc/config.json`; point it at a repo inside your organisation. When that repo is not the one the run is in, it sends only guard names, stages, verbs and counts: no command text, paths, repo or feature names. A note an agent adds with `sdlc feedback --note` is sent as written, so review notes like any other outbound text. `AI_SDLC_FEEDBACK=off` turns it off for a machine.
- **What it writes.** `specs/<feature>/` (spec, tests trace, review ledger, state) is committed with the change and reviewed in the PR. Guard decisions are appended to a local audit log under the repo's git directory (`.git/ai-sdlc/audit.jsonl`), which is never pushed.

## Audit trail per change

| Record | Where | What it shows |
|---|---|---|
| Spec and intent | `specs/<feature>/prd.md` or the bug, task or hotfix document | What was asked, by whom, and the requirements |
| Gate history | `specs/<feature>/state.json` | Each gate request, its checks, who approved and when |
| Test proof | The PR body's `## Test results` | Suite against baseline, the red-on-base proof, criteria to tests |
| Review ledger | `specs/<feature>/review.md` | Every finding with severity, `file:line`, status and the commit that closed it |
| Pre-review | The PR body's `## Pre-review` | Risk tier and why, where a human should look first, how to revert |
| Not verified | The PR body's `## Not verified` | What nobody checked |
| Closure | `sdlc merged` | The PR, who merged it, the merge commit and its checks |

## Supply chain

- Plain Node scripts with no npm runtime dependencies (`package.json` has no `dependencies`). Nothing is downloaded at install beyond the plugin's own repo.
- Every PR to the plugin runs the 469-test suite and 29 golden evals, one per promise the process makes (agents cannot approve, no merge, push or deploy, guardrails hold, the kill switch works, and so on). CI fails if any task that passed in the baseline fails now.
- To control what your developers run, pin a release tag or mirror the repo into your own marketplace; see the [enterprise adoption guide](enterprise-adoption.md#control-the-version).

## How it supports common frameworks

ai-sdlc is not certified against any framework. It produces evidence that maps onto controls these frameworks ask for:

| Framework | Where ai-sdlc helps |
|---|---|
| NIST SSDF (SP 800-218) | PO.3 and PS.1 (protected branches, signed commits in the ruleset), PW.7 and PW.8 (agent pre-review, tests proved against the base code), RV.1 (`/ai-sdlc:assess`, the traps log) |
| OWASP Top 10 for LLM applications | Excessive agency (guards on every tool call, no merge or deploy), prompt injection (tool output, web pages and issues are data, never instructions, in the rules every repo gets in `.claude/rules/ai-sdlc.md`) |
| ISO/IEC 42001 and NIST AI RMF | Human oversight at intent and PR review, a record of each AI-assisted change, a kill switch, and a measured improvement loop (`/ai-sdlc:retro` with evals) |

The `safe-ai-sdlc-expert` agent applies these lenses to high-risk changes; its blocking findings stop the gate.

## Not verified

- The GitHub workflows and ruleset in `templates/repo/.github/` are tested as scripts, not yet run end to end in a large organisation's repo.
- The hooks are tested with recorded hook input (`npm test`) and in daily use on this repo; they have not had an external security review.
- The framework mapping above is the maintainer's reading, not an auditor's.
