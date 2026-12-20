# Enterprise adoption guide

For the platform lead or engineering manager bringing ai-sdlc to more than one team. It covers what it costs, what to check first, how to run a pilot, and how to roll it out with control over the version your developers run. The developer's own first steps are in [Getting started](getting-started.md); the security review is in [Security and governance](security-and-governance.md).

## What it costs

- **Claude Code seats you already have.** Agents run in each developer's Claude Code session on their own subscription quota. There is no API key to issue, no billed tokens in CI, and no server to host. The plugin's own agent evals also run on the signed-in person's quota (`npm run eval:agents:check`), so improving the process does not need a billing account either.
- **No new CI minutes of note.** The CI templates run your existing test command plus three small Node scripts (PR body, PR size, gate record).
- **Reviewer time, spent better.** PRs are capped by lane (300 changed lines for light work, 400 for full, 200 for bugs and tasks, 100 for hotfixes) and arrive with a pre-review that points to the two or three places that need a person's judgement.

## Prerequisites

| Need | Version or note |
|---|---|
| Claude Code | A current release, with plugins enabled by your org's managed settings |
| Node.js | 22 or later, on every developer machine and CI runner that runs the `sdlc` CLI |
| git and GitHub CLI (`gh`) | `gh` signed in as the developer, for pushing branches and opening PRs |
| GitHub | Repos on GitHub (cloud or Enterprise Server) with rulesets and Actions. Other forges can use the `sdlc` CLI; the CI and ruleset templates are GitHub-specific |
| Operating systems | Windows (PowerShell), macOS and Linux |
| Test command | One command that runs your types, lint and tests, and ideally one that runs given test files (for the proof) |

## Step 1: Security review

Give your security team [Security and governance](security-and-governance.md). The points they usually ask about:

- Agents cannot push to main, merge, deploy, publish or touch production, and cannot edit the gate config, CI or CODEOWNERS. GitHub's ruleset enforces the same for everyone.
- No telemetry, no API key, no ai-sdlc server. The feedback loop that files run findings as issues is off until a person points it at a repo (`feedbackRepo`); point it at one inside your organisation. Outbound calls are your own git remote, plus public vulnerability feeds when someone runs `/ai-sdlc:assess`.
- Each change leaves a spec, a review ledger and a PR body with its proof and what was not verified.

## Step 2: Pilot with one team

Pick one team and one repo with a working test suite. Two weeks is usually enough to see the full loop several times.

1. **Install the plugin** for the pilot developers (see [Control the version](#control-the-version) to install from your own mirror).
2. **Add the repo kit on a branch.** In the repo, a developer runs `sdlc init-repo` in Claude Code, commits what it adds on a branch, and merges it through your normal PR process. It never overwrites an existing file.
3. **Set the checks.** In `.ai-sdlc/config.json`, check `gateCommand` (your whole pipeline as one command) and `proofCommand` (runs given test files, with `{files}`). Only a person can edit this file. If your repo measures coverage, put the coverage tool's own threshold in `gateCommand`; agents may raise it, never lower it.
4. **Turn on the GitHub ruleset** from `.github/rulesets/main.json`, and replace the teams in `.github/CODEOWNERS` with yours. This is the enforcement that holds even if a local hook is bypassed.
5. **Give agents a GitHub identity with no admin or bypass rights**: the developer's own `gh` sign-in, or a GitHub App or fine-grained token scoped to the repo.
6. **Run real work, smallest first:** one bug, then one chore (task), then one small story in the light lane. Leave the full lane for work that changes data or needs a design review.

**What to measure.** `sdlc metrics` reports hours per stage and per wait, and rework. Compare cycle time and review time with the team's recent PRs, and count PRs sent back at review. `sdlc status` shows what waits on whom.

## Existing codebases: assess first

For a repo the team is taking over, run `/ai-sdlc:assess` before the pilot's first change. It runs the free scanners installed on the machine (Gitleaks, OSV-Scanner, Opengrep, Trivy, scc), reads the git history for hotspots, and writes `docs/assessment/<date>/`: a health card (how stale, how exposed), a golden test plan for the hotspots, and a ranked technical backlog. It changes, upgrades and files nothing; scanners you lack become backlog items. Add the backlog to your tracker, and take the top items as tasks or bugs.

## Step 3: Roll out

- **Repo by repo.** Each repo runs `sdlc init-repo` once on a branch, sets its own checks, and turns on the ruleset. Teams keep their own CODEOWNERS.
- **Named approvers where policy needs them.** By default Define and Design pass on their checks and the PR review is the human gate. Where your policy needs a named sign-off before Build, list approvers per gate by git user name: `"gateOwners": { "1": ["Product Lead"], "3": ["Architect"] }`.
- **Limit work in progress.** `"wipLimit": 3` stops new features starting while that many gates wait on a person. Bugs and tasks carry on.
- **Map to your tracker.** Pass `--ticket ABC-123` (or `--issue 42`) when starting work; branch names follow `"branchNames"` in the config (default `feature/`, `bugfix/`, `chore/`, `hotfix/`).
- **Other coding agents.** Teams on Cursor, Copilot or similar keep the CLI checks, the CI checks and the ruleset, but not the hooks. See [Other agents](other-agents.md) for exactly what changes.

## Control the version

ai-sdlc is at 0.13 and changes often. To decide what your developers run:

1. **Mirror the repo** into your GitHub organisation, and add your mirror as the marketplace instead of the public one:

   ```bash
   claude plugin marketplace add your-org/ai-sdlc-mirror
   ```

   Add `--scope project` to declare it in the repo's shared Claude Code settings, so everyone who opens that repo gets the same marketplace.
2. **Update the mirror on your schedule.** Read the release notes in `docs/releases/`, run `npm test` and `npm run eval` on the mirror, then move it to the new release tag.
3. **Developers update** with `claude plugin marketplace update <marketplace>` and `claude plugin update ai-sdlc@<marketplace>`, then start a new session so the hooks reload.

## Support and feedback

There is no commercial support or SLA; the plugin is maintained by one person under the MIT license. Report problems as GitHub issues on the plugin repo, and leave out anything internal: issue text on a public repo is public. Platform owners can improve the process from their own evidence with `/ai-sdlc:retro`, which proposes at most three plugin changes per run, each proven by an eval, as a PR for a person to review.

## Not verified

- No organisation larger than the maintainer's has run the rollout above end to end yet; it is the recommended path from the design and the pilot runs so far.
- The ruleset template is untested on GitHub Enterprise Server.
- Plugin behaviour under every org's managed Claude Code settings is untested; a managed setup that disables plugin hooks removes the local guards (the GitHub ruleset still holds).
