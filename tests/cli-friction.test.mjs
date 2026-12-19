// cli-friction: Scrum/SAFe critic items 3, 4 and 5 (https://claude.ai/artifact/NkNmCu6pRRUY4eXJcpJjYq).
// A short help, "advance" after a request that already moved the work, and PR size against a stale base.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { makeRepo, plugin } from './helpers.mjs'

test('item 3: sdlc help shows the few commands a person needs; help all shows the rest', () => {
  const r = makeRepo()
  const short = r.sdlc('help')
  assert.equal(short.status, 0, short.out)
  for (const c of ['worktree', 'status', 'gate', 'request', 'ship', 'cleanup']) assert.match(short.out, new RegExp(`\\b${c}\\b`))
  assert.doesNotMatch(short.out, /\bpackets\b/)
  assert.match(short.out, /sdlc help all/)
  const all = r.sdlc('help', 'all')
  assert.equal(all.status, 0)
  assert.match(all.out, /\bpackets\b/)
  // No command at all is the short help too, not a wall of 40 names.
  assert.doesNotMatch(r.sdlc().out, /\bpackets\b/)
})

test('item 4: advance after a request that already moved the work is not a failure', () => {
  const r = makeRepo()
  r.config({ gateCommand: 'node -e "console.log(\'1 passing\')"' })
  r.sdlc('task', 'tidy')
  r.put('specs/tidy/task.md', '## Change\n\nREADME.md: a typo\n\n## Why\n\nIt read wrong\n\n## Behaviour change\n\nNone, because only docs\n')
  r.sdlc('gate', 'tidy')
  assert.match(r.sdlc('request', 'tidy').out, /now at Verify/)
  const out = r.sdlc('advance', 'tidy')
  assert.equal(out.status, 0, out.out)
  assert.match(out.out, /already at Verify/)
  assert.doesNotMatch(out.out, /not approved/)
  for (const doc of ['bug', 'task', 'hotfix']) {
    assert.doesNotMatch(fs.readFileSync(path.join(plugin, 'commands', `${doc}.md`), 'utf8'), /\band `?advance`?\b/, `commands/${doc}.md`)
  }
})

test('item 5: the gate measures the PR against the remote base as it is now', () => {
  const r = makeRepo()
  const remote = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'remote-')), 'shop.git')
  execFileSync('git', ['init', '--bare', '-q', remote])
  r.git('remote', 'add', 'origin', remote)
  r.git('push', '-q', 'origin', 'main')
  r.git('fetch', '-q', 'origin')
  r.config({ gateCommand: 'node -e "console.log(\'1 passing\')"' })
  r.sdlc('task', 'tidy')
  // Someone merges 30 lines to main on the remote; this branch then picks them up.
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'other-'))
  execFileSync('git', ['clone', '-q', '-b', 'main', remote, other])
  fs.writeFileSync(path.join(other, 'lib.js'), Array.from({ length: 30 }, (_, i) => `const a${i} = ${i}`).join('\n') + '\n')
  execFileSync('git', ['add', 'lib.js'], { cwd: other })
  execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@x', 'commit', '-qm', 'lib'], { cwd: other })
  execFileSync('git', ['push', '-q', 'origin', 'main'], { cwd: other })
  r.git('pull', '-q', '--no-rebase', remote, 'main')
  assert.match(r.sdlc('gate', 'tidy').out, /PR size: 0 of/, 'the 30 lines already on main are not this PR\'s')
})
