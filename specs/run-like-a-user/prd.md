# PRD: run-like-a-user

## Intent

- Change: "Add a run-it-like-a-user verify step. Goal: the agent stops depending on a human to run its code. After each change it runs the app like a user, reads console and network errors, fixes them and runs it again, with at most 5 tries before it reports what it tried." (Arun, 2026-12-31)
- Smallest: "one real Build in ai-sdlc runs this loop by itself end to end [...] with the run's output kept as proof."
- Drop if: not stated in the request

## Requirements

- R1. (must) One command starts the app, does what a user would do in it, and stops the app again. Needs: how the app starts, its address, the user's steps.
- R2. (must) A run is red when a step fails, the app stops or never answers, or the page shows an error: a console error, an uncaught error, a failed request or an error answer. An error the user's steps expect is named with its reason and still shown. Needs: nothing new.
- R3. (must) Every run is kept with the work: what was done, what went wrong, and what was changed since the last red run. Needs: nothing new.
- R4. (must) After 5 red runs in a row no more are made: the agent is given what it tried, to report. It goes on once a person has replied. Needs: when a person last wrote.
- R5. (must) A feature in a repo with an app that starts cannot leave Build or Verify until a run is green on the code as it is, or the reason it cannot be run is written down where the reviewer sees it. Needs: whether the repo has an app.
- R6. (must) Only an app on this machine is run, never a deployed one, and never one that was already running before. Needs: nothing new.

## Out of scope

- Command-line programs and phone apps: web pages and HTTP services only.
- Installing a browser: the product's or the machine's own Playwright is used, and the run says so when there is none.
- Replacing the product's end-to-end tests: those keep guarding after the merge.
