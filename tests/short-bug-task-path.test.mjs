// short-bug-task-path: bugs and tasks write only what their checks read, and are told the whole path at once.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo } from './helpers.mjs'
import { LANES, TEMPLATES, templateFor, section, stripComments } from '../scripts/lib.mjs'

function start(kind) {
  const r = makeRepo()
  const { out } = r.sdlc(kind, 'demo')
  return { ...r, out, doc: fs.readFileSync(path.join(r.repo, `specs/demo/${kind}.md`), 'utf8') }
}
// The steps are named, each after the one before it.
const inOrder = (out, steps) => {
  const from = out.indexOf('The whole path')
  assert.ok(from > 0, out)
  steps.reduce((at, s) => {
    const next = out.indexOf(s, at)
    assert.ok(next > 0, `"${s}" is missing or out of order in:\n${out}`)
    return next
  }, from)
}

test('AC-1: a bug and a task start with a short document that has every section their checks read', () => {
  for (const kind of ['bug', 'task']) {
    const { doc } = start(kind)
    for (const h of new Set([...LANES[kind].headings[4], ...LANES[kind].headings[5]])) assert.equal(section(doc, h), '', `${kind} ${h} is there and empty`)
    assert.ok(doc.split(/\s+/).length < 250, `${kind}.md is ${doc.split(/\s+/).length} words`)
    assert.doesNotMatch(stripComments(doc), /Risk: medium/, 'an example is never taken for an answer')
  }
})

test('AC-1: a hotfix keeps its own document and gets no short template', () => {
  const full = path.join(TEMPLATES, 'review.md')
  assert.equal(templateFor({ lane: 'light', kinds: ['hotfix'] }, 'review.md'), full)
  assert.notEqual(templateFor({ lane: 'light', kinds: ['bug'] }, 'review.md'), full)
})

test('AC-2, AC-3: a bug is told its path, with the test red before the fix and proved after it', () => {
  const { out } = start('bug')
  inOrder(out, ['Write the test', 'gate demo', 'must fail', 'fix', 'Commit', 'request demo', 'review demo', 'bug.md', 'proof demo --files', 'ship demo'])
  assert.doesNotMatch(out, /prd\.md|tasks\.md/)
})

test('AC-2, AC-3: a task is told its path, with any new test seen failing without the change', () => {
  const { out } = start('task')
  inOrder(out, ['gate demo', 'baseline', 'fail without the change', 'Commit', 'request demo', 'review demo', 'task.md', 'ship demo'])
  assert.doesNotMatch(out, /prd\.md|tasks\.md/)
})
