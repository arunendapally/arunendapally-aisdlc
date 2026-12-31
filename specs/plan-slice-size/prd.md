# PRD: plan-slice-size

Issue: #182

## Intent

- Change: "ship with confidence, without much human intervention. Work is broken down so no single task needs anything like 200k tokens, and each task can be done independently." (issue #182, relayed by the project's coordinator, 2026-12-31)
- Smallest: "Enforced by a check, not prose: a task with no done-check, or too large a scope, is bounced back automatically." (same)
- Drop if: "we will not over engineer and keep in mind about deminishing returns" (Arun, 2026-12-24)

## Requirements

A task here is one slice of a capability's roadmap: it has its own agent, its own branch and its own PR.

- R1. (must) A slice that does not say how to check it is done cannot be started, and the refusal says what to add. A check another slice also uses is not its own. Needs: the slice's done-check, a command an agent can run.
- R2. (must) A slice too large for about half of one agent's context cannot be started, and the refusal shows the estimate, the limit and the biggest files. Needs: the files the slice reads or changes.
- R3. (must) A slice that names no files, or does not say how it goes live on its own, cannot be started, because its size or its independence cannot be judged.
- R4. (must) Work cannot be started under a capability whose roadmap does not list it, or the check is passed by leaving the slice out.
- R5. (must) A well-cut slice starts as before, and work already started is never stopped by this.
- R6. (should) The roadmap's status shows the same problems for every slice placed now and not started, so a plan is corrected before any slice starts.

## Out of scope

- Work with no capability: a single feature, bug or task is still bounded by its PR line limit only.
- Tasks inside one feature's tasks.md: one session builds them in one PR.
- Refusing "Goes live: after <slug>, because <reason>": a sequence with its reason stays allowed (plan-roadmap R4).
- Measuring what a slice really used against its estimate.
- Files in another repo: they are counted as new files, since only this checkout can be read.
