// run-tokens: sdlc metrics and sdlc ship show the tokens a piece of work used, from Claude Code's own
// session records. Each test writes its own records folder, so nothing is read from the machine it runs on.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { makeRepo, plugin } from './helpers.mjs'

const CLI = path.join(plugin, 'scripts', 'sdlc.mjs')
const made = []
const temp = name => { const d = fs.mkdtempSync(path.join(os.tmpdir(), name)); made.push(d); return d }
after(() => made.forEach(d => fs.rmSync(d, { recursive: true, force: true })))

const minutesAgo = n => new Date(Date.now() - n * 6e4).toISOString()
let ids = 0
// One line of a session record: an answer with 10 new input (4 + 6 written to the cache), 100 cached, 1 output.
const answer = (over = {}) => JSON.stringify({
  type: 'assistant', uuid: `u${++ids}`, sessionId: 's1', gitBranch: 'feature/demo', timestamp: minutesAgo(30), ...over,
  message: { id: over.id ?? `m${++ids}`, content: over.content ?? [], usage: { input_tokens: 4, cache_creation_input_tokens: 6, cache_read_input_tokens: 100, output_tokens: 1 } },
})
const said = (n, content) => JSON.stringify({ type: 'user', sessionId: 's1', timestamp: minutesAgo(n), message: { content } })
const asked = n => said(n, 'please do this')
const toolResult = n => said(n, [{ type: 'tool_result', content: 'ok' }])
const records = files => {
  const home = temp('tokens-home-')
  for (const [f, lines] of Object.entries(files)) {
    const full = path.join(home, 'projects', '-code-shop', f)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, lines.join('\n') + '\n')
  }
  return home
}
const run = (cwd, home, args, env = {}) => {
  const r = spawnSync('node', [CLI, ...args], { cwd, encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: home, ...env } })
  return { status: r.status, out: r.stdout + r.stderr }
}
const work = change => {
  const r = makeRepo()
  made.push(r.repo)
  r.sdlc('init', 'demo')
  r.setState('demo', { createdAt: minutesAgo(60), ...change })
  return r
}

test('AC-1 the session and its helper agents are added up, each answer once', () => {
  const r = work()
  const home = records({
    's1.jsonl': [answer({ id: 'a' }), answer({ id: 'a' }), answer({ gitBranch: 'main' }), 'not json "usage"', ''],
    's1/subagents/agent-1.jsonl': [answer({ gitBranch: 'HEAD', isSidechain: true })],
  })
  assert.match(run(r.repo, home, ['metrics', 'demo']).out, /tokens 30 new input, 300 read from cache, 3 output \(1 session on this machine\)/)
})

test('AC-1 a session that ran the CLI for the work from another folder counts', () => {
  const r = work()
  const ran = command => [{ type: 'tool_use', name: 'Bash', input: { command } }]
  const home = records({
    's2.jsonl': [answer({ sessionId: 's2', gitBranch: '', content: ran('cd shop && node x/sdlc.mjs gate demo') })],
    's3.jsonl': [answer({ sessionId: 's3', gitBranch: '', content: ran('cd shop && node x/sdlc.mjs gate demo-two') })],
  })
  assert.match(run(r.repo, home, ['metrics', 'demo']).out, /tokens 10 new input, 100 read from cache, 1 output/)
})

