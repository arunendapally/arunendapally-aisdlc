// pr-title: sdlc pr gives a short title (review problem 12, critic item 7) and keeps the one-line markers
// written above the first heading, such as a project's attribution lines (critic item 6).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { githubOrigin, makeRepo, plugin } from './helpers.mjs'

// A stand-in gh that records each call and copies the body file it is sent.
const fakeGh = () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-gh-'))
  const log = path.join(bin, 'calls.jsonl')
  const script = path.join(bin, 'gh.mjs')
  fs.writeFileSync(script, `import fs from 'node:fs'
const a = process.argv.slice(2)
const body = a.find(x => x.startsWith('body=@'))
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ a, body: body ? fs.readFileSync(body.slice(6), 'utf8') : null }) + '\\n')
if (/^repos\\/[^/]+\\/[^/]+\\/pulls$/.test(a[1])) console.log('7\\nhttps://github.com/acme/shop/pull/7')
`)
  fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\nexec node ${JSON.stringify(script)} "$@"\n`, { mode: 0o755 })
  return { env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` }, calls: () => fs.readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l)) }
}

function openPr(doc) {
  const r = makeRepo('bug/mug')
  const remote = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'remote-')), 'acme', 'shop.git')
  fs.mkdirSync(remote, { recursive: true })
  execFileSync('git', ['init', '--bare', '-q', remote])
  githubOrigin(r.git, remote)
  r.sdlc('bug', 'mug')
  r.put('specs/mug/bug.md', doc)
  r.git('add', '.')
  r.git('commit', '-qm', 'fix')
  const gh = fakeGh()
  const out = spawnSync('node', [path.join(plugin, 'scripts', 'sdlc.mjs'), 'pr', 'mug'], { cwd: r.repo, encoding: 'utf8', env: gh.env })
  assert.equal(out.status, 0, out.stderr + out.stdout)
  const open = gh.calls().find(c => c.a[1] === 'repos/acme/shop/pulls')
  return { title: open.a.find(x => x.startsWith('title=')).slice(6), body: open.body }
}

const LONG = 'scripts/lib.mjs: `branchNames` in the config (default `feature/{ticket}-{slug}`, `bugfix/...`, `chore/...`, `hotfix/...`; a repo overrides per lane) and `branchName()`, which drops the separator of a missing ticket.'

test('a PR title is the first sentence of the Fix, cut to a short line at a word', () => {
  const { title } = openPr(`## Repro\n\nTest: t\n\n## Fix\n\n${LONG}\n`)
  assert.ok(title.length <= 72, `${title.length} characters: ${title}`)
  assert.match(title, /^mug: scripts\/lib\.mjs: `branchNames` in the config/)
  assert.match(title, /\S…$/, 'cut at a word, marked as cut')
  const short = openPr('## Repro\n\nTest: t\n\n## Fix\n\nMark every saved row sold out. Then the list refreshes in one go.\n')
  assert.equal(short.title, 'mug: Mark every saved row sold out')
})

test('one-line markers above the first heading reach the PR body; the template guidance does not', () => {
  const attribution = '<!-- claude-projects-attribution: {"github_login":"arun"} -->\n_Requested by **Arun** · [project thread](https://claude.ai/x)_\n'
  const guidance = '<!-- Bug lane. Owner: builder agent.\n     One file from start to merge. -->\n'
  const { body } = openPr(`${guidance}${attribution}\n## Repro\n\nTest: t\n\n## Fix\n\nMark it.\n`)
  assert.ok(body.startsWith(attribution), body)
  assert.doesNotMatch(body, /Bug lane\. Owner/)
  assert.match(body, /## Fix\n\nMark it\./)
})
