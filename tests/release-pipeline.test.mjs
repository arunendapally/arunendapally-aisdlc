// The pipeline (ADR-0012): a green PR merges by itself, a failure or a change to the checks stops it, and a
// version is published only with passing agent evals.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { plugin } from './helpers.mjs'
import { closes, decide, releaseProblem, EXPECTED } from '../.github/scripts/pipeline.mjs'

const REPO = 'acme/shop'
const green = () => EXPECTED.map((name, id) => ({ id, name, status: 'completed', conclusion: 'success' }))
const given = (over = {}) => ({ repo: REPO, runs: green(), files: ['scripts/lib.mjs'], behindBy: 0, pr: { draft: false, head: { repo: { full_name: REPO } } }, ...over })
const readJson = file => JSON.parse(fs.readFileSync(path.join(plugin, file), 'utf8'))

test('a PR with every check green, up to date with main, merges', () => {
  assert.equal(decide(given()).merge, true)
})

test('a check that failed, is running or never ran keeps the PR open', () => {
  const change = (name, conclusion) => green().map(r => (r.name === name ? { ...r, conclusion } : r))
  assert.match(decide(given({ runs: change('pr-size', 'failure') })).why, /not green: pr-size/)
  assert.match(decide(given({ runs: change('secrets', null) })).why, /not green: secrets/)
  assert.match(decide(given({ runs: green().slice(1) })).why, /not green: tests-and-golden-evals/)
  assert.match(decide(given({ runs: [...green(), { id: 99, name: 'CodeQL', conclusion: 'failure' }] })).why, /CodeQL/)
  assert.match(decide(given({ runs: [...change('secrets', 'failure'), { id: 99, name: 'secrets', conclusion: 'skipped' }] })).why, /secrets/, 'a skipped rerun does not hide a failure')
  assert.equal(decide(given({ runs: [...green(), { id: 99, name: 'secrets', conclusion: 'skipped' }] })).merge, true)
  assert.equal(decide(given({ runs: [{ id: 99, name: 'pr-body', conclusion: 'success' }, ...change('pr-body', 'failure')] })).merge, true, 'the newest run of a check counts')
})

test('a draft, a fork, a branch behind main and a change to the checks are left for someone', () => {
  assert.ok(!decide(given({ pr: { draft: true, head: { repo: { full_name: REPO } } } })).merge)
  assert.ok(!decide(given({ pr: { draft: false, head: { repo: { full_name: 'eve/shop' } } } })).merge)
  assert.match(decide(given({ behindBy: 2 })).tell, /Merge main into the branch/)
  for (const f of ['.github/workflows/evals.yml', '.ai-sdlc/config.json', '.claude/rules/ai-sdlc.md', 'evals/agents.mjs', 'evals/agents-baseline.json', 'package.json']) assert.match(decide(given({ files: ['README.md', f], behindBy: 1 })).tell, /A person merges it/, f)
})

test('a version needs release notes and agent evals that did not get worse', () => {
  const baseline = [{ name: 'a', passed: true }, { name: 'b', passed: false }]
  const ok = { tag: 'v1.0.0', notes: '# v1.0.0', baseline, evals: [{ name: 'a', passed: true }, { name: 'b', passed: false }] }
  assert.equal(releaseProblem(ok), null)
  assert.match(releaseProblem({ ...ok, notes: '' }), /docs\/releases\/v1\.0\.0\.md is missing/)
  assert.match(releaseProblem({ ...ok, evals: null }), /agent-runs\/v1\.0\.0\.json is missing/)
  assert.match(releaseProblem({ ...ok, evals: [{ name: 'a', passed: false }] }), /did not run: a$/)
  assert.match(releaseProblem({ ...ok, evals: [] }), /did not run: a$/)
})

test('the issues a PR text says it closes, as GitHub reads it', () => {
  assert.deepEqual(closes('Closes #8, fixes #9 and resolved: #10. See #11, encloses #12, closes #8.'), ['8', '9', '10'])
  assert.deepEqual(closes('<!-- closes #1 --> `closes #2`\n```\ncloses #3\n```\ncloses #4abc'), [])
  assert.deepEqual(closes(null), [])
})

