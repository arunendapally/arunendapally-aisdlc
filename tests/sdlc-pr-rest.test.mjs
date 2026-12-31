// sdlc pr opens the PR through the GitHub REST API, which cloud and project sessions allow, instead of
// gh pr and gh label, which use GraphQL (bug sdlc-pr-rest).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { githubOrigin, makeRepo, plugin } from './helpers.mjs'

// A stand-in gh that records each call and answers the REST calls sdlc pr makes. gh pr refuses, as in a cloud session.
const fakeGh = () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-gh-'))
  const log = path.join(bin, 'calls.jsonl')
  const script = path.join(bin, 'gh.mjs')
  fs.writeFileSync(script, `import fs from 'node:fs'
const a = process.argv.slice(2)
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(a) + '\\n')
if (a[0] !== 'api') { console.error('GraphQL is refused here'); process.exit(1) }
if (/^repos\\/[^/]+\\/[^/]+\\/pulls$/.test(a[1])) console.log('7\\nhttps://github.com/acme/shop/pull/7')
if (/^repos\\/[^/]+\\/[^/]+\\/issues\\/\\d+$/.test(a[1])) console.log(JSON.stringify({ title: 'Mug shows in stock', url: 'https://github.com/acme/shop/issues/12' }))
`)
  fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\nexec node ${JSON.stringify(script)} "$@"\n`, { mode: 0o755 })
  return { env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` }, calls: () => fs.readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l)) }
}

test('sdlc pr opens the PR, and labels it, with REST calls only', () => {
  const r = makeRepo('bug/mug')
  // A bare remote whose path ends in owner/repo, as a GitHub or proxy URL does.
  const remote = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'remote-')), 'acme', 'shop.git')
  fs.mkdirSync(remote, { recursive: true })
  execFileSync('git', ['init', '--bare', '-q', remote])
  githubOrigin(r.git, remote)
  assert.equal(r.sdlc('bug', 'mug').status, 0)
  r.put('specs/mug/bug.md', '## Repro\n\nTest: t\n\n## Fix\n\nMark every saved row sold out in one update.\n')
  r.git('add', '.')
  r.git('commit', '-qm', 'fix')
  const gh = fakeGh()
  const out = spawnSync('node', [path.join(plugin, 'scripts', 'sdlc.mjs'), 'pr', 'mug'], { cwd: r.repo, encoding: 'utf8', env: gh.env })
  assert.equal(out.status, 0, out.stderr + out.stdout)
  assert.match(out.stdout, /https:\/\/github.com\/acme\/shop\/pull\/7/)
  const calls = gh.calls()
  assert.ok(calls.every(c => c[0] === 'api'), 'no gh pr or gh label')
  const open = calls.find(c => c[1] === 'repos/acme/shop/pulls')
  assert.ok(open.includes('head=bug/mug') && open.includes('base=main'))
  assert.ok(open.includes('title=mug: Mark every saved row sold out in one update'), 'a bug PR takes its title from the Fix')
  assert.ok(calls.some(c => c[1] === 'repos/acme/shop/issues/7/labels' && c.includes('labels[]=lane:light')))
  // two-lanes AC-4: the lane and the kind are labels.
  assert.ok(calls.some(c => c[1] === 'repos/acme/shop/issues/7/labels' && c.includes('labels[]=kind:bug')), 'the kind is a label of its own')
  assert.match(execFileSync('git', ['--git-dir', remote, 'branch'], { encoding: 'utf8' }), /bug\/mug/, 'the branch was pushed')
})

test('sdlc bug --issue reads the issue through REST', () => {
  const r = makeRepo('bug/mug')
  r.git('remote', 'add', 'origin', 'https://github.com/acme/shop.git')
  const gh = fakeGh()
  const out = spawnSync('node', [path.join(plugin, 'scripts', 'sdlc.mjs'), 'bug', 'mug', '--issue', '12'], { cwd: r.repo, encoding: 'utf8', env: gh.env })
  assert.equal(out.status, 0, out.stderr + out.stdout)
  assert.deepEqual(gh.calls()[0].slice(0, 2), ['api', 'repos/acme/shop/issues/12'])
  assert.match(fs.readFileSync(path.join(r.repo, 'specs', 'mug', 'bug.md'), 'utf8'), /Report: https:\/\/github.com\/acme\/shop\/issues\/12 \(Mug shows in stock\)/)
})
