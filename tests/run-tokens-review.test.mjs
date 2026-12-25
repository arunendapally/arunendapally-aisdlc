// run-tokens, what the pre-review found: sessions matched by mistake, odd records, and answers counted twice. Each test writes its own records folder, so nothing is read from the machine it runs on.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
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
const records = files => {
  const home = temp('tokens-home-')
  for (const [f, lines] of Object.entries(files)) {
    const full = path.join(home, 'projects', '-code-shop', f)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, lines.join('\n') + '\n')
  }
  return home
}
const run = (cwd, home, args) => {
  const r = spawnSync('node', [CLI, ...args], { cwd, encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: home } })
  return { status: r.status, out: r.stdout + r.stderr }
}
const work = () => {
  const r = makeRepo()
  made.push(r.repo)
  r.sdlc('init', 'demo')
  r.setState('demo', { createdAt: minutesAgo(60) })
  return r
}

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
