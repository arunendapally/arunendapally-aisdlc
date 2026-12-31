# Tasks: app-runner

## Approach

- `scripts/journey-runner.mjs` is a process of its own. It imports the user's steps, starts the app, drives it, writes what it saw as JSON, and stops the app and the browser, also when the steps crash or end the process.
- The steps get Playwright's `page`, or `api` for a service with no page. Playwright comes from the product, else the machine: the plugin still has no dependency.
- Nothing calls it yet. It is split from run-like-a-user, which was over the 300-line limit.
- The arguable choice: a page may still read a font or a script from elsewhere, but opening a page on another machine or sending to one is refused.
