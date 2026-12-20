// A spec closes on its own once its PR is merged with its checks green (merged-closes-spec). The merged
// PR is the evidence: a person merged it, so the goal was accepted, and its checks were green, so it was
// proved good. Nobody has to type a close for finished work; a person's close stays for abandoned work.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { makeRepo, plugin } from './helpers.mjs'

// A stand-in gh that answers REST reads from a table of path prefixes, and refuses anything else.
const fakeGh = answers => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-gh-'))
  const log = path.join(bin, 'calls.jsonl')
  const table = path.join(bin, 'answers.json')
  fs.writeFileSync(table, JSON.stringify(answers))
  const script = path.join(bin, 'gh.mjs')
  fs.writeFileSync(script, `import fs from 'node:fs'
const a = process.argv.slice(2)
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(a) + '\\n')
const answers = JSON.parse(fs.readFileSync(${JSON.stringify(table)}, 'utf8'))
if (a[0] !== 'api' || a.length !== 2) { console.error('only plain REST reads here'); process.exit(1) }
const hit = Object.keys(answers).sort((x, y) => y.length - x.length).find(k => a[1].startsWith(k))
if (!hit) { console.error('gh: Not Found (HTTP 404)'); process.exit(1) }
console.log(JSON.stringify(answers[hit]))
`)
  fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\nexec node ${JSON.stringify(script)} "$@"\n`, { mode: 0o755 })
  return { env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` }, calls: () => fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [] }
}

const run = (r, gh, ...args) => {
  const out = spawnSync('node', [path.join(plugin, 'scripts', 'sdlc.mjs'), ...args], { cwd: r.repo, encoding: 'utf8', env: gh.env })
  return { status: out.status, out: `${out.stdout}${out.stderr}` }
}

const pull = (n, branch, extra = {}) => ({
  number: n, html_url: `https://github.com/acme/shop/pull/${n}`, merged_at: '2026-12-19T10:00:00Z', merged_by: { login: 'arun' },
  merge_commit_sha: 'abc1234def', head: { ref: branch, sha: `head${n}` }, base: { ref: 'main' }, ...extra,
})
const green = { total_count: 2, check_runs: [{ name: 'tests-and-golden-evals', status: 'completed', conclusion: 'success' }, { name: 'ai-sdlc/pr-body', status: 'completed', conclusion: 'success' }] }

const repoWithBug = () => {
  const r = makeRepo('bug/mug')
  r.git('remote', 'add', 'origin', 'https://github.com/acme/shop.git')
  assert.equal(r.sdlc('bug', 'mug').status, 0)
  return r
}

