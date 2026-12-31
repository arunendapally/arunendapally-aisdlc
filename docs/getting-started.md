# Getting started with the AI SDLC plugin

From install to your first feature. You need Claude Code, Node 22 or later, git and the GitHub CLI (`gh`) signed in, in the product repo you want to run it in; it is used on Windows (PowerShell) and Linux, and untested on macOS. It runs on your Claude Code subscription: no API key. Sections 1 to 3 are all you need to start; section 6 sets it up for a team. Rolling it out across teams? Read the [enterprise adoption guide](enterprise-adoption.md) and [security and governance](security-and-governance.md). Used to Scrum or SAFe? Read [coming-from-scrum.md](coming-from-scrum.md) first: it maps stories, acceptance criteria and the Definition of Done onto the plugin. The full process, and why it works the way it does, is in [org-ai-sdlc-process.md](org-ai-sdlc-process.md).

## 1. Install

```bash
claude plugin marketplace add arunendapally/arunendapally-aisdlc
```

```bash
claude plugin install ai-sdlc@arunendapally-aisdlc
```

Then start a new Claude Code session in your product repo, so the hooks load.

Optionally add the autopilot mod for the gate board above the prompt and the test-and-fix loop:

```bash
claude plugin install ai-sdlc-autopilot@arunendapally-aisdlc
```

**To update** to a new release, refresh the marketplace, update the plugin, and start a new session:

```bash
claude plugin marketplace update arunendapally-aisdlc
```

```bash
claude plugin update ai-sdlc@arunendapally-aisdlc
```

## 2. Four steps to your first feature

Wherever these docs say `sdlc ...`, send it as a message in your Claude Code session. It is not a program on your terminal's PATH.

1. **Start the work.** The first time, in your product repo, run `sdlc init-repo`: it copies the repo kit in (section 6 lists it) and never overwrites a file that already exists. Then open the work in the lane that fits. On a plain git branch:

   ```
   sdlc init saved-items --ticket ABC-123
   ```

   On main, that creates `feature/ABC-123-saved-items` and switches to it; on a branch you already made, the work lives on that branch. `sdlc bug <slug>` and `sdlc task <slug>` do the same with `bugfix/` and `chore/` (a hotfix gets `hotfix/`). To run several pieces of work side by side, use `sdlc worktree light saved-items` instead: the same branch, in its own worktree under `.claude/worktrees/`. Your team's naming goes in `"branchNames"` in `.ai-sdlc/config.json`, for example `{ "bug": "fix/{ticket}-{slug}" }`; `{ticket}` comes from `--ticket` or `--issue` and is left out when there is none.

   In a Claude project, just ask the thread for the work; it opens the branch for you.

2. **Check your gate command** in `.ai-sdlc/config.json`. In a new repo `sdlc init-repo` sets `gateCommand` and `proofCommand` from what the repo holds (a `package.json` test script, `pyproject.toml`, `go.mod`, `Cargo.toml`, a .NET project); in a repo that already has a config it proposes them, and you set them by sending `sdlc gate-command <command>` and `sdlc proof-command <command>`, each as a message of its own. For a stack it does not know (Java, Ruby and others), you send both the same way. A Python project's own `.venv` is used even when it is not active. In a new repo it also tries the checks that find problems before a test runs (your `lint` and `typecheck` scripts, Ruff if you use it, `go vet`, Clippy, the .NET analyzers) and puts the ones that pass in the gate; for one that fails it shows why. A .NET repo gets `.globalconfig`, a short list of analyzer rules with a reason for each. The gate is the one command that runs your types, lint and tests, for example `"gateCommand": "npm run gate"`, or for Node's built-in runner `"node --test \"test/**/*.test.mjs\""` (quoted, so node expands it on every shell; on Node 22, `node --test test/` fails: a folder is read as a module). If your tests do not run on Node, set `runtimeCommand` too (for example `"python --version"`). Run it once by hand before the first feature. Agents cannot edit this file, so you do it. Build refuses to pass without it.

