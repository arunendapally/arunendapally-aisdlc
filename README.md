# ai-sdlc

**Pull requests from Claude Code agents that tell the reviewer where to look.** Every PR that ai-sdlc raises gives its risk, names the few `file:line` places that need a person's judgement, says whether the new tests were shown to fail without the change, and lists what nobody checked. From [a real one](https://github.com/arunendapally/arunendapally-aisdlc/pull/161), shortened:

> **Risk:** medium, because it changes the gate that newly set up repos get, and touches no high-risk path
>
> **Look here first:** `scripts/checks.mjs:27` (is it right that a check which fails at setup is left out of the gate and only reported?)
>
> **Not verified:** Windows, and .NET 9 and 10. Real Go and TypeScript repos: the checks chosen for them are tested, the tools were not run.

Behind that PR is a governed development cycle. Agents write the spec, the tests and the code, review their own work and raise a pull request. A person states the intent at the start and decides at the PR review. Every gate in between passes on evidence (tests, a proof that the tests can fail, a review ledger), not on someone's say-so, and local guards refuse what a PR could not undo: leaked secrets, force pushes, pushes to main, merges, deploys and production changes.

It is a Claude Code plugin, MIT licensed, and it runs on the Claude Code seats your developers already have: no API key, no billed tokens in CI, no server to host.

![From a request to a raised PR: intent, Define, Design (full lane only), Build, Verify, then the PR review where a person decides.](images/ai-sdlc-flow.svg)

## Who it is for

- **Engineering teams adopting coding agents** who want agent speed without unreviewed code reaching main.
- **Tech leads and engineering managers** who need every agent change to arrive as a small PR that says what it proved and what it did not verify.
- **Platform, security and governance teams** who need to show where a human decides, what an agent can and cannot do, and the audit trail behind each change. Start with [Security and governance](docs/security-and-governance.md).
- **Teams taking over an existing codebase**, who can get a read-only health card and ranked technical backlog with `/ai-sdlc:assess` before changing anything.

It sits inside your existing process. Your backlog, sprints, ticketing, code review rules, CI and release train stay as they are; ai-sdlc runs one backlog item from "picked up" to "PR raised". If you work in Scrum or SAFe, read [Coming from Scrum or SAFe](docs/coming-from-scrum.md).

## What you get

| | |
|---|---|
| **Two lanes** | **Light** (Define, Build, Verify) for most work, and **full** (adds Design with ADRs) for data migrations, high-risk paths and new services. Bugs, tasks and hotfixes are kinds of the light lane with one document each. Triage picks the lane; risk moves work up, never down without a person. |
| **Evidence-based gates** | Each gate is a command (`sdlc request`) that checks the artefacts and the runs: every requirement has a Gherkin scenario, every scenario has a test, the new tests pass on the branch and fail on the base code (`sdlc proof`), the passing count never drops below its baseline, the PR is under the lane's size limit, and the pre-review ledger has no open findings. A person is asked only where no evidence can stand in for them. |
| **A human at the decisions that matter** | The person states the intent and reviews the PR ([ADR-0010](docs/adr/0010-the-pr-review-is-the-human-gate.md)). Repos that need a named sign-off on Define or Design set `gateOwners`. Merge, deploy and release stay your org's process ([ADR-0008](docs/adr/0008-the-plugin-stops-at-a-raised-pr.md)). |
| **Guards only where a PR cannot help** | Hooks and Claude Code permission rules refuse secrets, force pushes, pushes to protected branches, deletes outside the repo, deploys, publishes, merges and production changes, and ask before CI and ownership edits. Everything a PR can undo is left to the gates and the review ([ADR-0011](docs/adr/0011-guards-refuse-only-what-a-pr-cannot-undo.md)). Your GitHub ruleset is the real enforcement; the kit includes one. |
| **Four expert agents** | Product owner, architect, pre-reviewer and safe AI SDLC expert, on top of the session that builds. The strongest model sits where judgement is scarce. |
| **PRs a reviewer can trust** | Every PR body carries the test results against the baseline, the proof, a pre-review with risk, "look here first" `file:line` pointers and a revert step, and a `## Not verified` section. CI checks the body, the size and the gate record. |
| **An agent working contract** | [standards/agent-contract.md](standards/agent-contract.md): the spec is the goal, tests first, the coverage floor only goes up, failures become guards, and done is a raised PR with its proof. |
| **Brownfield assessment** | `/ai-sdlc:assess` runs free scanners you have installed (Gitleaks, OSV-Scanner, Opengrep, Trivy, scc), reads git history for hotspots and writes a health card, a golden test plan and a ranked backlog. It changes nothing. |
| **Memory that does not rot** | `knowledge/` pages name their sources and the commit they were checked at; `sdlc knowledge check` flags a page whose sources changed. |

## Quick start

You need Claude Code, Node 22 or later, git and the GitHub CLI (`gh`). Used on Windows (PowerShell) and Linux; macOS should work but is untested.

```bash
claude plugin marketplace add arunendapally/arunendapally-aisdlc
```

```bash
claude plugin install ai-sdlc@arunendapally-aisdlc
```

Open a new Claude Code session in your product repo and set the repo up once, on a branch. `sdlc` is not a program in your terminal: send it as a message in the session, and Claude runs it.

```
sdlc init-repo
```

It adds the constitution, agent rules, config, standards and Claude Code permission rules, never overwrites a file, and sets the test and proof commands from what the repo holds. It knows Node, Python, Go and .NET repos; in any other, it tells you which two commands to set. Check those two in `.ai-sdlc/config.json`, then merge the branch before you ask for work. For a team, use `sdlc init-repo --ci` to add the GitHub workflows, ruleset and CODEOWNERS too.

Then ask for work in plain words, for example "add a saved-for-later list to the cart". The agent opens a branch in the right lane, asks you for the intent, writes the spec and tests, builds, reviews and raises the PR. To name it yourself: `sdlc worktree light saved-for-later`.

## Read next

| If you are | Read |
|---|---|
| A developer trying it | [Getting started](docs/getting-started.md) |
| Rolling it out to teams | [Enterprise adoption guide](docs/enterprise-adoption.md) |
| Reviewing it for security or compliance | [Security and governance](docs/security-and-governance.md) |
| Wanting the whole process and why | [How it works](docs/org-ai-sdlc-process.md) and the [ADRs](docs/adr/) |
| Coming from Scrum or SAFe | [Coming from Scrum or SAFe](docs/coming-from-scrum.md) |
| Using Cursor, Copilot or another agent | [Other agents](docs/other-agents.md): which guarantees hold without Claude Code |
| Curious where it came from | [The original story](docs/story.md) and [first principles](docs/first-principles.md) |

All docs are indexed in [docs/README.md](docs/README.md). Release notes are in [CHANGELOG.md](CHANGELOG.md) and [docs/releases/](docs/releases/).

## What is in this repo

| Path | What it is |
|---|---|
| [`agents/`](agents/) | The four expert subagents |
| [`commands/`](commands/) | The stage commands (`/ai-sdlc:define`, `design`, `build`, `verify`), the light-lane kinds (`bug`, `task`, `hotfix`), `plan`, `pre-review`, `learn`, `assess`, `incident` and `retro` |
| [`hooks/`](hooks/), [`scripts/`](scripts/) | The guardrail hooks and the `sdlc` CLI that runs every gate |
| [`skills/`](skills/) | The process summary agents follow, with templates for every artefact, and the C4 model page builder |
| [`standards/`](standards/) | The agent contract, engineering and testing standards, the review checklist and the traps log |
| [`templates/repo/`](templates/repo/) | The kit a product repo gets: constitution, agent rules, config and standards, plus CI workflows, PR template, ruleset and CODEOWNERS with `--ci` |
| [`evals/`](evals/) | 29 golden tasks (one per promise the process makes, run in CI) and agent evals that score real agents' answers on your Claude Code quota |
| [`tests/`](tests/) | The test suite for every hook, guard, lane and CI script (`npm test`) |

The optional [`ai-sdlc-autopilot`](https://github.com/arunendapally/ai-sdlc-autopilot) mod, listed in the same marketplace, adds a gate board, stage rules in every turn and a test-and-fix loop.

## Status and support

ai-sdlc is at version 0.14 and changes often; read the release notes before you update. It is maintained by one person, with no commercial support or SLA. Report problems and ideas as [GitHub issues](https://github.com/arunendapally/arunendapally-aisdlc/issues). Each PR to this repo runs the test suite and the golden evals; see [Security and governance](docs/security-and-governance.md#not-verified) for what has not been proven in a real organisation yet.

## License

[MIT](LICENSE).
