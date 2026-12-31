# Enterprise adoption guide

For the platform lead or engineering manager bringing ai-sdlc to more than one team. It covers what it costs, what to check first, how to run a pilot, and how to roll it out with control over the version your developers run. The developer's own first steps are in [Getting started](getting-started.md); the security review is in [Security and governance](security-and-governance.md).

## What it costs

- **Claude Code seats you already have.** Agents run in each developer's Claude Code session on their own subscription quota. There is no API key to issue, no billed tokens in CI, and no server to host. The plugin's own agent evals also run on the signed-in person's quota (`npm run eval:agents:check`), so improving the process does not need a billing account either.
- **Some CI minutes, if you add the CI kit.** `sdlc init-repo --ci` adds workflows that run on each PR: three small Node scripts (PR body, PR size, gate record), Gitleaks, GitHub's dependency review, your tests, and unit, subsystem, API and end-to-end jobs. Remove the jobs your own pipeline already covers.
- **Two third-party terms to check.** The Gitleaks action needs a license key for organisation accounts, and dependency review on private repos needs GitHub's paid security features. Swap in your own scanners if you do not have them.
- **Reviewer time, spent better.** PRs are capped by lane (300 changed lines for light work, 400 for full, 200 for bugs and tasks, 100 for hotfixes) and arrive with a pre-review that points to the two or three places that need a person's judgement.

## Prerequisites

| Need | Version or note |
|---|---|
| Claude Code | A current release, with plugins enabled by your org's managed settings |
| Node.js | 22 or later, on every developer machine and CI runner that runs the `sdlc` CLI |
| git and GitHub CLI (`gh`) | `gh` signed in as the developer, for pushing branches and opening PRs |
| GitHub | Repos on GitHub (cloud or Enterprise Server) with rulesets and Actions. Other forges can use the `sdlc` CLI; the CI and ruleset templates are GitHub-specific |
| Operating systems | Used on Windows (PowerShell) and Linux; macOS is untested |
| Test command | One command that runs your types, lint and tests, and ideally one that runs given test files (for the proof) |

## Step 1: Security review

Give your security team [Security and governance](security-and-governance.md). The points they usually ask about:

- Local guards refuse secrets, force pushes, pushes to main, merges, deploys, publishes and production changes, and ask before CI and CODEOWNERS edits. They match known commands, so the GitHub ruleset, once you apply it, is what protects main.
- A session started in `bypassPermissions` mode skips the hook. Disable that mode in managed settings if your policy needs the local guards.
- No telemetry, no API key, no ai-sdlc server. The feedback loop that files run findings as issues is off until a person points it at a repo (`feedbackRepo`); point it at one inside your organisation. Outbound calls are your own git remote, plus public vulnerability feeds when someone runs `/ai-sdlc:assess`.
- Each change leaves a spec, a review ledger and a PR body with its proof and what was not verified.

## Step 2: Pilot with one team

Pick one team and one repo with a working test suite. Two weeks is usually enough to see the full loop several times.

1. **Install the plugin** for the pilot developers (see [Control the version](#control-the-version) to install from your own mirror).
2. **Add the repo kit on a branch.** In the repo, a developer asks Claude Code to run `sdlc init-repo --ci`, commits what it adds on a branch, and merges it through your normal PR process. `--ci` matters: without it no workflow, ruleset or CODEOWNERS is added. It never overwrites an existing file, and it adds permission rules to `.claude/settings.json` beside whatever is there.
3. **Set the checks.** In `.ai-sdlc/config.json`, check `gateCommand` (your whole pipeline as one command) and `proofCommand` (runs given test files, with `{files}`). Only a person can edit this file. If your repo measures coverage, put the coverage tool's own threshold in `gateCommand`; agents may raise it, never lower it.
4. **Turn on the GitHub ruleset.** Replace the owners in `.github/CODEOWNERS` with your teams, then a repo admin applies `.github/rulesets/main.json` ([the command](getting-started.md#6-set-it-up-for-a-team)). It requires signed commits, so set up commit signing first or remove that rule. This is the enforcement that holds even if a local guard is bypassed.
5. **Give agents a GitHub identity with no admin or bypass rights**: a GitHub App or fine-grained token scoped to the repo, or the developer's own `gh` sign-in if that account has neither. A PR raised under the developer's sign-in needs someone else to approve it.
6. **Run real work, smallest first:** one bug, then one chore (task), then one small story in the light lane. Leave the full lane for work that changes data or needs a design review.

**What to measure.** `sdlc metrics` reports hours per stage and per wait, rework, and the tokens each piece of work used (from the Claude Code sessions on the machine you run it on). Compare cycle time and review time with the team's recent PRs, and count PRs sent back at review. `sdlc status` shows what waits on whom.

## Existing codebases: assess first

For a repo the team is taking over, run `/ai-sdlc:assess` before the pilot's first change. It runs the free scanners installed on the machine (Gitleaks, OSV-Scanner, Opengrep, Trivy, scc), reads the git history for hotspots, and writes `docs/assessment/<date>/`: a health card (how stale, how exposed), a golden test plan for the hotspots, and a ranked technical backlog. It changes, upgrades and files nothing; scanners you lack become backlog items. Add the backlog to your tracker, and take the top items as tasks or bugs.

## Step 3: Roll out

- **Repo by repo.** Each repo runs `sdlc init-repo --ci` once on a branch, sets its own checks, and turns on the ruleset. Teams keep their own CODEOWNERS.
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

   Add `--scope project` to declare it in the repo's shared Claude Code settings, so everyone who opens that repo gets the same marketplace. The marketplace keeps the name in `.claude-plugin/marketplace.json` (`arunendapally-aisdlc`) unless you change it in your mirror. Its `ai-sdlc-autopilot` entry points at a separate public repo: mirror that too, or remove the entry.
2. **Update the mirror on your schedule.** Read the release notes in `docs/releases/`, run `npm test` and `npm run eval` on the mirror, then move it to the new release tag.
3. **Developers update** with `claude plugin marketplace update <marketplace>` and `claude plugin update ai-sdlc@<marketplace>`, then start a new session so the hooks reload.

## Support and feedback

There is no commercial support or SLA; the plugin is maintained by one person under the MIT license. Report problems as GitHub issues on the plugin repo, and leave out anything internal: issue text on a public repo is public. Platform owners can improve the process from their own evidence with `/ai-sdlc:retro`, which proposes at most three plugin changes per run, each proven by an eval, as a PR for a person to review.

## Not verified

- No organisation has run the rollout above end to end yet. It is the recommended path, drawn from the design and from use on this repo and a test product.
- The ruleset template is untested on GitHub Enterprise Server.
- Plugin behaviour under every org's managed Claude Code settings is untested; a managed setup that disables plugin hooks removes the local guards (the GitHub ruleset still holds).
