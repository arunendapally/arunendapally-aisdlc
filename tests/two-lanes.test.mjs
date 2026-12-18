// two-lanes (0.13.0, Arun 2026-12-18): the lanes are light and full. Bug, task and hotfix are kinds of the
// light lane that keep their one document and start at Build. Work started before 0.13.0 stored the kind
// as its lane and still reads the same.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'
import { shapeOf, laneName, stageSpec } from '../scripts/lib.mjs'

test('AC-1: a bug or task starts in the light lane, of its kind, at Build with its one document', () => {
  const r = makeRepo()
  assert.equal(r.sdlc('bug', 'mug').status, 0)
  assert.equal(r.sdlc('task', 'bump').status, 0)
  for (const [slug, kind, doc] of [['mug', 'bug', 'bug.md'], ['bump', 'task', 'task.md']]) {
    const s = r.state(slug)
    assert.equal(s.lane, 'light')
    assert.deepEqual(s.kinds, [kind])
    assert.equal(s.stage, 4)
    assert.equal(stageSpec(s).artefact, doc)
  }
  assert.match(r.sdlc('status').out, /mug: Build \(light lane \(bug\)\)/)
})

test('AC-2: work started before 0.13.0, with the kind as its lane, reads the same', () => {
  const legacy = { lane: 'bug', kinds: [], stage: 4 }
  assert.equal(shapeOf(legacy), 'bug')
  assert.equal(laneName(legacy), 'light lane (bug)')
  assert.equal(stageSpec(legacy).artefact, 'bug.md')
  assert.equal(shapeOf({ lane: 'light', kinds: ['task', 'perf'] }), 'task')
  assert.equal(shapeOf({ lane: 'light', kinds: ['perf'] }), 'light')
  assert.equal(laneName({ lane: 'full' }), 'full lane')
})

test('AC-3: a kind of the light lane is never added to work already started', () => {
  const r = makeRepo()
  r.sdlc('init', 'demo')
  const out = r.sdlc('kind', 'demo', 'bug')
  assert.notEqual(out.status, 0)
  assert.doesNotMatch(r.state('demo').kinds.join(','), /bug/)
})
