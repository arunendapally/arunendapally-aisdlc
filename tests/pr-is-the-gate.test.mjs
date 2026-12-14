// ADR-0010: with no person gates asked for, every gate passes on its checks and the PR review is where a
// person decides, so work can finish from a Claude project thread, which has no terminal or question tool.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo, READY_PRD, READY_FEATURE } from './helpers.mjs'

const INTENT = '## Intent\n\n- Change: shoppers can save\n- Smallest: a button\n- Drop if: nobody saves\n\n'

test('a repo with no person gates passes Define on its checks, with the intent written into the PRD', () => {
  const r = makeRepo()
  r.config({ gateOwners: { 1: [], 3: [] } })
  r.sdlc('init', 'demo')
  r.put('specs/demo/prd.md', INTENT + READY_PRD)
  r.put('specs/demo/acceptance.feature', READY_FEATURE)
  const out = r.sdlc('request', 'demo').out
  assert.match(out, /passed on checks \(autonomy granted by the PR review\)/)
  assert.equal(r.state('demo').stage, 4)
  assert.match(r.sdlc('status').out, /the PR review is where a person decides \(ADR-0010\)/)
  assert.doesNotMatch(r.sdlc('status').out, /AUTONOMY:/)
})

test('personGates or gateOwners bring back the person paths (ADR-0007 and before)', () => {
  for (const cfg of [{ gateOwners: {}, personGates: true }, {}]) {
    const r = makeRepo()
    r.config(cfg)
    r.sdlc('init', 'demo')
    r.put('specs/demo/prd.md', INTENT + READY_PRD)
    r.put('specs/demo/acceptance.feature', READY_FEATURE)
    const out = r.sdlc('request', 'demo').out
    assert.doesNotMatch(out, /the PR review/, JSON.stringify(cfg))
    assert.match(out, /no intent from a person yet/, 'the intent comes from a person again')
  }
})
