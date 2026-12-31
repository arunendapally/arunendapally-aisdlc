# PRD: app-runner

## Intent

- Change: "Add a run-it-like-a-user verify step. Goal: the agent stops depending on a human to run its code. After each change it runs the app like a user, reads console and network errors, fixes them and runs it again, with at most 5 tries before it reports what it tried." (Arun, 2026-12-31)
- Smallest: this slice makes one run and says what it saw. The next one, run-like-a-user, adds the command, the 5 tries and the Build check.
- Drop if: not stated in the request

## Requirements

- R1. (must) An app is started, the steps a user takes in it are taken, and the app is stopped again, whatever the steps do. Needs: how the app starts, its address, the steps.
- R2. (must) What a person would see go wrong is reported: a failed step, an app that stops or never answers, a console error, an uncaught error, a failed request or an error answer. One the steps expect is kept apart with its reason. Needs: nothing new.
- R3. (must) Only an app started here is used: never a deployed one, never one left running from before, and the steps send nothing to another machine. Needs: nothing new.

## Out of scope

- The command agents use, the count of tries and the Build check: the next slice.
- Command-line programs and phone apps.
- Installing a browser: the product's or the machine's own Playwright is used.
