# Tasks: run-like-a-user

## Approach

- `scripts/journey-runner.mjs` is a process of its own: it starts the app, drives it, writes what it saw as JSON and stops everything. `scripts/journey.mjs` judges, counts tries and keeps the log; `sdlc run` calls it, and `request` asks it whether a green run covers this code.
- The steps are a file the agent writes in `specs/<feature>/journey.mjs`: Playwright's `page` for a page, `api` for a service with none.
- Playwright comes from the product, else the machine. The plugin still has no dependency (docs/decisions/2026-12-31-run-like-a-user.md).
- The arguable choice: it refuses, not warns, for a feature in a repo with an app that starts. `--skip "<why>"` is the way out, and the reviewer sees it. Bugs are held to it only once they have a journey.