3. **Say what it is for.** Before any spec is written, the agent asks you three questions (what changes, the smallest version, what would make you drop it) and you pick or write each answer. You can also send it yourself, as a message of its own in the Claude Code prompt or in a Claude project thread (not a terminal):

   ```
   sdlc intent saved-items change: shoppers can come back to items they liked; smallest: a save button and a saved list; drop if: under 5% of shoppers save anything in two weeks
   ```

   Only you can give it; agents build to it and show it back to you at every approval. A slice of a capability starts with the intent you gave the capability.

4. **Review the PR.** The agents ask their questions, write the spec, then build, test and raise the PR. Every gate passes on its checks, and the PR review is where you decide (ADR-0010). Only when the repo sets `"personGates": true` or names you in `gateOwners` do you approve a gate, by typing in the prompt:

   ```
   sdlc approve saved-items 1
   ```

   To send it back: `sdlc reject saved-items 1 the outcome metric has no baseline`.

That is all you need. The rest of this guide is reference.

## 3. What happens, stage by stage

You answer the intent, then review the PR: Define and Design pass on their checks on the feature's own branch unless the repo names a person for them (ADR-0007), and merge, deploy and release are your org's own process (ADR-0008). Agents cannot type the approvals for you; the hooks refuse it.

| Stage | You run | The agents produce | You decide |
|---|---|---|---|
| Start | `sdlc worktree light saved-items` | The route and lane, a feature branch and `specs/saved-items/` | Your intent: `sdlc intent saved-items change: ...; smallest: ...; drop if: ...` |
| 1 Define | `/ai-sdlc:define saved-items` | Their questions first (you answer them), then a short `prd.md` and `acceptance.feature`: a Gherkin scenario per requirement | Nothing on its own branch; `sdlc approve saved-items 1` when `gateOwners` names you |
| 4 Build | `/ai-sdlc:build saved-items` | Tests first, then the code in small batches, each reviewed against the checklist. Passes on checks | Nothing: no wait |
| 5 Verify | `/ai-sdlc:verify saved-items` | The test proof, the review packet, the findings ledger `review.md`, and a PR whose body says what was not verified | Review the PR from "Look here first", add what you find to `review.md` as H rows; merging is your org's process |

**The full lane** adds stage 3 Design (`/ai-sdlc:design`: the plan, and an ADR with its review for each new datastore, dependency or service), which waits for a person on data work or a risky Security and privacy section. Triage picks it for a migration that alters or drops data, a high-risk path, or a new component; you can also type `sdlc lane saved-items full` at any point before Verify.

When a gate refuses, `sdlc request` lists every reason, for example "R2 has no scenario". Ask the agent to fix them and request again. Warnings, such as a knowledge page the change made stale, do not block.

### Starting from a Spec Kit spec

If the feature already has a GitHub Spec Kit `spec.md`, start the Define gate from it instead of rewriting it: `sdlc init <slug>`, then `node <plugin>/scripts/sdlc.mjs import-speckit <slug> path/to/spec.md`. It fills the PRD's requirements (FR-001 becomes R1, keeping the Spec Kit id beside it), assumptions and open questions (including every `[NEEDS CLARIFICATION]`), the outcome metric from SC-001, and one scenario per acceptance scenario. It never overwrites a PRD someone has written. What Spec Kit does not say is left to you, and the Define gate names each gap: which requirement each scenario proves, the non-functional requirements, the problem and users, the outcome's owner, and the person's intent.

## 4. Smaller work

