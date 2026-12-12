// /doctor item 4, its edge: outside an ai-sdlc repo only reads skip the guardrail-command guard. A write can
// still reach another repo's feature state.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo } from './helpers.mjs'

test('doctor 4: from a repo with no feature, a write to state.json is still refused', () => {
  const r = makeRepo()
  fs.rmSync(path.join(r.repo, '.ai-sdlc'), { recursive: true })
  assert.equal(r.bash('echo {} > ../other/specs/demo/state.json'), 'deny')
  assert.equal(r.bash('cp x.json ../other/specs/demo/state.json'), 'deny')
  assert.equal(r.bash('find ../other -name state.json -delete'), 'deny')
  assert.equal(r.bash('cat ../other/specs/demo/state.json'), 'allow')
})
