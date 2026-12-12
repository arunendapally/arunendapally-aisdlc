// The init-repo kit's CI (specs/repo-setup/review.md F1, F2, F4, F5, F6): a repo that takes "sdlc init-repo --ci"
// gets workflows that go green on a plain PR, and code owners GitHub can resolve.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo, plugin } from './helpers.mjs'

const kit = f => fs.readFileSync(path.join(plugin, 'templates', 'repo', '.github', f), 'utf8')
const job = (yml, name) => yml.split(/\n(?= {2}[\w-]+:\n)/).find(b => b.startsWith(`  ${name}:`)) ?? ''

test('kit F5: an edited PR body reruns the checks', () => {
  assert.match(kit('workflows/ai-sdlc-gate.yml'), /pull_request:\n\s+types: \[opened, synchronize, reopened, edited\]/)
})

test('kit F4: gitleaks and dependency-review run only on pull_request, not on a review', () => {
  const yml = kit('workflows/ai-sdlc-gate.yml')
  for (const name of ['secrets', 'dependencies']) assert.match(job(yml, name), /if: github\.event_name == 'pull_request'/, name)
})

test('kit F1 and F2: no step needs a lockfile or a script the repo may not have', () => {
  for (const f of ['workflows/ai-sdlc-gate.yml', 'workflows/test-levels.yml']) {
    const yml = kit(f)
    assert.doesNotMatch(yml, /cache: npm/, `${f}: setup-node's npm cache fails with no lockfile`)
    for (const line of yml.split('\n').filter(l => /\bnpm ci\b/.test(l))) assert.match(line, /package-lock\.json/, `${f}: ${line.trim()}`)
    for (const line of yml.split('\n').filter(l => /\bnpm run [\w:]+/.test(l))) assert.match(line, /--if-present/, `${f}: ${line.trim()}`)
  }
})

test('kit F6: init-repo --ci names the GitHub owner in CODEOWNERS, never a placeholder', () => {
  const r = makeRepo()
  r.git('remote', 'add', 'origin', 'https://github.com/acme/shop.git')
  r.sdlc('init-repo', '--ci')
  const owners = fs.readFileSync(path.join(r.repo, '.github', 'CODEOWNERS'), 'utf8')
  assert.doesNotMatch(owners, /your-org/)
  assert.match(owners, /^\*\s+@acme$/m)
})

test('kit F6: with no GitHub remote, init-repo --ci says the owners are placeholders', () => {
  const r = makeRepo()
  assert.match(r.sdlc('init-repo', '--ci').out, /CODEOWNERS names placeholder/)
})
