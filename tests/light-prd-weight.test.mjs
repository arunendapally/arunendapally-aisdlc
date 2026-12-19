// light-prd-weight: a light-lane PRD needs only the Intent, Requirements and Out of scope. The other
// sections, the Definition of done, assumption tags and non-functional lines warn. The full lane keeps them all.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo, READY_FEATURE } from './helpers.mjs'

const GRANT = 'sdlc autonomy on a demo with no users and no data'
const INTENT = '## Intent\n\n- Change: shoppers can save\n- Smallest: a button\n- Drop if: nobody saves\n\n'
const REQS = '## Requirements\n\n- R1. (must) Save an item.\n\n'
const SCOPE = '## Out of scope\n\n- Sharing a saved list: a later slice.\n'

function define(prd, lane = 'light') {
  const r = makeRepo()
  r.say(GRANT)
  r.sdlc('init', 'demo', ...(lane === 'full' ? ['--full'] : []))
  r.put('specs/demo/prd.md', prd)
  r.put('specs/demo/acceptance.feature', READY_FEATURE)
  return r.sdlc('request', 'demo')
}

test('AC-1, AC-2: a light PRD with only Intent, Requirements and Out of scope passes Define, naming what it left out', () => {
  const { status, out } = define(`${INTENT}${REQS}${SCOPE}`)
  assert.equal(status, 0, out)
  assert.match(out, /Define passed on checks/)
  assert.match(out, /WARNING: prd.md has no "## Problem" section/)
  assert.match(out, /WARNING: prd.md has no "## Outcome metric" section/)
})

test('AC-4: a light PRD still needs its Requirements and Out of scope', () => {
  const noScope = define(`${INTENT}${REQS}`)
  assert.notEqual(noScope.status, 0)
  assert.match(noScope.out, /prd.md has no "## Out of scope" section/)
  assert.doesNotMatch(noScope.out, /WARNING: prd.md has no "## Out of scope"/)
  const emptyReqs = define(`${INTENT}## Requirements\n\n${SCOPE}`)
  assert.notEqual(emptyReqs.status, 0)
  assert.match(emptyReqs.out, /prd.md section "## Requirements" is empty/)
})

test('AC-5: the full lane keeps every PRD section required', () => {
  const { status, out } = define(`${INTENT}${REQS}${SCOPE}`, 'full')
  assert.notEqual(status, 0)
  assert.match(out, /prd.md has no "## Problem" section/)
  assert.doesNotMatch(out, /WARNING: prd.md has no "## Problem"/)
})

test('AC-3: an open Definition of done item only warns in the light lane', () => {
  const { status, out } = define(`${INTENT}${REQS}${SCOPE}\n## Definition of done\n\n- [ ] Open questions answered or owned\n`)
  assert.equal(status, 0, out)
  assert.match(out, /WARNING: .*Open questions answered or owned/)
})

test('AC-6: a light PRD whose security need is personal data still needs the full lane', () => {
  const nfr = '## Non-functional requirements\n\n- Performance: None, because one list\n- Security and privacy: R1\n- Accessibility: None, because no screen\n- Limits and quotas: None, because one list\n\n'
  const { status, out } = define(`${INTENT}${REQS.replace('Save an item.', "Save an item; only the shopper sees their personal data.")}${nfr}${SCOPE}`)
  // Under autonomy the move only adds checks, so the script makes it; without, a person is asked (nonfunctional.test.mjs).
  assert.match(out, /Security and privacy touches personal data, so demo moves to the full lane/, out)
  // Now in the full lane, the PRD answers to every full-lane section: they refuse, not warn.
  assert.notEqual(status, 0, out)
  assert.match(out, /^- prd.md has no "## Problem" section/m)
})
