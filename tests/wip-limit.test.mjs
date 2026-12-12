// Agile change 3 (docs/decisions/2026-10-25-agile-with-agents.md): status always shows the gate queue, and an
// optional wipLimit stops new features while that many gates wait on a person.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'

const waiting = r => r.setState('demo', { gates: { 1: { status: 'waiting', requestedAt: new Date(Date.now() - 3 * 36e5).toISOString() } } })

test('status shows the gate queue, empty or not', () => {
  const r = makeRepo()
  r.sdlc('init', 'demo')
  assert.match(r.sdlc('status').out, /^Gate queue: 0 waiting on a person$/m)
  waiting(r)
  assert.match(r.sdlc('status').out, /^Gate queue: 1 waiting on a person, oldest demo for 3h$/m)
})

test('with wipLimit set, init refuses a new feature while that many gates wait', () => {
  const r = makeRepo()
  r.sdlc('init', 'demo')
  waiting(r)
  assert.equal(r.sdlc('init', 'other').status, 0, 'no wipLimit, no limit')
  r.config({ wipLimit: 1 })
  const out = r.sdlc('init', 'third')
  assert.notEqual(out.status, 0)
  assert.match(out.out, /1 gate waits on a person \(wipLimit 1\)/)
  assert.equal(r.sdlc('bug', 'fix-it').status, 0, 'bugs and tasks are not held')
})
