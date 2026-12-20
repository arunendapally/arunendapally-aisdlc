<!-- claude-projects-attribution: {"github_login":"arunendapally"} -->
_Requested by **Arun** · [project thread](https://claude.ai/code/project/chan_018U8BMGZVhUC3ZYj9nvZjyB?thread=cmsg_018U8BMGZVhUC3ZYj9nvZjyBCY6AaB1MT5mvKbfnR8MmeK)_

## Summary

Rewrite the README and docs so corporate teams can evaluate and adopt ai-sdlc for enterprise projects.

## Change

README.md: rewritten for adopters: what it is, who it is for, what you get, cost (Claude Code seats, no API key), quick start, links by role, status and support
images/ai-sdlc-flow.svg: new flow picture (intent, Define, Design in the full lane, Build, Verify, PR review, your org's merge and release)
docs/story.md: the original one-developer article, moved out of the README unchanged
docs/security-and-governance.md: new: trust boundaries, guards, where a person decides, evidence-based gates, data flow and network calls, feedback loop, audit trail, supply chain, framework mapping
docs/enterprise-adoption.md: new: cost, prerequisites, security review, pilot, brownfield assessment, rollout, version control through a mirrored marketplace
docs/README.md: new index by role
docs/org-ai-sdlc-process.md: retired agents removed from the stage table, earned trust marked optional, test numbers refreshed
docs/getting-started.md: prerequisites and links to the new pages
changelog.d/enterprise-docs.md: changelog fragment

## Why

Arun asked to promote the repo to corporate users for enterprise projects (project thread, 2026-12-20). The old README opened with a personal article, security controls were spread over several pages, and the no-API-key cost model was a footnote.

## Behaviour change

None, because only Markdown, an SVG image and a changelog fragment change; no script, hook or template is in the diff.

## Test results

Suite: 469 passed, 0 failed, 0 skipped (npm test, on the draft before merging main)
Golden evals: 29/29 pass (npm run eval)
Links: every relative link in the changed pages resolves (checked with a script)
Removed, skipped or quarantined: none

## Pre-review

Risk: low, because only *.md, docs/ and an image change
Open findings: 0
Look here first: docs/security-and-governance.md (are the guard and data-flow claims right for what you would tell a security reviewer?); README.md (does the first screen say what a corporate reader needs?)
Lenses run: accuracy against scripts/hooks/pre-tool.mjs, scripts/lib.mjs, scripts/assess.mjs, scripts/feedback.mjs and templates/repo/.github
Revert: git revert of the merge commit; no data to back out

## Not verified

The docs' steps were not run end to end in a fresh repo on Windows or Linux.
The framework mapping (NIST SSDF, OWASP LLM Top 10, ISO/IEC 42001) is the maintainer's reading, not an auditor's.
The getting-started intent step still describes the typed `sdlc intent` line; it is updated once PR 125 merges.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01D7nWpAVwaNNsHZBLsC7z7H