test('AC-2 whole turns that did the work count; the turns before and after, and another branch, do not', () => {
  const r = work({ closedAt: minutesAgo(10) })
  const home = records({
    's1.jsonl': [
      asked(90), answer({ timestamp: minutesAgo(85) }),
      asked(65), answer({ timestamp: minutesAgo(62), gitBranch: 'main' }), toolResult(61), answer(),
      asked(20), answer({ timestamp: minutesAgo(15) }), toolResult(9), answer({ timestamp: minutesAgo(8) }),
      asked(6), answer({ timestamp: minutesAgo(5) }),
    ],
    's2.jsonl': [answer({ sessionId: 's2', gitBranch: 'feature/other' })],
  })
  assert.match(run(r.repo, home, ['metrics', 'demo']).out, /tokens 40 new input, 400 read from cache, 4 output \(1 session/)
})

test('AC-2 a session that only names the work, or did it before it was opened, is left out', () => {
  const r = work()
  const elsewhere = (n, command) => answer({ sessionId: `n${n}`, gitBranch: 'main', content: [{ type: 'tool_use', input: { command } }] })
  const home = records({
    'names.jsonl': ['cat /code/my-sdlc/specs/demo/prd.md', 'sdlc gate other && npm run demo', 'sdlc gate x-demo'].map((c, i) => elsewhere(i, c)),
    'early.jsonl': [answer({ sessionId: 'e', timestamp: minutesAgo(70) }), answer({ sessionId: 'e', gitBranch: 'main' })],
  })
  assert.match(run(r.repo, home, ['metrics', 'demo']).out, /tokens not known/)
})

test('AC-2 a skill\'s text, a helper\'s brief and a summary do not start a turn', () => {
  const r = work()
  const text = (n, over) => JSON.stringify({ ...JSON.parse(asked(n)), ...over })
  const home = records({ 's1.jsonl': [
    asked(80), answer({ timestamp: minutesAgo(78) }),
    text(75, { isMeta: true }), text(74, { isSidechain: true }), text(73, { isCompactSummary: true }), answer(),
  ] })
  assert.match(run(r.repo, home, ['metrics', 'demo']).out, /tokens 20 new input, 200 read from cache, 2 output/)
})

test('AC-1 odd records are skipped, and a forked session\'s copies count once', () => {
  const r = work()
  const noId = answer().replace(/"id":"m\d+",/, '')
  const home = records({
    's1.jsonl': ['null', answer({ id: 'a', content: [null] }), noId, noId.replace(/"uuid":"u\d+"/, '"uuid":"other"')],
    'fork.jsonl': [answer({ id: 'a', sessionId: 'fork' })],
  })
  fs.symlinkSync(path.join(home, 'gone'), path.join(home, 'projects', 'dangling.jsonl'))
  assert.match(run(r.repo, home, ['metrics', 'demo']).out, /tokens 30 new input, 300 read from cache, 3 output/)
})

test('AC-3 with no session on this machine there is no number', () => {
  const r = work()
  const other = records({ 's2.jsonl': [answer({ sessionId: 's2', gitBranch: 'feature/other' })] })
  for (const home of [temp('tokens-none-'), other]) {
    const m = run(r.repo, home, ['metrics', 'demo'])
    assert.equal(m.status, 0, m.out)
    assert.match(m.out, /tokens not known: its Claude Code sessions are not on this machine/)
  }
})

test('AC-4 raising the pull request shows the tokens', () => {
  const base = temp('tokens-ship-')
  const bin = path.join(base, 'bin')
  const seed = path.join(base, 'seed')
  const bare = path.join(base, 'acme', 'shop.git')
  const dir = path.join(base, 'shop')
  for (const d of [bin, seed]) fs.mkdirSync(d, { recursive: true })
  fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\ncase "$*" in *"/pulls -f"*) echo 7; echo https://github.com/acme/shop/pull/7 ;; esac\n', { mode: 0o755 })
  const git = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: 'ignore' })
  const put = (at, f, text) => { fs.mkdirSync(path.dirname(path.join(at, f)), { recursive: true }); fs.writeFileSync(path.join(at, f), text) }
  const commit = at => { git(at, 'add', '-A'); git(at, '-c', 'user.name=T', '-c', 'user.email=t@example.com', 'commit', '-q', '-m', 'work') }
  git(seed, 'init', '-q', '-b', 'main')
  put(seed, '.ai-sdlc/config.json', JSON.stringify({ gateCommand: 'echo 1 passing' }))
  commit(seed)
  git(base, 'clone', '-q', '--bare', seed, bare)
  git(base, 'clone', '-q', bare, dir)
  git(dir, 'config', 'user.name', 'T')
  git(dir, 'config', 'user.email', 't@example.com')
  const home = records({ 's1.jsonl': [] })
  const env = { PATH: `${bin}${path.delimiter}${process.env.PATH}` }
  run(dir, home, ['bug', 'x'], env)
  const sections = ['Repro', 'Expected and actual', 'Root cause', 'Fix', 'Test results', 'Not verified'].map(h => `## ${h}\n\nFilled.\n`).join('\n')
  put(dir, 'specs/x/bug.md', `${sections}\n## Pre-review\n\nRisk: medium\nOpen findings: 0\nLook here first: src/a.js:1\nLenses run: correctness\nRevert: git revert\n`)
  put(dir, 'src/a.js', 'x\n')
  commit(dir)
  fs.writeFileSync(path.join(home, 'projects', '-code-shop', 's1.jsonl'), answer({ gitBranch: 'bugfix/x', timestamp: new Date().toISOString() }) + '\n')
  const shipped = run(dir, home, ['ship', 'x'], env)
  assert.equal(shipped.status, 0, shipped.out)
  assert.match(shipped.out, /pull\/7\nTokens this work used: 10 new input, 100 read from cache, 1 output \(1 session on this machine\)/)
})
