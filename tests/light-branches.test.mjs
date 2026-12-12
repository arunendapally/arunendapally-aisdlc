// Light feature branches (ADR-0009): on a feature branch only the hard guards stop an agent. Guards judge what a
// command writes, not the words it mentions; only a security refusal holds the session; and in the bug and task
// lanes the repro proof, test-lock and document sections warn instead of refuse. The PR review is the gate.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo, switchableGate } from './helpers.mjs'

test('light: a doc write that mentions a paused run is not a guardrail breach', () => {
  const r = makeRepo()
  assert.equal(r.bash('echo "the run was paused, then resumed" >> notes.md'), 'allow')
  assert.equal(r.bash('echo x > .ai-sdlc/PAUSED'), 'deny', 'the real file is still guarded')
})

test('light: two refusals on a feature branch do not hold the session; a security one does', () => {
  const r = makeRepo()
  for (let i = 0; i < 3; i++) assert.equal(r.tool('Bash', { command: 'echo {} > .ai-sdlc/config.json' }, 's1').decision, 'deny')
  assert.equal(r.tool('Bash', { command: 'npm test' }, 's1').decision, 'allow')
  for (let i = 0; i < 2; i++) r.tool('Bash', { command: 'cat .env' }, 's2')
  assert.equal(r.tool('Bash', { command: 'npm test' }, 's2').decision, 'deny')
})

test('light: in the bug lane, a proved test may change and empty sections only warn', () => {
  const r = makeRepo('bug/demo')
  const gate = switchableGate(r)
  r.config({ gateCommand: 'node gate.cjs' })
  r.sdlc('bug', 'demo')
  r.setState('demo', { lock: { files: { 'tests/a.test.cjs': 'x' }, at: new Date().toISOString() } })
  assert.equal(r.write('tests/a.test.cjs'), 'allow')
  gate.green()
  r.sdlc('gate', 'demo')
  const out = r.sdlc('request', 'demo')
  assert.equal(out.status, 0, out.out)
  assert.match(out.out, /Repro/)
  assert.match(out.out, /reproduces it/)
})
