// A script that edits a doc whose text names a guardrail path used to be refused (the shell cannot tell a
// name in a program from its target). Since guard-permissions only the files a command writes are judged,
// so the script and the Edit tool both go ahead, and a write into the guardrail itself is still refused.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'

test('a script that only names a guardrail path in a doc is not refused; a write into it still is', () => {
  const r = makeRepo()
  r.sdlc('init', 'demo')
  const program = "python3 - <<'EOF'\nopen('docs/x.md','w').write('set personGates in .ai-sdlc/config.json')\nEOF"
  assert.equal(r.tool('Bash', { command: program }).decision, 'allow')
  assert.equal(r.tool('Edit', { file_path: `${r.repo}/docs/x.md`, old_string: 'a', new_string: 'set personGates in .ai-sdlc/config.json' }).decision, 'allow')
  const into = r.tool('Bash', { command: 'echo {} > .ai-sdlc/config.json' })
  assert.equal(into.decision, 'deny')
  assert.match(into.reason, /guardrail-command/)
})
