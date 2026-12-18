// Friction from the calculator run's Verify stage (C:/Code/sci-calc/docs/process-findings.md, F-18 to
// F-21): a baseline that protected nothing, a size limit that refused the pre-review's own fix, and
// refusals that left no trace and no next step.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo, switchableGate } from './helpers.mjs'

const hoursAgo = h => new Date(Date.now() - h * 36e5).toISOString()
const BUG = ['## Repro', '## Expected and actual', '## Root cause', '## Fix', '## Test results', '## Not verified']
const PRE = '\n## Pre-review\n\nRisk: medium\nOpen findings: 0\nLenses run: correctness, tests\nRevert: git revert the merge commit\n'

function verifyRepo(lines) {
  const r = makeRepo('bug/demo')
  const gate = switchableGate(r)
  r.config({ gateCommand: 'node gate.cjs' })
  r.sdlc('bug', 'demo')
  r.setState('demo', { stage: 5, stages: { 5: { enteredAt: hoursAgo(1) } }, baseline: 12 })
  r.put('src/total.ts', 'x\n'.repeat(lines))
  r.fill('specs/demo/bug.md', BUG, PRE)
  gate.green()
  r.sdlc('gate', 'demo')
  return r
}

test('F-18 the baseline ratchets to the most tests the feature has passed', () => {
  const r = makeRepo()
  r.put('count.cjs', "console.log(require('fs').readFileSync('COUNT', 'utf8').trim() + ' passing')\n")
  r.config({ gateCommand: 'node count.cjs' })
  r.sdlc('init', 'demo')
  r.setState('demo', { stage: 4, stages: { 4: { enteredAt: hoursAgo(1) } } })
  r.put('COUNT', '0')
  r.sdlc('gate', 'demo')
  r.put('COUNT', '26')
  assert.match(r.sdlc('gate', 'demo').out, /26 passing \(baseline 26\)/)
  r.put('COUNT', '20')
  assert.match(r.sdlc('gate', 'demo').out, /20 passing is below the 26 this feature has reached/)
})

test('F-19 a review fix may take a PR a little over the limit once its size passed at Verify; the count is shown first', () => {
  const r = verifyRepo(190)
  assert.match(r.sdlc('gate', 'demo').out, /PR size: 1\d\d of 200 code lines/)
  // Verify passes on checks (ADR-0008), so the review's finding is what refuses the first request.
  r.fill('specs/demo/bug.md', BUG, PRE.replace('Open findings: 0', 'Open findings: 1'))
  assert.match(r.sdlc('request', 'demo').out, /open findings/)
  r.fill('specs/demo/bug.md', BUG, PRE)
  r.put('src/total.ts', 'x\n'.repeat(215))
  r.sdlc('gate', 'demo')
  const out = r.sdlc('request', 'demo').out
  assert.match(out, /over the light lane \(bug\) limit of 200, within the room for review fixes/)
  assert.match(out, /passed on checks/)
  r.put('src/total.ts', 'x\n'.repeat(260))
  r.sdlc('gate', 'demo')
  assert.match(r.sdlc('request', 'demo').out, /over the light lane \(bug\) limit of 200\. Split it/)
})

// F-26: the gate and proof scripts the plugin makes a repo write are harness, not the change under review.
test('F-26 the scripts the gate and proof commands run do not count toward PR size', async () => {
  const { changedLines } = await import('../scripts/lib.mjs')
  const r = makeRepo()
  r.config({ gateCommand: 'npm run gate', proofCommand: 'node tools/proof.mjs {files}' })
  r.put('package.json', '{"scripts":{"gate":"node tools/gate.mjs"}}\n')
  r.put('src/a.js', 'x\n'.repeat(10))
  const before = changedLines(r.repo)
  r.put('tools/gate.mjs', 'x\n'.repeat(40))
  r.put('tools/proof.mjs', 'x\n'.repeat(40))
  assert.equal(changedLines(r.repo), before, 'the gate script (through npm) and the proof script do not count')
  r.put('tools/other.mjs', 'x\n'.repeat(5))
  assert.ok(changedLines(r.repo) >= before + 5, 'other tooling still counts')
})

// The kit "sdlc init-repo" writes is the plugin's code, not the change under review: unmodified, it
// does not count; edited, it does.
test('the unmodified init-repo kit does not count toward PR size, an edited kit file does', async () => {
  const { changedLines } = await import('../scripts/lib.mjs')
  const r = makeRepo('task/repo-setup')
  assert.equal(r.sdlc('init-repo', '--ci').status, 0)
  assert.equal(changedLines(r.repo), 0, 'a branch that only adds the kit has nothing to review line by line')
  r.git('add', '.')
  r.git('commit', '-m', 'kit')
  assert.equal(changedLines(r.repo), 0, 'committed, the kit still does not count')
  const owners = '.github/CODEOWNERS'
  r.put(owners, fs.readFileSync(path.join(r.repo, owners), 'utf8').replace(/\r?\n/g, '\r\n'))
  assert.equal(changedLines(r.repo), 0, 'a kit file checked out with CRLF line endings is still the kit')
  const file = '.github/workflows/ai-sdlc-gate.yml'
  r.put(file, `${fs.readFileSync(path.join(r.repo, file), 'utf8')}# edited\n`)
  assert.ok(changedLines(r.repo) > 0, 'an edited kit file counts')
})

test('F-20 and F-21 a refused request leaves a trace in status, and says what to do under autonomy', () => {
  const r = verifyRepo(10)
  r.fill('specs/demo/bug.md', BUG, PRE.replace('Revert: git revert the merge commit\n', ''))
  r.sdlc('request', 'demo')
  assert.match(r.sdlc('status', 'demo').out, /last request refused .*how to undo this/)
  r.say('sdlc autonomy on a demo with no users')
  assert.match(r.sdlc('request', 'demo').out, /No one approves around a check: fix each reason above and request again/)
  r.fill('specs/demo/bug.md', BUG, PRE)
  r.sdlc('request', 'demo')
  assert.doesNotMatch(r.sdlc('status', 'demo').out, /last request refused/)
})
