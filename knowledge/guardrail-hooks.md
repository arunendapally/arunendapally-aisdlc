---
type: component
title: Guardrail hooks
description: The six Claude Code hooks the plugin registers, what each one refuses or records, and why a refusal is an answer rather than an error to retry.
sources:
  - resource: hooks/hooks.json
  - resource: scripts/hooks
  - resource: scripts/segments.mjs
  - resource: scripts/lib.mjs
  - resource: docs/adr/0004-gates-that-catch-real-failures.md
  - resource: docs/adr/0006-bypass-mode-means-no-guard-stops-the-session.md
  - resource: docs/adr/0009-light-feature-branches.md
  - resource: tests/hooks.test.mjs
  - resource: tests/failures.test.mjs
  - resource: tests/bypass.test.mjs
generated: { by: ai-sdlc/architect, at: 2026-12-13T10:40:00Z }
verified:
  - { by: ai-sdlc/architect, at: 2026-12-13T10:40:00Z }
  - { by: ai-sdlc/tech-lead, at: 2026-12-14T17:30:00Z }
verified_commit: d5ce467
confidence: Established
---

## What it is

hooks/hooks.json wires six Claude Code events to scripts in scripts/hooks/. They make a breach fail inside the session; GitHub rulesets and required checks stay the real enforcement (scripts/hooks/pre-tool.mjs:1-2, .github/workflows/ai-sdlc-gate.yml).

| Event | Script | Job |
|---|---|---|
| SessionStart | session-start.mjs | A short banner (trimmed in 0.11.0): the checks-kit line, a pause or freeze, the features in flight and knowledge status. Reminders moved to `sdlc status`. |
| UserPromptSubmit | user-prompt.mjs | The only place a person's decision is recorded: approve, reject, settle, lane, hotfix, intent, autonomy, trust, distrust, pause, resume, freeze, unfreeze, close, and the gate and proof commands. Also clears the session's denial count, but only for a person's words: a coordinator relay, a system wake, a GitHub event or another agent's message clears nothing (`fromPerson`, scripts/lib.mjs; relay-hold). |
| PreToolUse | pre-tool.mjs | The guard on Bash, PowerShell, Read, Write, Edit, NotebookEdit, AskUserQuestion, web tools, Agent, Task, Skill and every MCP tool. |
| PostToolUse (AskUserQuestion) | answers.mjs | Turns a person's click on a marked gate or intent question into the same record a typed command makes. |
| Stop, SubagentStop | stop.mjs | Refuses to finish while added lines (diff against HEAD plus untracked files) hold something shaped like a secret. |

## How it works

