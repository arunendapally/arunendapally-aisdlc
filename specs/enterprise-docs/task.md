<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBCY6AaB1MT5mvKbfnR8MmeK)_

## Summary

Rewrite the README and docs so corporate teams can evaluate and adopt ai-sdlc.

## Change

README.md: what it is, who it is for, what you get, cost, quick start, links by role, status and support
images/ai-sdlc-flow.svg: new flow picture
docs/story.md: the original article, moved out of the README; only its date line and image path changed
docs/security-and-governance.md: new: trust boundaries, guards and permission rules, bypass mode, gates, data flow, feedback loop, audit trail, framework mapping
docs/enterprise-adoption.md: new: cost, prerequisites, security review, pilot, brownfield assessment, rollout, version control through a mirror
docs/README.md: new index by role
docs/org-ai-sdlc-process.md: retired agents removed, earned trust marked optional, guards rewritten to ADR-0011, test numbers refreshed
docs/getting-started.md, docs/coming-from-scrum.md, docs/other-agents.md: init-repo --ci for teams, permission rules, the intent line in a project thread, guards per ADR-0011
changelog.d/enterprise-docs.md: changelog fragment

## Why

Arun asked to promote the repo to corporate users for enterprise projects (project thread, 2026-12-20). The README opened with a personal article, the security controls were spread over several pages, and the cost model was a footnote.

## Behaviour change

None, because only Markdown, one SVG and the spec folder change; no script, hook or template is in the diff.

## Test results

Suite: 492 passed, 0 failed (npm test, after merging main with PRs 125 and 131)
Golden evals: 29 of 29 pass (npm run eval)
Links: 86 relative links and anchors in README.md and docs/*.md resolve (checked with a script)
Setup steps: sdlc init-repo, init-repo --ci and worktree run in throwaway Linux repos; the quick start matches what they do
Removed, skipped or quarantined: none

## Pre-review

Risk: medium, because the tier check counts images/ai-sdlc-flow.svg as code; everything else is Markdown
Open findings: 0
Look here first: docs/security-and-governance.md:20 (would you stand behind each guard claim in front of a security reviewer?); docs/enterprise-adoption.md:30 (is this the pilot you would recommend?); README.md:81 (are you happy with how support is described?)
Lenses run: self-review by the author session for accuracy against scripts/hooks/pre-tool.mjs, scripts/permissions.mjs, scripts/sdlc.mjs, scripts/assess.mjs, scripts/feedback.mjs and templates/repo/.github
Revert: git revert of the merge commit; no data to back out

## Not verified

The plugin install commands and the full quick start on a fresh Windows or macOS machine.
The guards and permission rules of ADR-0011 in a live session.
The Gitleaks action's organisation license and GitHub's paid dependency review: from general knowledge, not checked against their current terms.
The framework mapping (NIST SSDF, OWASP LLM Top 10, ISO/IEC 42001) is a reading, not an audit.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWpAVwaNNsHZBLsC7z7H
