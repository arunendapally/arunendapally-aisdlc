// Edge paths of the CLI found in the release sweep: each says what to do, never "undefined" or a
// count that does not apply.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'

test('a command that needs a feature and gets none says so, without "undefined"', () => {
  const r = makeRepo()
  for (const cmd of ['gate', 'request', 'pr', 'tests']) {
    const got = r.sdlc(cmd)
    assert.notEqual(got.status, 0)
    assert.doesNotMatch(got.out, /undefined/, cmd)
    assert.match(got.out, new RegExp(`Usage: sdlc ${cmd} <feature>`), cmd)
  }
})

test('the test matrix of a task or bug says the lane has no criteria instead of counting one', () => {
  const r = makeRepo('task/tidy')
  r.sdlc('task', 'tidy')
  const got = r.sdlc('tests', 'tidy')
  assert.equal(got.status, 0, got.out)
  assert.match(got.out, /light lane \(task\), which has no acceptance criteria/)
  assert.doesNotMatch(got.out, /1 criteria/)
})

test('a feature with no outcome follow-up says when one opens, without "released"', () => {
  const r = makeRepo('task/tidy')
  r.sdlc('task', 'tidy')
  const got = r.sdlc('outcome', 'tidy', 'met')
  assert.notEqual(got.status, 0)
  assert.doesNotMatch(got.out, /released/)
  assert.match(got.out, /completes Verify/)
})
