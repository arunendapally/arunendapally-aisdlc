# Tasks: short-light-path

## Approach

- `templates/light/` holds a short version of the PRD, criteria, tasks, PR and ledger templates; `templateFor` (scripts/lib.mjs) picks it for light-lane work. Agents fill whatever a template shows, so the way to less writing is less template.
- `init` prints the whole path, so an agent stops reading command files, templates and standards to find the next step.
- Light Build requires `## Approach` only; a task list that is there is still checked.
- The arguable choice: the separate reviewer still runs from 30 code lines. It is about half the cost of a run, and in the measured runs it found a real test gap, so it stays.
