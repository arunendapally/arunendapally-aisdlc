# PRD: fewer-agents

## Intent

- Change: slim the plugin from 13 agents to about 4 (product-owner, architect, pre-reviewer, safe-ai-sdlc-expert)
- Smallest: the four agents keep every check the other nine carried that changes what the model looks for
- Drop if: the agent evals or the PR reviews show the pre-review missing findings the removed lenses used to catch (Arun chose to slim agents in 0.13.0, 2026-12-14)

## Problem

Thirteen role agents are mostly ceremony at one-person scale: one capable session per thread does the build, and a role prompt helps only when it changes what the model looks for (plugin review, https://claude.ai/artifact/PbmifQMAeRYVAPVCR3yjyk, "14 role agents" and recommendation "Agents"; docs/feedback.md question 8). Every agent is a prompt to maintain and, past the product owner and pre-reviewer, none has an eval.

## Users and jobs

- Developer: when I start work, I want to know which agents exist and why, so I am not routing between thirteen roles by hand.
- Plugin maintainer: when I change a prompt, I want few enough agents that each one has an eval.

## Questions asked

- Q1: Which agents stay? A: product-owner, architect, pre-reviewer and safe-ai-sdlc-expert as a lens (recommended in the plugin review, accepted when Arun chose to slim agents in 0.13.0). (recommended, accepted)

## Assumptions

- A1: The checks the removed agents carried fit in the architect, the pre-reviewer's lenses and the commands without loss. [unconfirmed]
- A2: No product repo pins a removed agent by name in its own prompts. [unconfirmed]

## Requirements

- R1. (must) The plugin ships exactly four agents: product-owner, architect, pre-reviewer and safe-ai-sdlc-expert. Needs: nothing new.
- R2. (must) No command, template or document tells the session to hand work to a removed agent. Needs: nothing new.
- R3. (must) The review packet names a lens for tests, data, performance and operability work without naming a removed agent. Needs: nothing new.
- R4. (should) The architect's instructions cover the data model and migration plan, screen placement and the cross-discipline review of each ADR. Needs: nothing new.

## Non-functional requirements

- Performance: None, because only prompts and docs change
- Security and privacy: None, because the security agent stays and no permission changes
- Accessibility: R4
- Limits and quotas: None, because fewer agents only lowers what a run spends

## Never

- Never drop a check a removed agent carried without moving it to one of the four agents or a command.

## Out of scope

- Rewriting the four agents beyond what the removed roles hand them.
- New agent evals for the architect and the security agent: a later item.

## Outcome metric

Metric: None, because the plugin has no usage telemetry; the agent evals (npm run eval:agents:check) are the signal Arun runs on demand.

## Open questions

- A1: who: Arun, at the PR review. Recommend: run npm run eval:agents:check once after merge.
- A2: who: Arun. Recommend: the release notes name the removed agents under Breaking.

## Definition of done

- [x] Open questions answered or owned
- [x] Every requirement has a scenario in acceptance.feature
- N/A: no screen in this change
- N/A: no API or data change
- [x] Assumptions confirmed or owned