- **A bug:** `/ai-sdlc:bug fix-total-rounding`. One document. A failing test must reproduce it before the fix. The PR review is your only gate. If it came from earlier work, the agent adds `--caused-by <feature>`.
- **A chore** (dependency bump, refactor, docs): `/ai-sdlc:task bump-express`. Your only gate is the PR review.
- **Production is down:** you type `sdlc hotfix checkout-500 checkout returns 500 since 10:40`, then `/ai-sdlc:hotfix checkout-500`. It has a one-hour review deadline. A postmortem is due within two days (`/ai-sdlc:incident checkout-500`).
- **Take over an existing repo:** `/ai-sdlc:assess` runs the free scanners you have installed (Gitleaks, OSV-Scanner, Opengrep, Trivy, scc), reads the git history for hotspots and writes `docs/assessment/<date>/`: a health card, a golden test plan and a ranked technical backlog. It changes and files nothing; the scanners you lack are items in the backlog.
- **Learn an area:** `/ai-sdlc:learn the payments retry logic` writes source-backed pages in `knowledge/` and a self-check for a person becoming the expert.
- **Not sure:** describe it to Claude; it picks the lane from the table in the `org-ai-sdlc` skill.

## 5. Day to day

- **Where things stand:** `sdlc status` lists each feature in this checkout and in the repo's other worktrees, its gate, who it waits on and for how long. With the mod, the band above the prompt shows the same. `/sdlc-board` opens the board, whose Approve button fills the prompt for you to send.
- **What a piece of work used:** `sdlc ship` ends with its tokens, and `sdlc metrics <feature>` shows them again: new input, cache reads and output, helper agents included. They are read from the Claude Code sessions on this machine, from the message that opened the work to the end of the turn that completed Verify; only the counts are read, and nothing is sent. Other things you asked for in the same session in between are counted too, and two pieces of work done in one turn each show the whole turn.
- **Let agents fix their own test failures:** `/sdlc-autopilot`. After each turn that edits files, the gate runs and the next fix starts automatically, up to the retry cap. Then it stops and notifies you.
- **Stop everything:** type `sdlc pause`; `sdlc resume` to continue.
- **Finished work closes itself:** once its PR merges with its checks green, `sdlc merged` closes it and records the PR, who merged it and the checks. Starting new work runs it too, so nobody types a close for finished work.
- **Every run feeds the plugin back:** `sdlc ship`, `sdlc merged` and `sdlc assess` end with the feedback loop. It collects the run's friction from the audit log and the work's state (guard refusals, rejections, escalations, gate waits, lines a person had to type, lint rules that stopped two gate runs or more) and files it as issues on the repo named by `"feedbackRepo": "<owner>/<repo>"`: a finding already open gets a comment, never a second issue. Agents add what no log shows with `sdlc feedback <slug> --note "<what happened>"`. **It is off until a person sets `feedbackRepo`**, because sending a repo's friction anywhere is that person's choice; only the plugin's own repo files to itself by default. Point it at your own tracker, or at the plugin's repo to help improve it. Filing to a repo other than the one the run is in sends only guard names, public lint rule names (.NET and typescript-eslint), stages, verbs and counts: never command text, goals, rejection words, paths, MCP server names, the repo or the feature. Notes go as the agent wrote them.
- **Retire work that will not ship:** type `sdlc close <feature> <reason>`. It keeps its history and leaves the board. It is refused while a lesson is owed or a postmortem is open.
- **When review keeps going round:** after three refused Verify rounds the gate stops. Read what is going wrong, then type `sdlc reject <feature> 5 rethink: <the new approach>`.
- **Error budget spent:** type `sdlc freeze`. No new feature starts (`sdlc init` and `sdlc worktree` refuse it); bug fixes, hotfixes and tasks carry on until `sdlc unfreeze`.
- **When Verify completes a full or light feature:** its outcome follow-up opens with the owner and read date from the PRD's `## Outcome metric` (or none, for `Metric: None, because ...`). Status shows OUTCOME DUE, then OVERDUE. An agent records `sdlc outcome <feature> met|missed|breach`, or `extend <YYYY-MM-DD> <why>` when there is nothing to read yet; a breach alerts the incident commander, who decides whether to declare a hotfix. Set a lane to 0 in `"outcomeWindowDays"` to turn it off.
- **When the retro is due early:** an escalation past the retry cap, or the same serious review finding in two features, shows RETRO DUE in `status`. Running the retro clears it.

## 6. Set it up for a team