// So a release PR is red before it merges, not after. v0.13.0 was published before the pipeline existed.
test('the version in plugin.json has its notes and its agent eval run', () => {
  const tag = `v${readJson('.claude-plugin/plugin.json').version}`
  if (tag === 'v0.13.0') return
  for (const f of [`docs/releases/${tag}.md`, `evals/agent-runs/${tag}.json`]) assert.ok(fs.existsSync(path.join(plugin, f)), `${f} is missing`)
})

// A stand-in GitHub: PR 1 is behind main, 2 is green, 3 is red, 4 is behind too. PRs 5 and 6 are green, but 5's
// branch got a new commit after the merge and an open PR builds on 6's.
test('merge: one pass merges the green PRs at their judged commit, closes the issues it names, deletes a merged branch nobody needs and tells only the first PR in line to catch up', async () => {
  const calls = []
  let refuse = false
  const comments = { 1: [], 4: [] }
  const server = http.createServer((req, res) => {
    let body = ''
    req.on('data', d => { body += d }).on('end', () => {
      const route = req.url.replace(`/repos/${REPO}/`, '').replace(/\?.*/, '')
      if (req.method !== 'GET') calls.push([req.method, route, body && JSON.parse(body)])
      const n = route.match(/\d+/)?.[0]
      const pr = i => ({ number: i, draft: false, body: i === 2 ? 'Closes #8, closes #9, closes #3.' : null, base: { ref: 'main' }, head: { sha: `sha${i}`, ref: `fix/b${i}`, repo: { full_name: REPO } } })
      const answer = route === 'pulls' ? [{ ...pr(7), base: { ref: 'fix/b6' } }, ...[6, 5, 4, 3, 2, 1].map(pr)]
        : route.startsWith('commits/') ? { check_runs: n === '3' ? green().map(r => ({ ...r, conclusion: 'failure' })) : green() }
        : route.startsWith('compare/') ? { behind_by: ['1', '4'].includes(n) ? 1 : 0 }
        : route.endsWith('/files') ? [{ filename: 'src/a.js' }]
        : route.endsWith('/comments') ? (req.method === 'POST' ? comments[n].push({ ...JSON.parse(body), created_at: new Date().toISOString() }) && {} : comments[n])
        : route.startsWith('git/ref/') ? { object: { sha: n === '5' ? 'newer' : pr(Number(n)).head.sha } }
        : route.endsWith('/merge') ? { merged: true } : pr(Number(n))
      const change = ['DELETE', 'PATCH'].includes(req.method)
      if (change && refuse) res.writeHead(403).end('{"message":"no"}')
      else if (req.method === 'DELETE') res.writeHead(204).end()
      else res.end(JSON.stringify(answer))
    })
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  const run = () => new Promise(done => {
    const p = spawn('node', [path.join(plugin, '.github/scripts/pipeline.mjs'), 'merge'], { env: { ...process.env, GITHUB_TOKEN: 'x', GITHUB_REPOSITORY: REPO, GITHUB_API_URL: `http://127.0.0.1:${server.address().port}` } })
    let out = ''
    p.stdout.on('data', d => { out += d })
    p.stderr.on('data', d => { out += d })
    p.on('close', status => done({ status, out }))
  })
  try {
    const first = await run()
    assert.equal(first.status, 0, first.out)
    assert.deepEqual(calls.map(c => c.slice(0, 2)), [['POST', 'issues/1/comments'], ['PUT', 'pulls/2/merge'], ['PATCH', 'issues/8'], ['PATCH', 'issues/9'], ['DELETE', 'git/refs/heads/fix/b2'], ['PUT', 'pulls/5/merge'], ['PUT', 'pulls/6/merge']])
    assert.deepEqual(calls[1][2], { sha: 'sha2', merge_method: 'squash' })
    refuse = true
    const second = await run()
    assert.equal(second.status, 0, second.out)
    assert.match(second.out, /#2: issue 8 not closed[^]*#2: branch kept[^]*#5: merge/, 'a failed close or delete does not stop the line')
    assert.deepEqual([comments[1].length, comments[4].length], [1, 0], 'said once per commit, and only to the first in line')
    comments[1][0].created_at = '2026-01-01T00:00:00Z'
    await run()
    assert.deepEqual([comments[1].length, comments[4].length], [1, 1], 'an idle PR loses its place after an hour')
  } finally {
    server.close()
  }
})
