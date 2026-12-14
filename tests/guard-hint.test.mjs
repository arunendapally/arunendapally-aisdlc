// A script that edits a doc whose text names a guardrail path is refused (the shell cannot tell a name in a
// program from its target), so the refusal must point at the route that works: the Edit or Write tool.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'

test('a refused script that names a guardrail path is told to use the Edit or Write tool', () => {
  const r = makeRepo()
  r.sdlc('init', 'demo')
  const program = "python3 - <<'EOF'\nopen('docs/x.md','w').write('set personGates in .ai-sdlc/config.json')\nEOF"
  const got = r.tool('Bash', { command: program })
  assert.equal(got.decision, 'deny')
  assert.match(got.reason, /Edit or Write tool/)
  assert.equal(r.tool('Edit', { file_path: `${r.repo}/docs/x.md`, old_string: 'a', new_string: 'set personGates in .ai-sdlc/config.json' }).decision, 'allow', 'the route it names works')
})
