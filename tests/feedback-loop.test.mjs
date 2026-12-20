// Every run ends with a feedback loop (feedback-loop): the friction it met (guard refusals, rejections,
// escalations, gate waits, lines a person had to type, and what the agent noticed itself) goes to the
// plugin's issues, deduped against the open ones, without asking anyone.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { makeRepo, plugin } from './helpers.mjs'
import { planFiling, markOf, similar, collectFriction } from '../scripts/feedback.mjs'
import { runtimePath } from '../scripts/lib.mjs'

// A stand-in gh: reads answer from a table of path prefixes; writes (any -f or -F) are logged with the
// body file's text and answer with a URL, unless the table says writes fail.
const fakeGh = (answers, { failWrites = false } = {}) => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-gh-'))
  const log = path.join(bin, 'calls.jsonl')
  const table = path.join(bin, 'answers.json')
  fs.writeFileSync(table, JSON.stringify(answers))
  const script = path.join(bin, 'gh.mjs')
  fs.writeFileSync(script, `import fs from 'node:fs'
const a = process.argv.slice(2)
const body = a.find(x => x.startsWith('body=@'))
const fields = Object.fromEntries(a.filter((x, i) => ['-f', '-F'].includes(a[i - 1])).map(x => [x.split('=')[0], x.startsWith('body=@') ? fs.readFileSync(x.slice(6), 'utf8') : x.split('=').slice(1).join('=')]))
const write = a.some(x => x === '-f' || x === '-F')
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ path: a[1], write, fields }) + '\\n')
if (write) {
  if (${failWrites}) { console.error('HTTP 403'); process.exit(1) }
  console.log('https://github.com/' + a[1].replace(/^repos\\//, '').replace(/\\/comments$/, '') + '#new')
  process.exit(0)
}
const answers = JSON.parse(fs.readFileSync(${JSON.stringify(table)}, 'utf8'))
const hit = Object.keys(answers).sort((x, y) => y.length - x.length).find(k => a[1].startsWith(k))
if (!hit) { console.error('gh: Not Found (HTTP 404)'); process.exit(1) }
console.log(JSON.stringify(answers[hit]))
`)
  fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\nexec node ${JSON.stringify(script)} "$@"\n`, { mode: 0o755 })
  return {
    env: { ...process.env, AI_SDLC_FEEDBACK: 'on', PATH: `${bin}${path.delimiter}${process.env.PATH}` },
    calls: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : []),
  }
}
const run = (r, gh, ...args) => {
  const out = spawnSync('node', [path.join(plugin, 'scripts', 'sdlc.mjs'), ...args], { cwd: r.repo, encoding: 'utf8', env: gh.env })
  return { status: out.status, out: `${out.stdout}${out.stderr}` }
}
const issue = (number, title, body = '') => ({ number, title, body, html_url: `https://github.com/acme/plugin/issues/${number}` })

// A product repo (acme/shop) whose work met a guard, filing to the plugin repo (acme/plugin).
const shopWithFriction = () => {
  const r = makeRepo('bugfix/mug')
  r.git('remote', 'add', 'origin', 'https://github.com/acme/shop.git')
  r.config({ feedbackRepo: 'acme/plugin' })
  assert.equal(r.sdlc('bug', 'mug').status, 0)
  assert.equal(r.bash('vercel --prod'), 'deny')
  assert.equal(r.bash('gh pr merge 5 --squash'), 'deny')
  return r
}

test('the repro: guard refusals in a run are filed as one issue per guard, with a marker to dedupe on', () => {
  const r = shopWithFriction()
  const gh = fakeGh({ 'repos/acme/plugin/issues?state=open': [] })
  const out = run(r, gh, 'feedback', 'mug')
  assert.equal(out.status, 0, out.out)
  const writes = gh.calls().filter(c => c.write)
  assert.equal(writes.length, 1, out.out)
  assert.equal(writes[0].path, 'repos/acme/plugin/issues')
  assert.match(writes[0].fields.title, /human-action/)
  assert.equal(markOf(writes[0].fields.body), 'guard:human-action')
  assert.match(writes[0].fields.body, /2 times/)
  assert.match(out.out, /Opened https:\/\/github\.com\/acme\/plugin\/issues/)
})