test('the repro: a merged PR with green checks closes its spec, with the merge as evidence', () => {
  const r = repoWithBug()
  const gh = fakeGh({
    // The list of PRs leaves out who merged; the PR itself says.
    'repos/acme/shop/pulls?state=closed&head=acme:bug%2Fmug': [pull(59, 'bug/mug', { merged_by: undefined })],
    'repos/acme/shop/pulls/59': pull(59, 'bug/mug'),
    'repos/acme/shop/commits/head59/check-runs': green,
  })
  const out = run(r, gh, 'merged')
  assert.equal(out.status, 0, out.out)
  assert.match(out.out, /mug: closed, PR #59 merged by arun on 2026-12-19 with 2 checks green/)
  const s = r.state('mug')
  assert.equal(s.closedAt, '2026-12-19T10:00:00Z', 'closed when the PR merged, not when the agent looked')
  assert.equal(s.closedReason, undefined, 'finished work, not retired work')
  assert.deepEqual(s.merged, {
    pr: 59, url: 'https://github.com/acme/shop/pull/59', mergedAt: '2026-12-19T10:00:00Z', mergedBy: 'arun', base: 'main',
    mergeSha: 'abc1234def', headSha: 'head59', checks: ['tests-and-golden-evals: success', 'ai-sdlc/pr-body: success'],
  })
  assert.ok(gh.calls().every(c => c[0] === 'api' && c.length === 2), 'reads only: no write to GitHub')
  assert.match(r.sdlc('status').out, /mug: complete, PR #59 merged/)
})

test('a failing or unfinished check keeps the spec open and says which', () => {
  const r = repoWithBug()
  const gh = fakeGh({
    'repos/acme/shop/pulls?state=closed&head=acme:bug%2Fmug': [pull(59, 'bug/mug')],
    'repos/acme/shop/commits/head59/check-runs': { total_count: 2, check_runs: [{ name: 'tests', status: 'completed', conclusion: 'failure' }, { name: 'lint', status: 'in_progress', conclusion: null }] },
  })
  const out = run(r, gh, 'merged')
  assert.match(out.out, /mug: still open, PR #59 merged but its checks were not green: tests failure, lint in_progress/)
  assert.equal(r.state('mug').closedAt, undefined)
})

test('no check at all is not proof that it is good', () => {
  const r = repoWithBug()
  const gh = fakeGh({
    'repos/acme/shop/pulls?state=closed&head=acme:bug%2Fmug': [pull(59, 'bug/mug')],
    'repos/acme/shop/commits/head59/check-runs': { total_count: 0, check_runs: [] },
    'repos/acme/shop/commits/head59/status': { state: 'pending', statuses: [] },
  })
  assert.match(run(r, gh, 'merged').out, /mug: still open, PR #59 merged but no check ran on it/)
  assert.equal(r.state('mug').closedAt, undefined)
})

test('a closed PR that was not merged, or none at all, leaves the spec open', () => {
  const r = repoWithBug()
  const closed = fakeGh({ 'repos/acme/shop/pulls?state=closed&head=acme:bug%2Fmug': [pull(59, 'bug/mug', { merged_at: null })] })
  assert.match(run(r, closed, 'merged').out, /mug: still open, no merged PR from bug\/mug/)
  const none = fakeGh({ 'repos/acme/shop/pulls?state=closed&head=acme:bug%2Fmug': [] })
  assert.match(run(r, none, 'merged').out, /mug: still open, no merged PR from bug\/mug/)
  assert.equal(r.state('mug').closedAt, undefined)
})

test('--pr names the PR when the branch changed, and it must carry the spec', () => {
  const r = repoWithBug()
  const other = fakeGh({
    'repos/acme/shop/pulls/73/files': [{ filename: 'README.md' }, { filename: 'specs/mug/state.json' }],
    'repos/acme/shop/pulls/73': pull(73, 'task/other'),
    'repos/acme/shop/commits/head73/check-runs': green,
  })
  const refused = run(r, other, 'merged', 'mug', '--pr', '73')
  assert.notEqual(refused.status, 0)
  assert.match(refused.out, /PR #73 is from task\/other and does not carry the documents in specs\/mug\//, 'a state.json another PR carried along is not the work')
  assert.equal(r.state('mug').closedAt, undefined)
  const own = fakeGh({
    'repos/acme/shop/pulls/73/files': [{ filename: 'specs/mug/bug.md' }],
    'repos/acme/shop/pulls/73': pull(73, 'task/other'),
    'repos/acme/shop/commits/head73/check-runs': green,
  })
  assert.match(run(r, own, 'merged', 'mug', '--pr', '73').out, /mug: closed, PR #73 merged/)
  assert.equal(r.state('mug').merged.pr, 73)
})

test('a PR merged into a branch that is not protected is not a release of the work', () => {
  const r = repoWithBug()
  const gh = fakeGh({
    'repos/acme/shop/pulls?state=closed&head=acme:bug%2Fmug': [pull(59, 'bug/mug', { base: { ref: 'feature/big' } })],
    'repos/acme/shop/commits/head59/check-runs': green,
  })
  assert.match(run(r, gh, 'merged').out, /mug: still open, no merged PR from bug\/mug/)
})

test('starting new work closes the specs whose PRs merged, so nobody has to', () => {
  const r = repoWithBug()
  const gh = fakeGh({
    'repos/acme/shop/pulls?state=closed&head=acme:bug%2Fmug': [pull(59, 'bug/mug')],
    'repos/acme/shop/commits/head59/check-runs': green,
  })
  const out = run(r, gh, 'task', 'tidy')
  assert.equal(out.status, 0, out.out)
  assert.match(out.out, /mug: closed, PR #59 merged/)
  assert.equal(r.state('mug').merged.pr, 59)
})

test('a merged spec is not reopened as changed after Verify, and a person still retires abandoned work', () => {
  const r = repoWithBug()
  const gh = fakeGh({
    'repos/acme/shop/pulls?state=closed&head=acme:bug%2Fmug': [pull(59, 'bug/mug')],
    'repos/acme/shop/commits/head59/check-runs': green,
  })
  run(r, gh, 'merged')
  assert.doesNotMatch(r.sdlc('status').out, /CHANGED AFTER VERIFY/)
  assert.equal(r.sdlc('task', 'dead-end').status, 0)
  assert.match(r.say('sdlc close dead-end superseded by mug'), /closed dead-end/)
  assert.equal(r.state('dead-end').closedReason, 'superseded by mug')
})
