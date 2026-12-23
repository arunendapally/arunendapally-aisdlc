# Coming from Scrum or SAFe

You already have a backlog, stories with acceptance criteria, a Definition of Done and a sprint review. This plugin does not replace any of that. It runs inside one backlog item: from "I picked up this story" to "the PR is raised". Your board, your sprint and your release train stay as they are.

## What maps to what

| You know it as | Here it is | What to do |
|---|---|---|
| A user story | A **light** feature | `sdlc worktree light <slug>`. Paste the story (title, description, acceptance criteria, ticket link) into the chat: the product-owner agent turns it into `prd.md` and asks only what the story leaves open. |
| Acceptance criteria | `R1`, `R2`... in `prd.md`, one Gherkin scenario each in `acceptance.feature` | Your criteria become the requirements. The agent writes the scenarios; tests are written from them first. |
| Definition of Done | `## Definition of done` in each document | The checklist the gate reads. Tick an item, or write `- N/A: <reason>`. Add your team's own DoD items to the list: the gate checks every item in it. |
| A bug ticket | The **bug** lane | `sdlc worktree bug <slug>`. A failing test must reproduce it before the fix. GitHub issues: add `--issue <n>`. Jira or Azure Boards: paste the link into the `Report:` line of `## Repro`. |
| Tech debt, a chore, a dependency bump | The **task** lane | `sdlc worktree task <slug>`. Nothing a user would notice. |
| An epic or a feature in PI planning | A capability, cut into slices | `/ai-sdlc:plan` writes `slices.md`: now, next, later. Each slice is one story you can ship alone. `sdlc next <capability>` starts the next one. |
| A spike | A slice marked as a spike | `sdlc spike <slug>`: it can never pass Verify, so throwaway code never ships. |
| Product Owner | You, plus the product-owner agent | The agent drafts. You give the intent (what changes, the smallest version, what would make you drop it) and you review the PR. |
| Sprint review, demo, code review | The PR review | The one place a person decides. Start from `## Pre-review` and its "Look here first" lines in the PR body. |
| Daily stand-up | `sdlc status` | Each item, where it is and how long it has waited. |
| Cycle time, flow metrics | `sdlc metrics` | Hours per stage and per wait, and rework. There are no story points. |
| WIP limit | `"wipLimit"` in `.ai-sdlc/config.json` | Stops new features starting while that many wait on a person. |
| Sprint retrospective | Still yours | `/ai-sdlc:retro` improves the plugin from what it recorded; it is not a team ceremony. |
| Release train, release | Still yours | The plugin stops at a raised PR. Merging, deploying and releasing are your org's process. |

## Branches

Work lives on an ordinary git branch named by convention: `feature/`, `bugfix/`, `chore/` and `hotfix/`, with your ticket id when you pass `--ticket ABC-123` (for example `bugfix/ABC-123-fix-total`). Already on your own branch? Start the work there and it stays there. Set your team's own pattern in `"branchNames"` in `.ai-sdlc/config.json`. Worktrees are optional: `sdlc worktree` puts the same branch in its own folder when you want several agents working side by side.

## What will feel heavy, and what to do about it

- **A light feature asks for a PRD.** In the light lane only three sections are required: Intent, Requirements (your story's acceptance criteria) and Out of scope. The other sections, the Definition of done and the non-functional lines are named as warnings, not refusals, so fill them when they help the reviewer. The full lane still requires them all. For a one-line change that users would not notice, start it as a task (light lane, task kind) instead.
- **Every item leaves a folder in `specs/`.** That folder is the item's record and its PR body. It is small, and it is what the next agent reads when the area changes again.
- **Some steps are yours to type.** The guards refuse agents a few commands on purpose (the intent, a hotfix, pause). Type them in the Claude Code prompt as a message of their own.
- **A guard refuses something normal.** Read the reason it gives. If it is wrong, it is a plugin bug: tell the plugin owner, so the retro can fix it.

## A first week

1. Day 1: `sdlc init-repo --ci`, commit what it adds on a branch, and merge it. Check `gateCommand` in `.ai-sdlc/config.json` runs your tests.
2. Take a small bug from your sprint as a bug (light lane, bug kind). It is the shortest path and shows the whole loop.
3. Then a small story into the light lane, pasting the story as it is in your tracker.
4. Leave the full lane for work that changes data or needs a design review.