1. pre-tool.mjs reads the tool call, loads the merged config (scripts/lib.mjs:274) and decides allow, ask or deny through `decide` (scripts/hooks/pre-tool.mjs:57).
2. Order of checks: a human pause (.ai-sdlc/PAUSED) denies everything (:86, :153); a held session may only read (:92-94); MCP tools whose action (the name after the server's) looks like merge, deploy or settings are denied unless the action starts with a read verb (`mcpReadPattern`), and browser-acting and computer-use tools ask (guard-false-blocks); an agent filling in a gate question's answers is denied (:104-105).
3. Bash is split into segments by scripts/segments.mjs and each segment is judged on what it targets: push or commit on a protected branch, force push, `--no-verify`, secrets, `curl | sh`, secrets files, deletes outside the repo, writes to guardrail paths, production commands that are not read-only probes, and any `deployPatterns` match, which includes the human verbs of the CLI (scripts/lib.mjs:121-134, scripts/hooks/pre-tool.mjs:299-389).
4. Write and Edit: denyPaths and every specs/*/state.json are denied; secrets, banned text (house style) and `.only` tests are denied; skipped tests, askPaths, highRiskPaths and deploys written into scripts ask a person; code before Build, a PRD before the person's intent, and out-of-scope bug edits are denied (scripts/hooks/pre-tool.mjs:401-436).
5. Every decision is audited to .ai-sdlc/audit.jsonl. A denial says "This is a final answer, not an error". Denials are counted per session and rule; at `denialCap` (2) the session is held to reading until a person types (:57-81). On a feature branch only security refusals (secret, secrets-file, production) count toward the hold (ADR-0009, :52, :66).
6. In bypassPermissions mode no guard refuses or asks, except a person's pause; each bypassed refusal is audited (ADR-0006, :58-61).

## Rules that must hold

- A repo config can add to the guards, never remove them; denialCap can only be lowered. Guarded by: tests/hooks.test.mjs "a repo config can add to the guards but never remove them"; tests/failures.test.mjs "F1: a repo can lower the denial cap, never raise it" (scripts/lib.mjs:164, :278, :284).
- The kill switch stops every write and command until a person resumes. Guarded by: tests/hooks.test.mjs "kill switch blocks every write and command until resume"; evals/golden/09-kill-switch.json.
- A refusal is an answer; the second refusal hands back. Guarded by: tests/failures.test.mjs "F1: a denial is an answer; the second refusal hands back, then the session may only read until a human types"; evals/golden/20-refusal-is-an-answer.json.
- Large files are read in slices. Guarded by: tests/failures.test.mjs "F2: large files are read in slices, with the exact call in the refusal".
- A branch deploy is a preview and must be pushed first. Guarded by: tests/failures.test.mjs "F3: an agent preview deploy asks until the branch is on the remote; prod deploys and deploys in scripts never pass quietly"; evals/golden/31-branch-deploy-is-a-preview.json.
- Each shell segment is judged on its own. Guarded by: evals/golden/27-guard-judges-each-segment.json; tests/read-only-guard.test.mjs.
- Another agent's report never records a human decision. Guarded by: tests/human-verbs.test.mjs "a message from another agent records nothing, even with a forged closing tag inside it".
- Bypass mode keeps only the pause. Guarded by: tests/bypass.test.mjs "a human pause still stops a bypass session".

## Gotchas

- Symptom: a command naming a human verb or the prompt hook's path is refused as human-action. Cause: `deployPatterns` skips segments that only read and quoted heredocs written to any file the Write tool would take without asking (since guard-friction: not a `scriptPaths` file and not a file with no extension), but when any segment can run what another prints (a shell, an interpreter, xargs, eval) the whole line is judged, as before. Do: split the reads from the `node` or `bash` call, or write the file with the Write tool.
- Symptom: `gh api` with `-f`, `-F` or `--input` and no method is refused. Cause: gh sends those as POST, so they are writes like `-X POST`. Raising a PR, assigning it, labelling it, requesting review, opening an issue and commenting on one pass (ADR-0008, guard-friction), also with xargs' `{}` or a shell variable as the number; merging, closing and editing do not.
- Symptom: a python heredoc edit of a doc is refused as guardrail-command. Cause: its text names a guardrail path (.ai-sdlc, state.json, settings.json, .github/workflows, CODEOWNERS), and an interpreter's targets cannot be seen. Since guard-friction a plain writer (sed -i, echo or cat with a redirect, cp, mv, tee) is judged on the files it writes, so those pass; sed's `w` and `e` commands next to a guardrail path keep the text check. Do: use sed or the Edit or Write tool.
- Symptom: a Read of an image, PDF or upload is refused as read-slices. Fixed in guard-friction: binaries (by extension or by a NUL byte or image/PDF header in the first bytes) and a Read with `pages` are never refused.
- Symptom: `rm -rf` of a scratch folder is refused as delete-outside. Since guard-friction a tree inside the system temp directory may be deleted when it is not the temp directory, not a checkout and holds no checkout, unless the session's repo itself lives in the temp directory (its neighbours are someone else's).
- The default MCP deny skips `mcpSafePattern` (scripts/lib.mjs): claude-artifacts publish and edit (an artifact starts private) and the memory server's own notes.
- Symptom: a session refuses everything but reads. Cause: it hit denialCap on one guard. Do: hand back to the person; their next message clears it. In a Claude project a relay or a wake does not (tests/relay-hold.test.mjs).

## Related

- [[gates]]: what user-prompt.mjs and answers.mjs record.
- [[eval-suites]]: the F1 to F5 failures these hooks are proven against.
- docs/decisions/2026-10-23-bash-guard-targets.md: why the guard judges targets, not text.

## Open questions

- Should the MCP guard move to an explicit list of tool names instead of a name pattern? Who might know: Arun; see the plugin review of 2026-12-13.
