# Security and governance

For platform, security and governance reviewers deciding whether teams may use ai-sdlc. It says what the plugin can and cannot do, where each control is enforced, what leaves the developer's machine, and what evidence each change leaves behind. Claims name the script or decision record behind them where there is one, so you can check them against the version you install.

## In one paragraph

ai-sdlc runs inside the developer's own Claude Code session, under their identity and their Claude subscription. Agents work on a feature branch and stop at a raised pull request. Local guards refuse what a pull request could not undo: leaked secrets, force pushes, pushes to a protected branch, deletes outside the repo, deploys, publishes, merges and production changes. Everything a PR can undo is judged by the gates, CI and the review instead ([ADR-0011](adr/0011-guards-refuse-only-what-a-pr-cannot-undo.md)). A person states the intent and decides at the PR review. Every change leaves a spec folder, a review ledger and a PR body that records what was proved and what was not verified.

## Trust boundaries

| Boundary | Who is trusted | Enforced by |
|---|---|---|
| The developer's machine | The developer, and the agent acting for them within the guards | This plugin's Claude Code hooks (`hooks/hooks.json`) and the permission rules `sdlc init-repo` writes into `.claude/settings.json` |
| The feature branch | Agents may commit and push here | The guards refuse force pushes and pushes to a protected branch |
| The pull request | CI checks, then a person who is not the author | Required checks and the ruleset, added by `sdlc init-repo --ci` and applied by an admin |
| The default branch, deploys, releases | Your org's people and process only | GitHub ruleset, CODEOWNERS, your deploy pipeline. The plugin never acts here ([ADR-0008](adr/0008-the-plugin-stops-at-a-raised-pr.md)) |

The local guards make a breach fail early and explain itself. **GitHub is the enforcement.** The guards match commands and paths, so a determined agent could find a way round them locally. With the ruleset applied, and no bypass rights on the identity the agent uses, a change still cannot reach your default branch without the required checks and another person's approval. Until an admin applies the ruleset, that protection does not exist: the plugin cannot turn it on for you.

## What the guards refuse

There are two local layers. The pre-tool hook (`scripts/hooks/pre-tool.mjs`) runs before every Bash, PowerShell, file, web, agent, skill and MCP tool call. Claude Code permission rules (`scripts/permissions.mjs`) repeat the hard limits as native `deny` and `ask` rules in the repo's `.claude/settings.json`.

| The hook refuses | Notes |
|---|---|
| Force push, or a push to a protected branch | Agents push their feature branch and open a PR. The first push to an empty remote is allowed |
| Merging (including through `gh api` writes), deploying, publishing packages, creating releases, `terraform apply`, changing rulesets or repo secrets | Matched against known commands (`deployPatterns` in `scripts/lib.mjs`). Add your own deploy tool there through the repo config |
| Production commands that are not read-only probes | Recognised by name: `aws`, `gcloud` or `az` with `prod`, `kubectl` with a prod context. Add your own in `prodPatterns` |
| Known secret formats in a command or a written file, and shell access to `.env`, `.pem` and SSH key files | The Stop hook also refuses to finish while added lines hold one (`scripts/hooks/stop.mjs`). This is pattern matching for common key formats, not a full scanner; the CI kit runs Gitleaks |
| Direct writes to the gate config (`.ai-sdlc/`), feature state and Claude settings, and shell writes to CI and CODEOWNERS | A script that rewrites a state file can get past this; the PR diff shows it |
| Deleting a folder tree outside the repo, piping a download into a shell (`curl ... \| sh`) | Scratch folders in the system temp directory are allowed, and so is a folder the same command made with `mktemp` |
| MCP tools whose names merge, deploy, publish or change settings | Unless a person lists one in `mcpAllow` |
| Commands only a person may give: approving or rejecting a gate, declaring a hotfix, changing lane, resuming after a pause | A person can allow a specific command with `bashAllow` in the config |

