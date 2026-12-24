# ADR-0012: A pipeline merges and publishes this repo

Status: proposed
Date: 2026-12-24
Decided by: Arun (plugin owner), 2026-12-24, in the project chat: "I want things automated. if you can imagine pipeline build > test > publish > next", "test is important. now in AI they are talking about evals", "we will not over engineer". It takes effect when Arun merges it.

## Context

Every PR here waited for Arun to paste a merge command, and every release for him to type one. Agents may not merge (ADR-0008), and the required check, tests-and-golden-evals, already decides whether a PR may reach main. This ADR covers this repo only: ADR-0010 stays the default for repos that adopt the plugin.

## Options

- **A GitHub Actions workflow merges a green PR and publishes a new version:** might win: GitHub's checks are the evidence and agents keep no right to merge. Might lose: nobody reads a PR before it lands.
- **Agents merge after a person taps a card:** might win: a person still sees each PR. Might lose: a tap per PR is still waiting on a person, and it needs new guard code.
- **GitHub's own auto-merge:** might win: no code. Might lose: someone must turn it on for every PR, and it publishes nothing.

## Decision

A GitHub Actions workflow merges a green PR and publishes a new version (.github/workflows/pipeline.yml).

- **Merge:** a PR from this repo, not a draft, up to date with main, with all checks green, oldest first. A red check stops it.
- **Stays with a person:** a PR that changes .github/, .ai-sdlc/, .claude/, package.json or a file directly in evals/ (the eval runners and baselines), because those decide how agents and the pipeline are checked.
- **Publish:** when the version in plugin.json has no release yet, with its notes from docs/releases/. The agent evals must have passed: a Claude Code session runs them on the subscription (no API key in CI) and commits evals/agent-runs/v<version>.json with the release PR.
- **Next:** the first green PR that main has moved past gets a comment asking its owner to merge main in. GitHub starts no checks for a push made with the workflow's own token, so the workflow cannot do that itself.

Confirmed by: tests/release-pipeline.test.mjs.

## Consequences

- Good: no command to paste for a merge or a release.
- Downside: on ordinary PRs the checks and the agent pre-review are the only review before main. A bad merge is undone with a revert PR.
- Downside: the agent eval file is written by the session that ran it; nothing in CI proves the run.
- Syncing the plugin in claude.ai stays a manual step.
