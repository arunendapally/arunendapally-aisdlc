# Knowledge log

## 2026-12-13
* **Creation**: [The ai-sdlc plugin's structure](plugin-structure.md) - Where each part of the ai-sdlc Claude Code plugin lives, and the one rule that ties them together; scripts hold the policy, prompts only call them.
* **Creation**: [Eval suites and tests](eval-suites.md) - The plugin's three proof layers (unit tests, golden evals, agent evals), what each runs, which run in CI, and how the F1 to F5 failure coverage is checked.
* **Creation**: [Gates and how a stage passes](gates.md) - How the CLI's request command decides whether a gate passes on its checks or waits for a person, and why an agent can never approve its own work.
* **Creation**: [Guardrail hooks](guardrail-hooks.md) - The six Claude Code hooks the plugin registers, what each one refuses or records, and why a refusal is an answer rather than an error to retry.
* **Creation**: [Lanes, stages and kinds](lanes-and-kinds.md) - Which stages each lane runs (full, light, bug, task, hotfix), what each kind adds, and why every lane now ends at Verify with a raised PR.

## 2026-12-14
* **Update**: all five pages re-verified at d5ce467 after the 0.11.0 checks kit: the PR review is the gate by default (ADR-0010), routing, the CTO and the council are retired, file:line pins moved to where the code is now.
