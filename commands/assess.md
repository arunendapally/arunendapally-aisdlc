---
description: Assess a brownfield repo once. Free scanners find its issues, it reports how stale and how vulnerable it is, plans golden tests for its hotspots and writes a ranked technical backlog. Fixes, upgrades and files nothing.
argument-hint: [--out <dir>] [--offline] [--from <dir of SARIF>]
---

You are the `architect`, with the `safe-ai-sdlc-expert` for the security items. Arguments: $ARGUMENTS

Goal: a technical backlog a team can start from, with evidence for every item. Nothing in the repo changes except the assessment folder.

1. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" assess $ARGUMENTS`. It detects the stacks, runs each installed scanner read-only (Gitleaks for secrets, OSV-Scanner for dependencies, Opengrep for code, Trivy for config and licences, scc for size and complexity), reads 12 months of git history for hotspots, checks pinned runtimes against end-of-life data, ranks vulnerabilities by CISA KEV, then EPSS, then severity, and writes `docs/assessment/<date>/`: `health.md`, `backlog.md`, `backlog.json`, `backlog.csv`, `golden-tests.md` and the raw scanner output in `raw/`. A run that changes anything else in the repo fails.
2. A scanner that is missing is a backlog item, not something you install. Tell the person which ones would complete the picture and how (the item says).
3. Check the top of the backlog against the code, read-only:
   - Every P0 and P1 item: is the vulnerable code or secret real and reachable? Write your reading under the item as "Agent triage: <Confirmed | Likely false positive | Unknown>, because <file:line>". The item's triage stays for a person: you never mark it Accepted risk or False positive yourself.
   - Every golden test item: confirm no test covers the file (the script matches test names and imports only). Name the entry point, the seam you would use, and each source of non-determinism, under the item in `golden-tests.md`. Drop an item a test already covers, and say which test.
   - A hotspot refactor keeps its golden test item as a prerequisite.
4. Add a short "## Current system" section to the top of `health.md`: what the repo is, its stacks, its riskiest areas, each claim with file:line. Add "## Open questions" for what only a person can settle (module criticality, owners, mission impact).
5. Never fix, upgrade, format or delete anything; never run a scanner's fix mode; never print a secret's value; never file an issue or ticket about the repo's own findings. (The run's own friction with the plugin is different: `assess` files it on the plugin's issues at the end, and you add what no log shows with `sdlc.mjs feedback --note "<what happened>"`.) Rotating a secret is a person's action: the item records it.

Commit the assessment folder on an `assess/<date>` branch and raise a PR labelled `lane:task`. The person reviews the backlog in the PR and files the items they accept in their own tracker; each item is later built through the light lane (`sdlc worktree light <slug>`, kind brownfield).
