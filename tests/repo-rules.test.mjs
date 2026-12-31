// rules-as-checks: rules that were sentences and drifted, now checks. Each one is shown catching a breach.
// The rule against runtime dependencies is a lint rule (eslint.config.mjs, tests/lint-rules.test.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { makeRepo, plugin } from './helpers.mjs'

const git = (dir, ...args) => {
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' })
  return { ok: r.status === 0, status: r.status, lines: r.stdout.split('\n').filter(Boolean), err: r.stderr }
}

// House style. The write hook sees only the Write and Edit tools: a shell command or a person's editor gets past it.
const { bannedText } = JSON.parse(fs.readFileSync(path.join(plugin, '.ai-sdlc', 'config.json'), 'utf8'))
function styleBreaks(dir) {
  const r = git(dir, 'grep', '--untracked', '-nIF', ...bannedText.flatMap(t => ['-e', t]), '--', '.', ':!.ai-sdlc/config.json')
  if (r.status > 1) throw new Error(r.err)
  return r.lines
}

test('no file holds banned text', () => {
  assert.ok(bannedText.length, 'bannedText in .ai-sdlc/config.json is empty')
  assert.deepEqual(styleBreaks(plugin), [], 'Banned text (house style, bannedText in .ai-sdlc/config.json). Recast each sentence.')
})

test('banned text is caught in a new file and in a committed one, and passes once recast', () => {
  const { repo: dir } = makeRepo()
  const put = text => fs.writeFileSync(path.join(dir, 'note.txt'), text)
  put(`one ${bannedText[0]} two\n`)
  assert.match(styleBreaks(dir).join(), /^note\.txt:1:/, 'not added to git yet')
  git(dir, 'add', '.')
  git(dir, 'commit', '-m', 'note')
  assert.match(styleBreaks(dir).join(), /^note\.txt:1:/)
  put('one, two\n')
  assert.deepEqual(styleBreaks(dir), [])
})

// The changelog. Five of 50 PRs, 116, 156 and 157 among them, changed the plugin and told its users nothing.
const SHIPPED = /^(agents|commands|hooks|scripts|skills|templates)\//
function changelogProblem(files) {
  const shipped = files.find(f => SHIPPED.test(f))
  if (files.includes('CHANGELOG.md')) return files.includes('.claude-plugin/plugin.json') ? null : 'Only a release edits CHANGELOG.md, or parallel PRs conflict. Move the entry to changelog.d/<slug>.md.'
  return shipped && !files.some(f => /^changelog\.d\/.+\.md$/.test(f)) ? `${shipped} is part of the plugin, so its users need to hear of the change. Add changelog.d/<slug>.md.` : null
}

// What this branch is compared with. CI checks out only a PR's merge commit, so its first parent, main, is fetched.
function baseOf(dir, event = process.env.GITHUB_EVENT_NAME) {
  if (event !== 'pull_request') return git(dir, 'merge-base', 'HEAD', 'origin/main').lines[0]
  const main = git(dir, 'cat-file', '-p', 'HEAD').lines.find(l => l.startsWith('parent '))?.slice(7)
  const got = git(dir, 'fetch', '--quiet', '--depth=1', 'origin', main ?? 'main')
  if (!got.ok) throw new Error(`cannot fetch what this PR is compared with: ${got.err}`)
  return main
}
// Committed or not.
function changed(dir, base) {
  const diff = git(dir, 'diff', '--name-only', '--no-renames', base)
  if (!diff.ok) throw new Error(`cannot compare with ${base}: ${diff.err}`)
  return [...diff.lines, ...git(dir, 'ls-files', '--others', '--exclude-standard').lines]
}

const base = baseOf(plugin)
test('a change to the plugin has a changelog entry', { skip: !base && 'no origin/main to compare with' }, () => {
  assert.equal(changelogProblem(changed(plugin, base)), null)
})

test('a missing entry and an entry in the wrong file are caught, and pass once fixed', () => {
  // The files of PR 157.
  const pr157 = ['scripts/lib.mjs', 'tests/relay-preamble.test.mjs']
  assert.match(changelogProblem(pr157), /scripts\/lib\.mjs .*Add changelog\.d/)
  assert.equal(changelogProblem([...pr157, 'changelog.d/relay-preamble.md']), null)
  assert.match(changelogProblem([...pr157, 'CHANGELOG.md']), /Only a release/)
  assert.equal(changelogProblem(['CHANGELOG.md', '.claude-plugin/plugin.json', 'changelog.d/relay-preamble.md']), null)
  assert.equal(changelogProblem(['docs/faq.md', 'tests/ask.test.mjs']), null)
})

test('CI, which checks out one commit, sees what the PR changes and not what main gained', () => {
  const { repo } = makeRepo('pr')
  const commit = file => {
    fs.writeFileSync(path.join(repo, file), 'x\n')
    git(repo, 'add', '.')
    git(repo, 'commit', '-m', file)
  }
  commit('of-the-pr.txt')
  git(repo, 'checkout', 'main')
  commit('of-main.txt')
  git(repo, 'merge', '--no-ff', 'pr', '-m', 'merge')
  const ci = path.join(repo, 'ci')
  assert.ok(git(repo, 'clone', '--quiet', '--depth=1', '--branch', 'main', `file://${repo}`, ci).ok)
  const files = changed(ci, baseOf(ci, 'pull_request'))
  assert.ok(files.includes('of-the-pr.txt') && !files.includes('of-main.txt'), files.join())
})