`sdlc init-repo --ci` copies this kit into your repo. Without `--ci` it leaves out `.github/`, which suits a one-person repo; a team needs it, because CI and the ruleset are what enforce the process:

| Path | What it is |
|---|---|
| `CONSTITUTION.md` | The principles every stage checks against. Edit it to fit your product. |
| `.claude/rules/ai-sdlc.md` | The rules every agent follows in this repo |
| `.ai-sdlc/config.json` | Your settings. Agents cannot edit this folder. To ban words or characters from the Markdown agents write, list them in `"bannedText"`; `"bannedTextPaths"` adds other files |
| `knowledge/` | The agents' memory, one Markdown page per subject |
| `standards/` | Engineering and testing standards, the review checklist, the traps log |
| `.claude/settings.json` | Claude Code permission rules, added to what the file holds: deny secrets files, force pushes, pushes to protected branches, deploys, publishes and merges; ask before CI, ownership and high-risk edits. Run `sdlc init-repo` again in an older repo to get them |
| `.github/` (with `--ci`) | Workflows, PR template, CODEOWNERS, the ruleset |
| `docs/architecture/workspace.dsl` | The C4 model as code |

When more than one person uses it, or before the first release, a human does these once:

1. **Name who approves what**, by git user name. Leave a list empty to let anyone at the keyboard approve.
   - `"gateOwners": { "1": ["Product Lead"], "3": ["Architect"], "5": ["Tech Lead"] }`
   - `"trustOwners": ["Head of Engineering"]` for who may promote gates, if you turn earned trust on.
   - `"wipLimit": 3`, optional: while that many gates wait on a person, `sdlc init` and `sdlc worktree` refuse a new feature, so the queue clears before more work starts. Bugs and tasks stay open. `sdlc status` always shows the queue.
2. **Set your proof command**, so a feature's tests prove they depend on the change (ADR-0002). `sdlc proof` runs it twice on the test files that name the feature's criteria: on your branch, where they must pass, and on the base commit's code, where they must fail. `{files}` becomes the quoted test files. Examples: `"proofCommand": "npx jest {files}"`, `"pytest {files}"`, `"node --test {files}"`. A Go repo gets `go test {packages} -run {tests}`: the folders of those test files, and the names of the tests in them. A Rust repo gets `cargo test {targets}`: the test files in `tests/`, each in its own crate. Keep the files such a test reads under `tests/` too: the base run gets that folder. A test inside the code it tests runs in the gate but cannot be proved, because the base run would need the code with it. A .NET repo needs nothing set: `sdlc init-repo` writes `dotnet test {project} --filter {classes} --logger trx --results-directory {report}`, which runs each test file on its own, by its class names, with and without the change; a test names its criterion in its `DisplayName` or method name (`AC_1_...`) (it needs the default test runner, not Microsoft.Testing.Platform); a .NET repo set up before that gets it from `sdlc ask` with one click. To judge each criterion on its own, also write a JUnit report to `{report}`, for example `"npx jest {files} --reporters=jest-junit"` with `JEST_JUNIT_OUTPUT_FILE={report}`. Without it, Verify is refused for a full or light feature, unless you waive the proof for the repo with a reason (`"proofWaived": "<why>"`); then the PR must say under `## Not verified` that the proof did not run. If one level needs tools the proof command lacks (a browser suite), list it in `"proofSkipLevels": ["e2e"]`: the proof leaves those tests to their own run and says which criteria it did not prove.
3. **Replace the teams** in `.github/CODEOWNERS` with your own.
4. **Turn on the GitHub ruleset.** This is the real enforcement; the hooks only fail sooner.

   ```bash
   gh api repos/OWNER/REPO/rulesets --method POST --input .github/rulesets/main.json
   ```

   For a one-person repo, first set `required_approving_review_count` to 0 and `require_code_owner_review` to false. GitHub does not let you approve your own pull request, so you would lock yourself out.
5. **Give agents a GitHub App or fine-grained token** with no admin or bypass rights.
6. **Expose your build id** so your release can check what is live: a version endpoint, a meta tag, or your platform's read-only inspect command. The plugin does not check it; release is your org's process (ADR-0008).

