# Tasks: short-bug-task-path

## Approach

- `templates/light/bug.md` and `task.md` hold every section the gate and the PR check read, with one short example each. `templateFor` picks them, and the short ledger, for bugs and tasks. A hotfix keeps the full ones.
- `shortPath` prints the steps of the shape it is given, so bugs and tasks have the same start as a small feature.
- The arguable choice: a task keeps `## Summary` beside `## Change`, because the PR check already copied into repos asks for it.
