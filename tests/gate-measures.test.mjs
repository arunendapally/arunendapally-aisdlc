// What the gates measure: the code a run was made on (B-2), the base a proof failed on (B-4), the tests that
// passed (B-8), the files git lists (B-9) and what counts as code (B-11, issue #133; issue #89, item 3).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo } from './helpers.mjs'
import { changedFiles, codeTree, destructiveMigrations, git, passingCount } from '../scripts/lib.mjs'
import { judgeProof, proofProblems, riskTier } from '../scripts/loop.mjs'
import { check } from '../scripts/knowledge.mjs'

const commit = r => { r.git('add', '-A'); r.git('commit', '-q', '-m', 'work') }

test('B-2: the code id follows content, not whether it is staged or committed', () => {
  const r = makeRepo()
  r.put('src/old.cjs', '1\n')
  commit(r)
  const before = codeTree(r.repo)
  r.put('src/a b.cjs', 'one\n')
  r.put('src/é.cjs', 'two\n')
  fs.symlinkSync('nowhere', path.join(r.repo, 'link'))
  fs.rmSync(path.join(r.repo, 'src/old.cjs'))
  const id = codeTree(r.repo)
  assert.notEqual(id, before)
  r.git('add', 'src/a b.cjs')
  assert.equal(codeTree(r.repo), id, 'staged')
  commit(r)
  assert.equal(codeTree(r.repo), id, 'committed')
  r.put('specs/demo/bug.md', 'words\n')
  assert.equal(codeTree(r.repo), id, 'a spec edit')
  r.put('src/é.cjs', 'three\n')
  assert.notEqual(codeTree(r.repo), id, 'an edit')
})

test('B-2: a request counts a gate run only for the code it ran on', () => {
  const r = makeRepo()
  r.config({ gateCommand: 'echo 12 passing' })
  r.sdlc('bug', 'demo')
  r.put('src/a.cjs', '1\n')
  r.sdlc('gate', 'demo')
  const stale = /the code is not what the full gate passed on.*Run: sdlc gate demo/
  commit(r)
  assert.equal(r.sdlc('request', 'demo').status, 0, 'the same content, committed')
  r.sdlc('gate', 'demo')
  r.put('src/a.cjs', '2\n')
  assert.match(r.sdlc('request', 'demo').out, stale)
})

// A light feature whose test passes on the base code too, so it proves nothing about the change.
const USELESS = "require('node:test').test('demo AC-1 total', () => require('node:assert').equal(require('../src/total.cjs')(), 2))\n"
const useless = proofCommand => {
  const r = makeRepo()
  r.git('checkout', '-q', 'main')
  r.put('src/total.cjs', 'module.exports = () => 2\n')
  r.put('.gitignore', '.venv/\n')
  r.config({ proofCommand })
  commit(r)
  r.git('checkout', '-q', 'feature/demo')
  r.git('merge', '-q', 'main')
  r.sdlc('init', 'demo')
  r.put('specs/demo/acceptance.feature', 'Feature: F\n  As a user\n  I want x\n  So that y\n\n  @R1 @AC-1 @unit\n  Scenario: S\n    Given a\n    When b\n    Then c\n')
  r.put('tests/demo.test.cjs', USELESS)
  return r
}

test('B-4: the proof runs against the merge base, whatever base is asked for', () => {
  const r = useless('node --test {files}')
  assert.match(r.sdlc('proof', 'demo').out, /AC-1: the run passed against the base code/)
  const out = r.sdlc('proof', 'demo', '--base', r.git('rev-list', '--max-parents=0', 'HEAD'))
  assert.notEqual(out.status, 0)
  assert.match(out.out, /not the commit this branch started from/)
  assert.equal(r.state('demo').proof.ok, false)
  // Nor may a second file that fails there vouch for it at Verify.
  r.put('src/new.cjs', '')
  r.put('tests/red.test.cjs', "require('../src/new.cjs')\n")
  assert.equal(r.sdlc('proof', 'demo', '--files', 'tests/demo.test.cjs,tests/red.test.cjs').status, 0)
  assert.match(proofProblems(r.repo, r.state('demo'), '').problems.join(), /ran with --files, which proves no criterion/)
})

test('B-4: a runner git ignores is shared with the base, and one that does not start is not a failed test', () => {
  const r = useless('.venv/bin/runner {files}')
  r.put('.venv/bin/runner', '#!/bin/sh\nexec node "$(dirname "$0")/../lib.cjs" "$@"\n')
  r.put('.venv/lib.cjs', "process.exit(require('child_process').spawnSync('node', ['--test', ...process.argv.slice(2)]).status)\n")
  fs.chmodSync(path.join(r.repo, '.venv/bin/runner'), 0o755)
  assert.match(r.sdlc('proof', 'demo').out, /AC-1: the run passed against the base code/)
  assert.ok(fs.existsSync(path.join(r.repo, '.venv/lib.cjs')), 'the shared folder is still here')
  assert.match(judgeProof(['AC-1'], { status: 127, output: 'sh: 1: runner: not found', unstarted: true })[0].why, /did not start/)
})

test('B-4: a runner in a folder this branch adds comes without the code beside it, its environment untouched (R2-3, R2-4)', () => {
  const r = useless('svc/.venv/bin/runner {files}')
  r.put('svc/.venv/bin/runner', `#!/bin/sh\n[ "$PYTHONPATH" = "${process.env.PYTHONPATH ?? ''}" ] && exec node "$@"\n`)
  fs.chmodSync(path.join(r.repo, 'svc/.venv/bin/runner'), 0o755)
  r.put('svc/total.cjs', 'module.exports = () => 2\n')
  r.put('tests/demo.test.cjs', USELESS.replace('src', 'svc'))
  assert.match(r.sdlc('proof', 'demo').out, /Proof passed .*AC-1 failed on the base code/)
})