## 7. Optional steps

Off by default, so the default path stays short. Turn them on when the risk calls for them:

| Step | Turn it on with |
|---|---|
| Earned trust: bug and task merges that pass on checks after enough clean approvals | `"trust": true` in `.ai-sdlc/config.json`, then a trust owner types `sdlc trust bug 5` when it is READY |
| Flaky-test and leaked-data checks on every gate run | `"gateRepeats": 3` and `"dataCheckCommand"` (a script that fails when tests leave data behind) |
| The QA verdict, security results and extra review lenses | Automatic when the pre-review says `Risk: high` |
| The Design stage | `init <slug> --full`, or `sdlc lane <slug> full` |
| Facts pinned to the code | Automatic for `--kind brownfield` and `--kind data` |
| C4 changes, screens and accessibility checks | When the change adds a container or changes a screen |

## 8. Improve the process

- **Monthly**, run `/ai-sdlc:retro --since 30` (add `--repos` for your other repos). It turns what was recorded into at most three proposed plugin changes, each proven by an eval, as a PR for the platform owner to merge.
- **Before changing an agent or command**, run `npm run eval` and `npm run eval:agents:check` in the plugin repo; neither the golden tasks nor the agent evals may regress. The agent evals run on your Claude Code quota, with no API key.

## 9. Troubleshooting

| Symptom | Why | What to do |
|---|---|---|
| `sdlc approve` records nothing | The `ai-sdlc` plugin is not installed in this session, the gate was never requested, or the command was not at the start of your message | Send it as a message of its own; install the plugin and start a new session; ask the agent to run `sdlc request <feature>` first |
| The chat does not record your command at all | The session has no plugin hooks, for example one started from another session | In your own terminal, run the same command through the CLI: `node <plugin>/scripts/sdlc.mjs approve <feature> <stage>` (also `intent`, `reject`, `close`, `lane`). Agents are refused this path |
| An `sdlc` command or a slash command is not recognised | The installed plugin is older than these docs | Update it (section 1) and start a new session |
| "No gateCommand" at Build | The gate command is not set | Set `gateCommand` in `.ai-sdlc/config.json` (section 2) |
| "The gate command failed before any test ran" | The command cannot start (a wrong path, a missing tool) | Run it by hand and fix `gateCommand` (section 2) |
| "RUNTIME CHANGED" after `sdlc gate` | The tests ran on a different runtime (`runtimeCommand`) than the baseline | Compare the counts; look for cancelled or skipped tests |
| "is not an owner of gate N" | `gateOwners` lists other names | Approve as a listed owner, or change the config |
| An edit or command is refused with "[ai-sdlc]" | A guard on something a PR cannot undo: a push to a protected branch, a force push, secrets, a deploy, a delete outside the repo, or a guardrail file | Read the reason; humans run deploys and merges |
| "has lapsed" when you approve | The change moved after the agent requested the gate | Ask the agent to request it again, and look at what changed |
| "Refused 2 times this session: hand back" | A guard refused the same step twice | Read the reason; run the step yourself if it is right, then reply so the session can act again |
| "in slices" when reading a file | The file is large | Read the code that governs it first, then the file with an offset and limit |
| "has changed since Define (or Design) was approved" | The spec (`prd.md`, `acceptance.feature`) or the design (`design.md`) changed after you approved it | Read what changed, then approve that gate again; the feature carries on from there |
| "lives on feature/x, but ... is checked out" | The command was run for one feature on another feature's branch | `git switch` to the branch it names, then run it again |
| "needs the full lane" at Build | The light lane is for additive, low-risk work, and this change alters or drops data or touches a high-risk path | Type `sdlc lane <feature> full`; it goes back to Design |
| The Swagger page is blank | The contract changed since the viewer was written, or you are offline | Run `sdlc api <feature>` again; the page loads Swagger UI from the internet |
| The band shows a feature you do not recognise | A feature folder under `specs/` from earlier work | Press Hide, or finish or close that feature |
