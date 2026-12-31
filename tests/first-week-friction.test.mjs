// What a developer new to the plugin trips over in the first week (bug first-week-friction): worktrees
// that git status shows as untracked, a kit that init-repo leaves uncommitted without saying so, ADR
// numbers and "autonomy" in the CLI's everyday lines, and a PR body of empty headings.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { githubOrigin, makeRepo, plugin, READY_PRD, READY_FEATURE } from './helpers.mjs'

test('a worktree under .claude/worktrees never shows in the main checkout\'s git status', () => {
  const r = makeRepo()
  r.git('checkout', '-q', 'main')
  assert.equal(r.sdlc('worktree', 'bug', 'fix-total').status, 0)
  assert.doesNotMatch(r.git('status', '--short'), /\.claude/, 'git add -A would commit the worktree as an embedded repo')
  r.sdlc('worktree', 'task', 'second')
  const exclude = fs.readFileSync(path.join(r.repo, '.git', 'info', 'exclude'), 'utf8')
  assert.equal(exclude.split('\n').filter(l => l === '/.claude/worktrees/').length, 1, 'added once')
})

test('init-repo says to commit the kit before the first worktree', () => {
  const r = makeRepo()
  r.git('checkout', '-q', 'main')
  const out = r.sdlc('init-repo').out
  assert.match(out, /Commit these files/)
})

test('everyday CLI lines speak plainly: no ADR numbers, no "autonomy" when nobody granted any', () => {
  const r = makeRepo()
  r.config({ gateOwners: { 1: [], 3: [] } })
  r.sdlc('init', 'demo')
  r.put('specs/demo/prd.md', '## Intent\n\n- Change: shoppers can save\n- Smallest: a button\n- Drop if: nobody saves\n\n' + READY_PRD)
  r.put('specs/demo/acceptance.feature', READY_FEATURE)
  const out = r.sdlc('request', 'demo').out
  assert.match(out, /passed on checks \(a person decides at the PR review\)/)
  assert.doesNotMatch(out, /autonomy|ADR-/)
  const status = r.sdlc('status').out
  assert.doesNotMatch(status, /ADR-|autonomy/i)
})

test('sdlc pr marks an empty section in the PR body and names it, so a reviewer never gets bare headings', () => {
  const r = makeRepo('bug/mug')
  const remote = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'remote-')), 'acme', 'shop.git')
  fs.mkdirSync(remote, { recursive: true })
  execFileSync('git', ['init', '--bare', '-q', remote])
  githubOrigin(r.git, remote)
  r.sdlc('bug', 'mug')
  r.put('specs/mug/bug.md', '## Repro\n\nTest: t\n\n## Root cause\n\n<!-- why -->\n\n## Fix\n\nMark every saved row sold out.\n')
  r.git('add', '.')
  r.git('commit', '-qm', 'fix')
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-gh-'))
  const body = path.join(bin, 'body.md')
  fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\nfor a in "$@"; do case "$a" in body=@*) cp "\${a#body=@}" ${JSON.stringify(body)};; esac; done\ncase "$2" in */pulls) echo 7; echo https://github.com/acme/shop/pull/7;; esac\n`, { mode: 0o755 })
  const out = spawnSync('node', [path.join(plugin, 'scripts', 'sdlc.mjs'), 'pr', 'mug'], { cwd: r.repo, encoding: 'utf8', env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` } })
  assert.equal(out.status, 0, out.stderr + out.stdout)
  assert.match(out.stdout, /Not filled in: ## Root cause/)
  assert.match(fs.readFileSync(body, 'utf8'), /## Root cause\n\n_Not filled in\._/)
})