test('B-8: runs are added up in any order; other lines of one run are not', () => {
  const net = n => `Passed!  - Failed:     0, Passed: ${String(n).padStart(5)}, Skipped:     0, Total: ${n} - A.dll (net8.0)\n`
  const vitest = (n, at = '') => `${at} Test Files  2 passed (2)\n${at}      Tests  ${n} passed (${n})\n`
  const jest = (n, also = '') => `Test Suites: 2 passed, 2 total\nTests:       ${also}${n} passed, ${n} total\nSnapshots:   3 passed, 3 total\n`
  for (const [out, count] of [
    [net(40) + net(3), 43], [net(3) + net(40), 43], [vitest(12) + vitest(5), 17], [jest(12) + jest(5), 17],
    [jest(10) + jest(6, '1 skipped, 1 todo, '), 16], [jest(10, '1 todo, ') + jest(6), 16], [jest(10) + jest(5, '1 failed, '), 15],
    [vitest(12, '@acme/web:test:') + vitest(5, '@acme/api:test:'), 17],
    ['test result: ok. 12 passed; 0 failed\n\n   Doc-tests x\n\ntest result: ok. 0 passed; 0 failed\n', 12],
    ['✔ lets 3 passed items through (1ms)\n✔ may pass 9 times\nℹ tests 2\nℹ pass 2\n', 2],
    ['===== 1 failed, 11 passed in 0.10s =====\n', 11], ['  12 passing (30ms)\n', 12], ['no tests here\n', 0],
  ]) assert.equal(passingCount(out), count, out)
  assert.equal(passingCount('ok 1\nok 2\nok 3\n', 'ok (\\d+)'), 3, 'a pattern of the repo keeps its last match')
})

test('B-8: a green run that prints more than 1 MB is green', () => {
  const r = makeRepo()
  r.put('gate.cjs', "console.log(('  ok a test name'.padEnd(99, '.') + '\\n').repeat(15000) + '15000 passing')\n")
  r.config({ gateCommand: 'node gate.cjs' })
  r.sdlc('bug', 'demo')
  assert.match(r.sdlc('gate', 'demo').out, /Gate green: 15000 passing/)
})

test('B-9: names, links and nested worktrees of any kind neither crash the gate and review nor hide', () => {
  const r = makeRepo()
  r.put('src/moved.cjs', 'one\ntwo\nthree\nfour\n')
  r.put('db/migrations/002_añadir.sql', 'DROP TABLE users;\n')
  commit(r)
  r.git('branch', '-f', 'main')
  r.config({ gateCommand: 'echo 1 passing' })
  r.sdlc('bug', 'demo')
  r.put('src/auth/x', '')
  r.git('mv', 'src/moved.cjs', 'src/auth/moved.cjs')
  r.put('db/migrations/003_añadir.sql', 'DROP TABLE orders;\n')
  commit(r)
  r.put('docs/résumé "v2".md', 'one\ntwo')
  r.git('worktree', 'add', '-q', '-b', 'other', path.join(r.repo, '.claude', 'worktrees', 'agent-1'))
  fs.symlinkSync('nowhere', path.join(r.repo, 'dangling'))
  fs.mkdirSync(path.join(r.repo, 'tests'))
  fs.symlinkSync('../src', path.join(r.repo, 'tests', 'folder.test.cjs'))
  for (const cmd of ['gate', 'review', 'tests']) assert.doesNotMatch(r.sdlc(cmd, 'demo').out, /\n\s+at /, cmd)
  const files = Object.fromEntries(changedFiles(r.repo).map(f => [f.file, f.lines]))
  assert.equal(files['docs/résumé "v2".md'], 2)
  assert.equal(files['src/auth/moved.cjs'], 0, 'a moved file goes by its new name')
  assert.ok(!Object.keys(files).some(f => f.startsWith('.claude/')), 'another worktree is not this change')
  assert.deepEqual(destructiveMigrations(r.repo), ['db/migrations/003_añadir.sql'])
})

test('B-9: a file list over 1 MB is read, not taken for an empty one', () => {
  const r = makeRepo()
  const blob = r.git('rev-parse', 'HEAD:README.md')
  const input = Array.from({ length: 5000 }, (_, i) => `100644 ${blob}\t${'p'.repeat(100)}/${'q'.repeat(100)}/${i}.ts\n`).join('')
  execFileSync('git', ['update-index', '--index-info'], { cwd: r.repo, input })
  assert.equal(git('ls-files', r.repo).split('\n').filter(f => f.endsWith('.ts')).length, 5000)
})

test('B-11: a picture is a document; code beside it, or a high-risk path, still counts', () => {
  const r = makeRepo()
  const tier = (...files) => riskTier(r.repo, files).tier
  assert.equal(tier('README.md', 'images/flow.svg', 'shot.PNG'), 'low')
  assert.equal(tier('images/flow.svg', 'src/a.cjs'), 'medium')
  assert.equal(tier('infra/flow.svg'), 'high')
})

test('issue #89: a knowledge page may be a guide, the type the folder\'s own README uses', () => {
  const r = makeRepo()
  r.put('knowledge/start.md', '---\ntype: guide\ntitle: Start\ndescription: d\nsources:\n  - resource: README.md\nverified_commit: abc1234\nconfidence: Established\n---\n')
  assert.ok(!check(r.repo).invalid.some(p => /type/.test(p)))
})
