# PRD: short-bug-task-path

## Intent

- Change: productivity: keep improving the product (Arun, 2026-12-25). The work picked under that ask: give bugs and tasks the trim that small features got in short-light-path.
- Smallest: bugs and tasks write only what their gate reads
- Drop if: the measured gain is minor

## Requirements

- R1. (must) A bug and a task start with a short document that has every section their checks read. A hotfix keeps its own. Needs: what kind of work it is.
- R2. (must) Whoever starts a bug or a task is told every step to the raised PR at once. Needs: what kind of work it is.
- R3. (must) A bug's path has the test fail before the fix and proved on the old code after it; a task's path has any new test seen failing without the change. Needs: nothing new.

## Out of scope

- Making the bug proof a refusal, or adding one for tasks: today it warns for a bug (ADR-0009), and that stays.
- Dropping sections from the bug or task document.
