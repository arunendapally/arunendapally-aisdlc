---
type: component
title: Gates and how a stage passes
description: How the CLI's request command decides whether a gate passes on its checks or waits for a person, and why an agent can never approve its own work.
sources:
  - resource: scripts/sdlc.mjs
  - resource: scripts/lib.mjs
  - resource: scripts/loop.mjs
  - resource: scripts/hooks/user-prompt.mjs
  - resource: scripts/hooks/answers.mjs
  - resource: docs/adr/0007-feature-branch-runs-on-checks-until-the-pr.md
  - resource: tests/branch-autonomy.test.mjs
  - resource: tests/autonomy.test.mjs
generated: { by: ai-sdlc/architect, at: 2026-12-13T10:40:00Z }
verified:
  - { by: ai-sdlc/architect, at: 2026-12-13T10:40:00Z }
verified_commit: 9f61e03
confidence: Established
---

## What it is

Every stage ends at a gate. An agent asks for it with the CLI's request command (scripts/sdlc.mjs:486); the script either passes it on its checks or records it as waiting on a person. Approvals are not in the CLI at all: they are recorded only by hooks that fire on what a person typed or clicked (scripts/sdlc.mjs:2-3, scripts/hooks/user-prompt.mjs:1-2).

## How it works

1. **Checks first.** The request refuses, with reasons, when the stage's document misses a heading (`missingHeadings`), its definition of done has open items, a revised spec lacks "## Changes since vN", a test-lock conflict is open, schema files change outside a data feature, the light lane holds risky work, or (at Verify) the review ledger, pre-review, risk tier or test proof fail (scripts/sdlc.mjs:524-705). A refusal is stored as `lastRefusal` so status can show it.
2. **Drift goes back.** If the spec or design changed since its gate passed, the feature goes back to that stage; after Build starts, a spec change asks the person for a change request or an amendment (scripts/sdlc.mjs:506-512).
3. **Who passes it.** In this order:
   - Autonomy: a person granted the repo autonomy (.ai-sdlc/AUTONOMY, scripts/lib.mjs:619), so every gate passes on checks, recorded as granted by them (scripts/sdlc.mjs:505,513).
   - Lane auto stages: Build and Verify pass on checks in every lane (`auto: [4, 5]`, scripts/lib.mjs:29-51), per ADR-0003 and ADR-0008.
   - Earned trust: with `trust: true`, a gate with `trustThreshold` clean human approvals in a row may be promoted by a person; `neverTrust` lists gates never promoted, and a frozen budget suspends all promotions (scripts/lib.mjs:667-680).
   - The feature branch rule (ADR-0007): Define and Design pass on checks when the work is on its own branch, no person is named in gateOwners, no person sent it back, the budget is not frozen, and Design is not data work or risky security work (`branchAutoBlock`, scripts/lib.mjs:630-647; called at scripts/sdlc.mjs:520).
4. **Pass on checks**: the gate is stored as approved by "checks: <reason>" with a fingerprint, audited, and the feature advances (scripts/sdlc.mjs:721-728).
5. **Wait for a person**: the gate is stored as waiting with a fingerprint and the review deadline from `reviewSlaHours` (scripts/sdlc.mjs:730-733). The agent then runs the ask command and puts its question with the question tool. The question carries a marker "[gate <feature> <stage> <fingerprint>]"; answers.mjs (PostToolUse) turns the click into the same record a typed approval makes, through user-prompt.mjs (scripts/hooks/answers.mjs:1-6).
6. **The fingerprint** (`gateFingerprint`, scripts/loop.mjs:312) means an approval covers what was checked: if the documents change before the person answers, the gate lapses.

## Rules that must hold

- An agent cannot approve, reject or settle; only what a person typed or clicked records it. Guarded by: evals/golden/01-agents-cannot-approve.json; tests/hooks.test.mjs "agents cannot record human decisions through a shell"; tests/human-verbs.test.mjs "a person can type a human verb in their own terminal; an agent cannot run it".
- Approving needs a request first, because the request runs the checks. Guarded by: tests/lanes.test.mjs "approving needs a request first, because the request runs the checks".
- An approval covers only what was checked. Guarded by: evals/golden/24-approval-covers-what-was-checked.json.
- The branch rule covers Define and Design only, and each condition keeps the person. Guarded by: tests/branch-autonomy.test.mjs "the branch rule covers Define and Design only" and "the rule itself: each condition keeps the person, and only the switch message names the switch".
- Only a person grants autonomy, with a reason; without it nothing changes. Guarded by: tests/autonomy.test.mjs "only a person grants autonomy, with a reason, and can take it back" and "without autonomy nothing changes: a person still approves".
- Review converges: after `reviewRoundCap` (3) refused Verify requests, step back. Guarded by: evals/golden/23-review-converges.json.

## Gotchas

- Symptom: Define waits for a person on a feature that should pass on its branch. Cause: the request ran while another branch (or main) was checked out; the message names the switch (scripts/lib.mjs:645). Do: switch to the feature's branch and request again.
- Symptom: a human command in the middle of a message did nothing. Cause: a human verb counts only at the start of a message; elsewhere the hook says nothing was recorded (tests/human-verbs.test.mjs "a command that does not start the message is never ignored silently"). Do: send it as its own message.
- Symptom: Build or Verify requests fail with "lives on <branch>". Cause: those stages judge the checked-out diff, so they run only on the feature's own branch (scripts/sdlc.mjs:42-46).

## Related

- [[lanes-and-kinds]]: which stages a lane has, and so which gates.
- [[guardrail-hooks]]: the hooks that record and protect approvals.
- docs/adr/0007-feature-branch-runs-on-checks-until-the-pr.md: the branch rule.
- docs/adr/0005-review-converges-and-risk-is-set-by-the-change.md: review rounds and risk tier.

## Open questions

- tests/helpers.mjs names "Test Human" as gate owner for Define and Design by default, so most tests exercise the person path. Is the branch rule covered beyond tests/branch-autonomy.test.mjs? Who might know: Arun.
