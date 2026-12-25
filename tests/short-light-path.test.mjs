// short-light-path: a small feature writes only what the light lane requires, and is told the whole path at once.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo, READY_FEATURE } from './helpers.mjs'

const PRD = '## Intent\n\nSave an item.\n\n## Requirements\n\n- R1. (must) Save an item.\n\n## Out of scope\n\n- Sharing a list.\n'
const headings = text => text.match(/^## .*/gm) ?? []

function atBuild() {
  const r = makeRepo()
  r.config({ gateOwners: {}, gateCommand: 'node -e "console.log(\'# pass 1\')"' })
  r.sdlc('init', 'demo')
  r.put('specs/demo/prd.md', PRD)
  r.put('specs/demo/acceptance.feature', READY_FEATURE)
  const define = r.sdlc('request', 'demo')
  assert.match(define.out, /now at Build/)
  r.sdlc('gate', 'demo')
  return { ...r, define }
}

test('AC-1: a small feature starts with the short documents, a full-lane one with every section', () => {
  const r = makeRepo()
  r.sdlc('init', 'demo')
  r.sdlc('init', 'big', '--full')
  const prd = slug => headings(fs.readFileSync(path.join(r.repo, `specs/${slug}/prd.md`), 'utf8'))
  assert.deepEqual(prd('demo'), ['## Intent', '## Requirements', '## Out of scope'])
  assert.ok(prd('big').includes('## Problem') && prd('big').includes('## Outcome metric'), prd('big').join())
})

test('AC-1: an untouched short document is still empty to the gate', () => {
  const r = makeRepo()
  r.config({ gateOwners: {} })
  r.sdlc('init', 'demo')
  const { status, out } = r.sdlc('request', 'demo')
  assert.notEqual(status, 0)
  assert.match(out, /"## Requirements" is empty/)
  assert.match(out, /acceptance\.feature/)
})

test('AC-2: starting a small feature names every step to the raised PR, in order', () => {
  const { out } = makeRepo().sdlc('init', 'demo')
  const at = ['prd.md', 'request demo', 'gate demo', 'tasks.md', 'review demo', 'pr.md', 'proof demo', 'ship demo'].map(s => out.indexOf(s, out.indexOf('The whole path')))
  assert.ok(at.every(i => i > 0), `${at}\n${out}`)
  assert.deepEqual(at, [...at].sort((a, b) => a - b), out)
  assert.match(out, /in a file that names demo/, 'proof finds the tests by the feature name')
  assert.doesNotMatch(makeRepo().sdlc('init', 'big', '--full').out, /The whole path/)
})

test('AC-2: a worktree, a change request and a typed intent say it too, and extra kinds are named', () => {
  const r = makeRepo()
  r.git('add', '-A')
  assert.match(r.sdlc('worktree', 'light', 'saved').out, /The whole path/)
  assert.match(r.sdlc('init', 'demo', '--kind', 'brownfield').out, /also brownfield: that adds/)
  assert.match(r.sdlc('cr', 'demo', 'more').out, /The whole path.*\n.*\n.*names more/)
  assert.match(r.say('sdlc intent typed change: save; smallest: a button; drop if: nobody saves'), /The whole path/)
})

test('AC-1: a bug keeps its full documents', () => {
  const r = makeRepo()
  r.sdlc('bug', 'oops')
  r.sdlc('review', 'oops')
  assert.match(fs.readFileSync(path.join(r.repo, 'specs/oops/review.md'), 'utf8'), /Humans: agree with an agent row/)
})

test('AC-5: a short PRD that mentions sign-in is pointed at the full lane', () => {
  const r = makeRepo()
  r.config({ gateOwners: {} })
  r.sdlc('init', 'demo')
  r.put('specs/demo/acceptance.feature', READY_FEATURE)
  r.put('specs/demo/prd.md', PRD.replace('Save an item.\n\n## Out', 'Sign in with a password to save.\n\n## Out'))
  assert.match(r.sdlc('request', 'demo').out, /WARNING: "## Requirements" mentions sign in/i)
})

test('AC-3: Build passes on the approach alone, and still checks a task list that is there', () => {
  const r = atBuild()
  r.put('specs/demo/tasks.md', '## Approach\n\nOne list beside the cart.\n\n## Tasks\n\n- [ ] T1 save depends-on: [T9]\n')
  const bad = r.sdlc('request', 'demo')
  assert.notEqual(bad.status, 0)
  assert.match(bad.out, /T1 depends on T9/)
  r.put('specs/demo/tasks.md', '## Approach\n\nOne list beside the cart.\n')
  const good = r.sdlc('request', 'demo')
  assert.equal(good.status, 0, good.out)
  assert.match(good.out, /now at Verify/)
})

test('AC-4: one warning names every PRD section left out', () => {
  const { define } = atBuild()
  const left = define.out.split('\n').filter(l => /^WARNING: prd\.md has no/.test(l))
  assert.equal(left.length, 1, define.out)
  for (const h of ['Problem', 'Assumptions', 'Outcome metric']) assert.ok(left[0].includes(`"## ${h}"`), left[0])
})

test('AC-5: Verify still refuses with no pre-review or an open finding', () => {
  const r = atBuild()
  r.put('specs/demo/tasks.md', '## Approach\n\nOne list beside the cart.\n')
  r.put('save.test.js', "test('AC-1 saves', () => {})\n")
  r.git('add', '-A')
  r.git('commit', '-qm', 'save')
  r.sdlc('gate', 'demo')
  assert.match(r.sdlc('request', 'demo').out, /now at Verify/)
  const packet = r.sdlc('review', 'demo')
  assert.match(packet.out, /## Not verified/, 'the review prints the PR body to fill in')
  const body = pre => `## Summary\n\nSave.\n\n## Test results\n\nSuite: 1 passed\n\n## Pre-review\n\n${pre}\n\n## Not verified\n\nNone, because one line.\n`
  const ledger = 'specs/demo/review.md'
  const empty = fs.readFileSync(path.join(r.repo, ledger), 'utf8')
  r.put('specs/demo/pr.md', body(''))
  assert.match(r.sdlc('request', 'demo').out, /"## Pre-review" is empty/)
  r.put('specs/demo/pr.md', body('Risk: medium\nOpen findings: 0\nLook here first: save.test.js:1 (enough?)\nLenses run: tests\nRevert: git revert'))
  r.put(ledger, `${empty}| F1 | major | save.test.js:1 | 6 | Asserts nothing. | open | pre-review |\n`)
  const open = r.sdlc('request', 'demo')
  assert.notEqual(open.status, 0)
  assert.match(open.out, /review\.md: .*F1/)
})
