// What was left of the friction report (issue #89): a down migration taken for a destructive change, and an outcome
// with no data yet that could only be closed with a made-up verdict.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'
import { destructiveMigrations } from '../scripts/lib.mjs'

test('#89: the down migration of an additive change is not destructive; an up migration that drops is', () => {
  const r = makeRepo()
  const drop = 'ALTER TABLE users DROP COLUMN core;\n'
  for (const f of ['drizzle/down/0020_core.sql', 'migrations/0020_core.down.sql', 'migrations/0021_core_down.sql', 'migrations/0022/down.sql']) r.put(f, drop)
  r.put('drizzle/0020_core.sql', 'ALTER TABLE users ADD COLUMN core boolean;\n')
  assert.deepEqual(destructiveMigrations(r.repo), [])
  for (const f of ['drizzle/0021_old.sql', 'migrations/0023_shutdown.sql', 'migrations/0024/up.sql']) r.put(f, drop)
  assert.deepEqual(destructiveMigrations(r.repo).sort(), ['drizzle/0021_old.sql', 'migrations/0023_shutdown.sql', 'migrations/0024/up.sql'])
})

test('#89: an outcome that cannot be read yet gets a new date, with the reason kept', () => {
  const r = makeRepo()
  const past = new Date(Date.now() - 864e5).toISOString()
  r.sdlc('init', 'demo')
  r.setState('demo', { closedAt: past, outcome: { metric: 'saves per shopper', owner: 'Priya', due: past, status: 'open', openedAt: past } })
  assert.match(r.sdlc('status').out, /OUTCOME OVERDUE/)
  const day = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10)
  for (const bad of [[], [day], ['soon', 'no data'], ['2020-01-01', 'no data']]) assert.equal(r.sdlc('outcome', 'demo', 'extend', ...bad).status, 1, bad.join(' '))
  assert.equal(r.sdlc('outcome', 'demo', 'extend', day, 'nobody', 'has', 'used', 'it', 'yet').status, 0)
  assert.match(r.sdlc('status').out, new RegExp(`OUTCOME DUE ${day} \\(Priya\\)`))
  const { extended, status } = r.state('demo').outcome
  assert.deepEqual([status, extended[0].from, extended[0].why], ['open', past, 'nobody has used it yet'])
})
