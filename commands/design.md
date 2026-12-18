---
description: Design, full lane only. The design, contracts and an ADR per significant decision, each cross-questioned by another discipline; ends at the architect and product lead's gate.
argument-hint: <feature-slug>
---

Design for `$ARGUMENTS` (the light lane skips it; its design is `## Approach` in `tasks.md`).

**Input:** the approved `prd.md`, `acceptance.feature` and `facts.md`.
**Ready when:** the Define definition of done in `prd.md` is complete.
**Processing:** decide how it is built, each significant decision an ADR with two options, cross-questioned by another discipline.
**Output:** `design.md`, ADRs in `docs/adr/` and, for api work, `openapi.yaml`, approved at the Design gate.

1. `architect`: `specs/$ARGUMENTS/design.md` from the template, and an ADR in `docs/adr/` for each new datastore, dependency, service or breaking contract. Each ADR weighs at least two options.
2. Only what the change needs:
   - data work: the `architect` draws the ER diagram of the change in `specs/$ARGUMENTS/db-design.md` `## Data model` and writes its migration plan (expand-contract); `design.md` `## Data model` says "See db-design.md.";
   - API work: `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" api $ARGUMENTS` starts `openapi.yaml`; declare any breaking change in `## Contracts`;
   - a feature in a capability: its systems under change are the rows of `specs/<capability>/architecture-overview.md`, shared with the capability's other features; add a row for a repo this feature changes, and record a decision agreed after the PRD in its `## Decision log`;
   - a new or changed container: update the C4 model in `docs/architecture/workspace.dsl`;
   - a screen: the `architect` places it in the product's journeys and real components, with its accessibility checks;
   - a high-risk path: the `safe-ai-sdlc-expert` writes the threat model.
3. **Review.** Question each ADR from at least one other discipline (the `safe-ai-sdlc-expert` for anything touching security; otherwise data, operations or the user); the architect answers in the ADR's `## Review`, revising it where a question lands. At most three rounds, then escalate.
4. **C4 page.** Once the review is done, hand off to the `c4-model-page` skill: it builds `specs/$ARGUMENTS/architecture/c4/$ARGUMENTS-c4.html` from these documents, so the person at the gate reads one page. It is optional output and never a gate check.

**Goal:** every requirement maps to a plan element, every ADR it names exists with its review, every breaking contract is declared.

**Gate:** `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" request $ARGUMENTS`, then run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdlc.mjs" ask $ARGUMENTS` and put its question to the architect or product lead with the question tool: Approve, or Send back with a reason. On the feature's own branch the request usually passes on its checks instead (ADR-0007); then there is no question to ask.
