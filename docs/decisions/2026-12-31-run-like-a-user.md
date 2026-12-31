# The agent runs the app like a user before Build passes

*2026-12-31. Arun asked for a step where the agent runs the app like a user, reads console and network errors, fixes them and runs it again, at most 5 times, instead of waiting for a person to run its code. It adds to `2026-11-04-browser-qa.md`, which left this to the product's own suite.*

## Decision

`sdlc run <feature>` starts the app, takes the steps in `specs/<feature>/journey.mjs`, and stops the app. A console error, an uncaught error, a failed request, an error answer or a failed step makes it red. Each run is kept in `run-log.md`, and Build and Verify want a green one on the code as it is, or a written reason.

- **The plugin still ships no browser.** It uses the product's Playwright, or the machine's.
- **The product's own end-to-end suite still guards after the merge.** The journey is this change's check, and history once merged, like the rest of its spec.
- **An app someone left running is refused**, because it holds older code. So is any address off this machine.

Weighed: only telling the agent to run the app (nothing would show that it did), and asking every product for an end-to-end suite first (most have none, so nothing would run).

## Consequences

- Good: errors that unit tests cannot see are found and fixed before a person looks.
- Downside: a feature in an app takes one more file and a few seconds per run.
- Downside: the agent writes the steps, so weak steps give a weak check. The review packet points the reviewer at them, and at every error they allow.

Confirmed by: `tests/run-like-a-user.test.mjs`.