The permission rules also **ask a person** before an edit to CI workflows, CODEOWNERS, agent and hook files, `.mcp.json` and the repo's high-risk paths. A repo set up before these rules existed has none until someone runs `sdlc init-repo` again.

**What the guards leave to the PR.** Local commits on main, `--no-verify`, code written before its stage, a bug fix that touches a dependency and an edited test are not refused locally. The gates, the test proof, CI and the reviewer judge them.

**Bypass mode turns the hook off.** In a session a developer starts in Claude Code's `bypassPermissions` mode, the hook refuses nothing except a person's pause, and logs what it would have refused ([ADR-0006](adr/0006-bypass-mode-means-no-guard-stops-the-session.md)). If your policy needs the local guards, disable that mode in your managed Claude Code settings.

**Refusals are final.** Every refusal tells the agent it is an answer, not an error, so it should not retry, rephrase or reach for another tool. A second refusal by the same guard holds the session to read-only until a person replies: on a feature branch only the secret and production guards count, on a protected branch every guard does ([ADR-0009](adr/0009-light-feature-branches.md)).

**It fails closed.** If the hook crashes or the config cannot be read, only reads are allowed until a person fixes the cause.

**Kill switch.** A person types `sdlc pause`, and every agent write and command in that repo is refused until they type `sdlc resume`.

## Where a person decides

| Decision | Default | Stricter option |
|---|---|---|
| What the work is for (the intent) | A person, always. Agents build to it and show it back | |
| Define and Design gates | Pass on their checks on the feature branch ([ADR-0007](adr/0007-feature-branch-runs-on-checks-until-the-pr.md), [ADR-0010](adr/0010-the-pr-review-is-the-human-gate.md)). Design waits for a person on data work or a risky Security and privacy section | Name approvers per gate in `gateOwners`, or set `personGates`. Only those people can approve. The name recorded is their git user name, or their display name in a Claude project thread; neither is a verified identity, so use the GitHub review as your proof of who approved |
| Declaring a hotfix | A person, always | |
| The PR | A person who is not the author, once the ruleset is applied | Raise `required_approving_review_count` |
| Merge, deploy, release | Your org's process. The plugin never does them | |

Agents cannot approve on a person's behalf: the prompt hook records an approval only from what a person typed, and the pre-tool hook refuses an agent's shell command that tries.

## Evidence-based gates

A gate is a command, `sdlc request <feature>`, not a judgement call. For a feature, in either lane, it refuses and lists every reason when any of these is missing. For a bug or a task some evidence only warns (an empty section, an unproved repro, a missing failing run), and the warning reaches the reviewer in the PR ([ADR-0009](adr/0009-light-feature-branches.md)).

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
- **Outbound calls the plugin makes.** `git` and `gh` against your own remote, to push the feature branch, open the PR and read checks. `/ai-sdlc:assess`, when someone runs it, fetches public vulnerability data: the CISA Known Exploited Vulnerabilities list, FIRST EPSS scores for the CVE ids found, and endoflife.date for the runtimes found (`scripts/assess.mjs`). `--offline` skips those lookups. The scanners it runs are separate tools with their own network use: OSV-Scanner, Opengrep and Trivy may each contact their own service or download rules, so check them against your policy.
- **What the agent itself can reach.** Claude Code's web tools and any MCP servers the developer connected are outside the plugin. Control those with your managed Claude Code settings.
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
- Every PR to the plugin runs the test suite (492 tests in December 2026) and 29 golden evals, one per promise the process makes (agents cannot approve, no merge or deploy, the kill switch works, and so on). CI fails if any task that passed in the baseline fails now.
- To control what your developers run, mirror the repo into your own marketplace; see the [enterprise adoption guide](enterprise-adoption.md#control-the-version).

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
- The guards are tested with recorded hook input (`npm test`). They have not had an external security review, and the slimmer guard and permission rules (ADR-0011, December 2026) have not yet been exercised in a live session.
- The framework mapping above is the maintainer's reading, not an auditor's.
