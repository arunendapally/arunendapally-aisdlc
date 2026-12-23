// Code written on a branch that no open work lists went unnoticed (autonomy test, 2026-12-20): the stop
// hook says so once per branch, so the agent opens the work or says why it has none.
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'

const stop = r => r.hook('stop', {})

test('code on a branch with no open spec is flagged once, then left alone', () => {
  const r = makeRepo('shadow/catalog')
  r.config({})
  r.put('src/catalog.js', 'module.exports = {}\n')
  const first = stop(r)
  assert.match(first, /no open spec/)
  assert.match(first, /src\/catalog\.js/)
  assert.equal(JSON.parse(first).decision, 'block')
  assert.equal(stop(r), '', 'said once per branch')
})

test('committed code on such a branch counts too', () => {
  const r = makeRepo('shadow/catalog')
  r.config({})
  r.put('src/catalog.js', 'module.exports = {}\n')
  r.git('add', '-A')
  r.git('commit', '-q', '-m', 'catalog')
  assert.match(stop(r), /no open spec/)
})

test('a branch whose work is open, docs-only changes, and repos without ai-sdlc are not flagged', () => {
  const open = makeRepo('chore/demo')
  open.config({})
  open.sdlc('task', 'demo')
  open.put('src/x.js', '1\n')
  assert.equal(stop(open), '')

  const docs = makeRepo('docs/readme')
  docs.config({})
  docs.put('docs/guide.md', '# Guide\n')
  docs.put('notes.md', 'hi\n')
  assert.equal(stop(docs), '')

  const plain = makeRepo('shadow/catalog')
  fs.rmSync(path.join(plain.repo, '.ai-sdlc'), { recursive: true, force: true })
  plain.put('src/catalog.js', '1\n')
  assert.equal(stop(plain), '')
})

test('a subagent stop says nothing and leaves the message for the main session', () => {
  const r = makeRepo('shadow/catalog')
  r.config({})
  r.put('src/catalog.js', '1\n')
  assert.equal(r.hook('stop', { hook_event_name: 'SubagentStop' }), '')
  assert.match(stop(r), /no open spec/)
})

test('a protected branch is not flagged, and committed code is found against origin/main with no local main', () => {
  const onMain = makeRepo('release')
  onMain.config({ protectedBranches: ['main', 'release'] })
  onMain.put('src/x.js', '1\n')
  assert.equal(stop(onMain), '')

  const r = makeRepo('shadow/catalog')
  r.config({})
  r.remote()
  r.git('fetch', '-q', 'origin')
  r.git('branch', '-D', 'main')
  r.put('src/catalog.js', '1\n')
  r.git('add', '-A')
  r.git('commit', '-q', '-m', 'catalog')
  assert.match(stop(r), /src\/catalog\.js/)
})