test('a finding already open as an issue is a comment on it, never a second issue', () => {
  const r = shopWithFriction()
  const gh = fakeGh({ 'repos/acme/plugin/issues?state=open': [issue(7, 'Guard human-action refused work', '<!-- ai-sdlc-feedback: guard:human-action -->\nOld.')] })
  const out = run(r, gh, 'feedback', 'mug')
  const writes = gh.calls().filter(c => c.write)
  assert.deepEqual(writes.map(w => w.path), ['repos/acme/plugin/issues/7/comments'], out.out)
  assert.match(writes[0].fields.body, /Seen again/)
  assert.match(out.out, /Commented on #7/)
})

test('a note from the agent matches an open issue by its title, or by the number it names', () => {
  const r = makeRepo('bugfix/mug')
  r.config({ feedbackRepo: 'acme/plugin' })
  r.sdlc('bug', 'mug')
  const gh = fakeGh({ 'repos/acme/plugin/issues?state=open': [issue(119, 'Ship commits only specs, so a PR can go green with no code'), issue(89, 'Friction from a docs-only task run')] })
  const out = run(r, gh, 'feedback', 'mug', '--note', 'ship committed only specs, the PR went green with no code', '--note', '#89: request still hangs without stdin', '--note', 'the agent said done before reading the PR file list')
  const writes = gh.calls().filter(c => c.write)
  assert.deepEqual(writes.map(w => w.path).sort(), ['repos/acme/plugin/issues', 'repos/acme/plugin/issues/119/comments', 'repos/acme/plugin/issues/89/comments'], out.out)
  assert.match(writes.find(w => w.path.endsWith('/89/comments')).fields.body, /request still hangs without stdin/)
})

test('a second run reports only what happened since the first, so nothing is filed twice', () => {
  const r = shopWithFriction()
  const gh = fakeGh({ 'repos/acme/plugin/issues?state=open': [] })
  run(r, gh, 'feedback', 'mug')
  const again = run(r, gh, 'feedback', 'mug')
  assert.equal(gh.calls().filter(c => c.write).length, 1, again.out)
  assert.match(again.out, /No friction to report/)
})

test('a dry run plans without writing, and an empty feedbackRepo turns the loop off', () => {
  const r = shopWithFriction()
  const gh = fakeGh({ 'repos/acme/plugin/issues?state=open': [] })
  const dry = run(r, gh, 'feedback', 'mug', '--dry-run')
  assert.match(dry.out, /Would open: .*human-action/)
  assert.equal(gh.calls().filter(c => c.write).length, 0)
  r.config({ feedbackRepo: '' })
  const off = run(r, gh, 'feedback', 'mug')
  assert.match(off.out, /off/)
  assert.equal(gh.calls().filter(c => c.write).length, 0)
})

test('a product repo shares no command text or rejection words with the plugin repo, only the guard and counts', () => {
  const r = shopWithFriction()
  assert.equal(r.bash('vercel --prod --token SECRET-ish-value'), 'deny')
  const gh = fakeGh({ 'repos/acme/plugin/issues?state=open': [] })
  run(r, gh, 'feedback', 'mug')
  const body = gh.calls().filter(c => c.write).map(c => JSON.stringify(c.fields)).join('\n')
  assert.doesNotMatch(body, /vercel|SECRET|acme\/shop|mug/)
})

test('merged runs the loop after it closes work, and a failed write never fails the close', () => {
  const r = shopWithFriction()
  const pull = { number: 59, html_url: 'https://github.com/acme/shop/pull/59', merged_at: '2026-12-19T10:00:00Z', merged_by: { login: 'arun' }, merge_commit_sha: 'abc', head: { ref: 'bugfix/mug', sha: 'h59' }, base: { ref: 'main' } }
  const gh = fakeGh({
    'repos/acme/shop/pulls?state=closed': [pull],
    'repos/acme/shop/pulls/59': pull,
    'repos/acme/shop/commits/h59/check-runs': { check_runs: [{ name: 'tests', status: 'completed', conclusion: 'success' }] },
    'repos/acme/plugin/issues?state=open': [],
  }, { failWrites: true })
  const out = run(r, gh, 'merged')
  assert.equal(out.status, 0, out.out)
  assert.match(out.out, /mug: closed/)
  assert.match(out.out, /Feedback: .*could not/)
  assert.ok(gh.calls().some(c => c.write && c.path === 'repos/acme/plugin/issues'), 'it tried to file')
})

test('planFiling: marker first, then a named number, then a similar title, else a new issue', () => {
  const open = [issue(1, 'Guard read-slices refused work', '<!-- ai-sdlc-feedback: guard:read-slices -->'), issue(2, 'Intent cannot be recorded from a project thread')]
  const plan = planFiling([
    { key: 'guard:read-slices', title: 'x', lines: [] },
    { key: 'note:a', title: 'recording the intent from a project thread is not possible', lines: [], ref: null },
    { key: 'note:b', title: 'something new entirely', lines: [], ref: 2 },
    { key: 'note:c', title: 'a brand new problem nobody filed', lines: [] },
  ], open)
  assert.deepEqual(plan.map(p => [p.action, p.issue?.number ?? null]), [['comment', 1], ['comment', 2], ['comment', 2], ['open', null]])
  assert.ok(similar('Intent cannot be recorded from a project thread', 'recording intent from a project thread fails'))
  assert.ok(!similar('Intent cannot be recorded from a project thread', 'ship commits only specs'))
})

test('structured findings match only by marker, so two guards never share an issue', () => {
  const open = [issue(3, 'Guard read-slices stopped agent work', '<!-- ai-sdlc-feedback: guard:read-slices -->'), issue(4, 'Build gate rejected work', '<!-- ai-sdlc-feedback: reject:4 -->')]
  const plan = planFiling([{ key: 'guard:human-action', title: 'Guard human-action stopped agent work', lines: [] }, { key: 'reject:3', title: 'Design gate rejected work', lines: [] }], open)
  assert.deepEqual(plan.map(p => p.action), ['open', 'open'])
})

test('off by default outside the plugin repo: a person names feedbackRepo to send anything', () => {
  const r = shopWithFriction()
  r.config({})
  const gh = fakeGh({ 'repos/acme/plugin/issues?state=open': [] })
  const out = run(r, gh, 'feedback', 'mug')
  assert.match(out.out, /Feedback is off: a person sets "feedbackRepo"/)
  assert.equal(gh.calls().length, 0)
})

test('a failed write does not move the window: the next run files it again', () => {
  const r = shopWithFriction()
  run(r, fakeGh({ 'repos/acme/plugin/issues?state=open': [] }, { failWrites: true }), 'feedback', 'mug')
  const gh = fakeGh({ 'repos/acme/plugin/issues?state=open': [] })
  const out = run(r, gh, 'feedback', 'mug')
  assert.equal(gh.calls().filter(c => c.write).length, 1, out.out)
})

test('rejections, typed lines, escalations and gate waits are found; to another repo, without their words', () => {
  const r = makeRepo()
  const log = runtimePath(r.repo, 'audit.jsonl')
  fs.mkdirSync(path.dirname(log), { recursive: true })
  const at = '2026-12-20T10:00:00.000Z'
  fs.writeFileSync(log, [
    { at, event: 'reject', stage: 3, reason: 'the Acme ledger design is wrong' },
    { at, event: 'approve', stage: 1 }, { at, event: 'approve', stage: 3 },
    { at, event: 'pre-tool', tool: 'mcp__internal-deploy__run', decision: 'deny', rule: 'mcp', reason: 'no' },
  ].map(e => JSON.stringify(e)).join('\n') + '\n')
  const state = { feature: 'ledger', lane: 'light', retries: { '4:make the Acme ledger balance': 4 }, gates: { 1: { requestedAt: '2026-12-18T00:00:00Z', approvedAt: '2026-12-19T12:00:00Z' } } }
  const out = collectFriction(r.repo, { since: '2026-12-01', features: [state] })
  assert.deepEqual(out.map(f => f.key).sort(), ['escalation:4', 'gate-wait:light:1', 'guard:mcp', 'reject:3', 'typed:approve'])
  assert.doesNotMatch(JSON.stringify(out), /Acme|ledger|internal-deploy/)
  assert.match(out.find(f => f.key === 'typed:approve').lines[0], /2 times/)
  const own = collectFriction(r.repo, { since: '2026-12-01', features: [state], detail: true })
  assert.match(JSON.stringify(own), /the Acme ledger design is wrong/)
})
