// test-lock: tests proven red are locked, and a test that conflicts with the spec is escalated to a person,
// not edited (specs/test-lock). Since guard-permissions the lock is held by the proof and the Verify gate, not
// by refusing the edit: a changed locked test cannot be proved again, so the PR cannot pass with it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo, READY_PRD, READY_FEATURE } from './helpers.mjs'
import { lockedFiles } from '../scripts/loop.mjs'

const TEST = "// demo\ntest('AC-1 Save an item', () => {})\n"
const sha = t => crypto.createHash('sha256').update(t).digest('hex').slice(0, 16)

// Feature "demo" at Build, gate 1 approved by a person, whose proof recorded tests/demo.test.mjs for AC-1.
function proved() {
  const r = makeRepo()
  r.sdlc('init', 'demo')
  r.say('sdlc intent demo change: shoppers can save; smallest: a button; drop if: nobody saves')
  r.put('specs/demo/prd.md', READY_PRD)
  r.put('specs/demo/acceptance.feature', READY_FEATURE)
  r.sdlc('request', 'demo')
  r.say('sdlc approve demo 1')
  assert.equal(r.state('demo').stage, 4)
  r.config({ proofCommand: 'node --test {files}' })
  r.put('tests/demo.test.mjs', TEST)
  const at = new Date().toISOString()
  const files = { 'tests/demo.test.mjs': sha(TEST) }
  r.setState('demo', { proof: { ok: true, problems: [], base: 'abc1234', files, acs: ['AC-1'], at }, lock: { files, at } })
  return r
}
const writeTest = r => r.tool('Write', { file_path: `${r.repo}/tests/demo.test.mjs`, content: 'test("AC-1", () => {})\n' })

test('AC-1 A proved test is locked, and editing it is the proof\'s to catch, not a refusal', () => {
  const r = proved()
  assert.deepEqual(lockedFiles(r.state('demo')), ['tests/demo.test.mjs'])
  assert.equal(writeTest(r).decision, 'allow')
  assert.match(r.sdlc('proof', 'demo').out, /tests\/demo\.test\.mjs/)
})

test('AC-2 A changed test cannot be proved again without a settled conflict', () => {
  const r = proved()
  r.put('tests/demo.test.mjs', 'test("AC-1", () => {})\n')
  const before = r.state('demo').proof
  const out = r.sdlc('proof', 'demo')
  assert.notEqual(out.status, 0)
  assert.match(out.out, /tests\/demo\.test\.mjs/)
  assert.match(out.out, /conflict/)
  assert.deepEqual(r.state('demo').proof, before, 'the refusal keeps the proof, so the lock stays')
})

test('AC-3 An agent raises a conflict and the feature waits for a person', () => {
  const r = proved()
  const out = r.sdlc('conflict', 'demo', 'AC-1', 'the spec says 200 items, the test checks 100')
  assert.equal(out.status, 0, out.out)
  assert.match(r.sdlc('status', 'demo').out, /conflict on AC-1 waiting for a person/)
  assert.match(r.sdlc('request', 'demo').out, /conflict on AC-1/)
  assert.equal(r.state('demo').gates['4'], undefined, 'the request does not pass while the conflict is open')
})

test('AC-4 Raising a conflict does not count against the retry cap', () => {
  const r = proved()
  r.setState('demo', { retries: { '4:gate': 2 } })
  assert.equal(r.sdlc('conflict', 'demo', 'AC-1', 'the spec says 200 items, the test checks 100').status, 0)
  assert.deepEqual(r.state('demo').retries, { '4:gate': 2 })
})

// The spec's next version: changed after the proof, sent back to Define by the request, requested again.
const newVersion = r => {
  r.put('specs/demo/prd.md', READY_PRD + '\n## Changes since v1\n\n- R1 now saves 200 items.\n')
  r.sdlc('request', 'demo')
  // change-request: a spec change at Build asks first; the person's answer here is amend.
  r.sdlc('amend', 'demo')
  r.sdlc('request', 'demo')
}

test('AC-5 A spec version a person approved unlocks the tests', () => {
  const r = proved()
  newVersion(r)
  assert.equal(r.state('demo').gates['1'].status, 'waiting')
  r.setState('demo', { stage: 4 })
  assert.deepEqual(lockedFiles(r.state('demo')), ['tests/demo.test.mjs'], 'an edited spec alone unlocks nothing')
  r.setState('demo', { stage: 1 })
  r.say('sdlc approve demo 1')
  assert.equal(r.state('demo').gates['1'].by, 'Test Human')
  assert.deepEqual(lockedFiles(r.state('demo')), [])
})

test('AC-6 A spec change no person approved keeps the tests locked', () => {
  const r = proved()
  r.say('sdlc autonomy on test repo')
  newVersion(r)
  const gate = r.state('demo').gates['1']
  assert.deepEqual([gate.status, gate.auto, r.state('demo').stage], ['approved', true, 4], 'Define passed on checks')
  assert.deepEqual(lockedFiles(r.state('demo')), ['tests/demo.test.mjs'])
})

test('AC-1 only a person settles a conflict; "change the test" unlocks it until the next proof', () => {
  const r = proved()
  r.sdlc('conflict', 'demo', 'AC-1', 'the spec says 200 items')
  assert.equal(r.bash('sdlc settle demo AC-1 change'), 'deny', 'an agent cannot settle its own conflict')
  const q = JSON.parse(r.sdlc('ask', 'demo').out).questions[0]
  assert.deepEqual(q.options.map(o => o.label), ['Change the test', 'Keep the test'])
  assert.equal(r.tool('AskUserQuestion', { questions: [q], answers: { [q.question]: 'Change the test' } }).decision, 'deny')
  r.hook('answers', { tool_name: 'AskUserQuestion', tool_input: { questions: [q], answers: { [q.question]: 'Change the test' } } })
  assert.equal(r.state('demo').conflicts['AC-1'].by, 'Test Human')
  assert.deepEqual(lockedFiles(r.state('demo')), [])
})

test('AC-2 a failed or narrower proof run by the agent keeps the lock (review F1)', () => {
  const r = proved()
  r.put('tests/other.test.mjs', "// demo\ntest('AC-1 other', () => {})\n")
  assert.notEqual(r.sdlc('proof', 'demo', '--base', 'HEAD').status, 0)
  assert.notEqual(r.sdlc('proof', 'demo', '--files', 'tests/other.test.mjs').status, 0)
  assert.equal(r.state('demo').proof.ok, false)
  assert.deepEqual(lockedFiles(r.state('demo')), ['tests/demo.test.mjs'], 'the lock holds')
  r.put('tests/demo.test.mjs', 'test("AC-1", () => {})\n')
  assert.match(r.sdlc('proof', 'demo').out, /tests\/demo\.test\.mjs changed after the proof/)
})

test('AC-3 a stale conflict question records nothing (review F4)', () => {
  const r = proved()
  r.sdlc('conflict', 'demo', 'AC-1', 'the spec says 200 items')
  const q = JSON.parse(r.sdlc('ask', 'demo').out).questions[0]
  const stale = { ...q, question: q.question.replace(/\d+\]$/, '1]') }
  const out = r.hook('answers', { tool_name: 'AskUserQuestion', tool_input: { questions: [stale], answers: { [stale.question]: 'Change the test' } } })
  assert.match(out, /no longer matches/)
  assert.equal(r.state('demo').conflicts['AC-1'].status, 'open')
})
