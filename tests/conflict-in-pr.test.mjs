// A conflict between a proved test and the spec, in a repo where the PR review is the person's gate (issue #162).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'

const FILE = 'tests/demo.test.cjs'
const checks = n => `const { test } = require('node:test')\ntest('demo AC-1 limit', () => require('node:assert').equal(require('../src/limit.cjs'), ${n}))\n`
function proved(gates) {
  const r = makeRepo()
  r.config({ proofCommand: 'node --test {files}', ...gates })
  r.sdlc('init', 'demo')
  r.put('specs/demo/acceptance.feature', 'Feature: demo\n\n  @AC-1 @R1\n  Scenario: x\n    Given a\n    When b\n    Then c\n')
  r.put('src/limit.cjs', 'module.exports = 100\n')
  r.put(FILE, checks(100))
  r.setState('demo', { stage: 4 })
  assert.equal(r.sdlc('proof', 'demo').status, 0)
  return r
}

test('with no person gates a conflict frees the test, the proof runs again and the PR must name it', () => {
  const r = proved({ gateOwners: {} })
  r.put('src/limit.cjs', 'module.exports = 200\n')
  r.put(FILE, checks(200))
  assert.match(r.sdlc('proof', 'demo').out, /changed after the proof/, 'no conflict, no change')
  assert.match(r.sdlc('conflict', 'demo', 'AC-1', 'the spec says 200').out, /the PR review decides it/)
  assert.equal(r.state('demo').conflicts['AC-1'].by, 'the PR review')
  assert.equal(r.sdlc('proof', 'demo').status, 0)
  r.put(FILE, checks(200).replace('equal', 'ok'))
  assert.match(r.sdlc('proof', 'demo').out, /changed after the proof/, 'the new proof locks the test again')
  r.put(FILE, checks(200))
  r.setState('demo', { stage: 5 })
  r.put('specs/demo/pr.md', '## Not verified\n\nNothing.\n')
  const NAMED = /a proved test for AC-1 was changed/
  assert.match(r.sdlc('request', 'demo').out, NAMED)
  r.put('specs/demo/pr.md', '## Not verified\n\nConflict AC-1: checked 100, now 200, as R1 says\n')
  assert.doesNotMatch(r.sdlc('request', 'demo').out, NAMED)
})

test('with person gates the conflict still waits for a person', () => {
  const r = proved({ gateOwners: {}, personGates: true })
  assert.match(r.sdlc('conflict', 'demo', 'AC-1', 'the spec says 200').out, /waits for a person/)
  assert.equal(r.state('demo').conflicts['AC-1'].status, 'open')
})
