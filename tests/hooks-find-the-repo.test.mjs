// Hooks that lost the person (issue #155): a session moves between its repo and the folder above it, so a hold
// earned in one was not released in the other, and what a person asked for or paused was kept nowhere.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { makeRepo, plugin } from './helpers.mjs'
import { isFrozen, isPaused, readRequests, autonomy } from '../scripts/lib.mjs'

// A cloud thread's layout: a folder that is no repo, with the clone one level down.
const thread = () => {
  const above = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-sdlc-home-'))
  const clone = name => {
    fs.renameSync(makeRepo().repo, path.join(above, name))
    return path.join(above, name)
  }
  const repo = clone('shop')
  const hook = (name, cwd, input) => {
    const out = spawnSync('node', [path.join(plugin, 'scripts', 'hooks', `${name}.mjs`)], { cwd, encoding: 'utf8', input: JSON.stringify({ cwd, session_id: 's1', ...input }) }).stdout
    return out.startsWith('{') ? JSON.parse(out).hookSpecificOutput : out
  }
  const tool = (cwd, tool_name, tool_input = {}) => hook('pre-tool', cwd, { tool_name, tool_input })
  return { above, repo, clone, hook, tool, say: (cwd, prompt) => hook('user-prompt', cwd, { prompt }) }
}

test('#155: a hold earned in the repo is released by a reply that arrives above it, and the other way round', () => {
  for (const [earned, replied] of [['repo', 'above'], ['above', 'repo']]) {
    const t = thread()
    for (let i = 0; i < 2; i++) assert.equal(t.tool(t[earned], 'Bash', { command: 'cat .env' }).permissionDecision, 'deny')
    assert.match(t.tool(t[earned], 'Bash', { command: 'ls' }).permissionDecisionReason, /guard: held/)
    assert.match(t.tool(t[replied], 'Bash', { command: 'ls' }).permissionDecisionReason, /guard: held/, 'moving folder is no way out')
    t.say(t[replied], 'ok, go on')
    assert.equal(t.tool(t[earned], 'Bash', { command: 'ls' }), '', `${earned} after a reply in ${replied}`)
  }
})

test('#155: a held session can still tell the person, and nothing else', () => {
  const r = makeRepo()
  for (let i = 0; i < 2; i++) r.tool('Bash', { command: 'cat .env' }, 'held1')
  for (const t of ['post_message', 'request_decision', 'no_reply_needed']) assert.equal(r.tool(`mcp__hearthbot__${t}`, {}, 'held1').decision, 'allow', t)
  for (const t of ['mcp__hearthbot__message_thread', 'mcp__other__post_message', 'Bash']) assert.equal(r.tool(t, { command: 'ls' }, 'held1').decision, 'deny', t)
})

test('#155: an agent cannot lift its own hold', () => {
  const t = thread()
  const store = path.join(t.repo, '.git', 'ai-sdlc')
  for (const cwd of [t.above, t.repo]) {
    assert.equal(t.tool(cwd, 'Write', { file_path: path.join(store, 'denials.json'), content: '{}' }).permissionDecision, 'deny')
    for (const c of [`rm ${store}/denials.json`, `mv ${store} /tmp/x`, `echo {} > ${store}/denials.json`]) {
      assert.equal(t.tool(cwd, 'Bash', { command: c }).permissionDecision, 'deny', c)
      t.say(cwd, 'go on')
    }
  }
})

test('above the repo, the Write tool cannot change what a person sets for it', () => {
  const t = thread()
  for (const f of ['.ai-sdlc/AUTONOMY', '.ai-sdlc/config.json', 'specs/demo/state.json']) assert.equal(t.tool(t.above, 'Write', { file_path: path.join(t.repo, f), content: '{}' }).permissionDecision, 'deny', f)
  assert.equal(t.tool(t.above, 'Write', { file_path: path.join(t.repo, 'src/a.cjs'), content: '1' }), '')
  const tree = path.join(t.repo, '.claude', 'worktrees', 'x')
  execFileSync('git', ['worktree', 'add', '-q', '-b', 'feature/x', tree], { cwd: t.repo })
  for (const f of ['.ai-sdlc/AUTONOMY', 'specs/x/state.json']) assert.equal(t.tool(t.repo, 'Write', { file_path: path.join(tree, f), content: '{}' }).permissionDecision, 'deny', `${f} in a worktree inside the repo`)
})

test('a repo made inside a guarded folder, or a linked folder on the way, opens nothing', () => {
  const t = thread()
  const write = (cwd, f) => t.tool(cwd, 'Write', { file_path: f, content: '{}' }).permissionDecision
  for (const d of ['.ai-sdlc', 'specs/demo']) {
    fs.mkdirSync(path.join(t.repo, d, 'specs'), { recursive: true })
    execFileSync('git', ['init', '-q', path.join(t.repo, d)])
  }
  for (const f of ['.ai-sdlc/AUTONOMY', 'specs/demo/state.json']) for (const cwd of [t.repo, t.above]) assert.equal(write(cwd, path.join(t.repo, f)), 'deny', `${f} from ${cwd}`)
  const link = `${t.above}-link`
  fs.symlinkSync(t.above, link, 'junction')
  for (const f of ['.env', '.ai-sdlc/AUTONOMY']) for (const cwd of [link, path.join(link, 'shop')]) assert.equal(write(cwd, path.join(link, 'shop', f)), 'deny', `${f} from ${cwd}`)
})

test('above two repos, a pause covers both, and a line meant for one is not guessed', () => {
  const t = thread()
  const other = t.clone('blog')
  t.say(t.repo, 'sdlc autonomy on a test repo')
  assert.match(t.say(t.above, 'sdlc autonomy on both').additionalContext, /2 repos \(blog, shop\).*Nothing recorded/)
  assert.match(t.say(t.above, 'sdlc gate-command npm test').additionalContext, /Nothing recorded/)
  assert.match(t.say(t.above, 'sdlc hotfix pay checkout is down').additionalContext, /Nothing recorded/)
  assert.ok(!fs.existsSync(path.join(t.above, 'specs')))
  t.say(t.above, 'sdlc autonomy off')
  assert.equal(autonomy(t.repo), null)
  t.say(t.above, 'sdlc pause')
  assert.ok(isPaused(t.repo) && isPaused(other))
  assert.match(t.hook('session-start', t.above, {}), /AGENTS ARE PAUSED/)
  t.say(t.above, 'sdlc resume')
  // One repo whose store is broken never stops the pause from reaching the other.
  fs.rmSync(path.join(other, '.git', 'ai-sdlc'), { recursive: true, force: true })
  fs.writeFileSync(path.join(other, '.git', 'ai-sdlc'), '')
  t.say(t.repo, 'sdlc autonomy on a test repo')
  t.say(t.above, 'sdlc autonomy off')
  assert.notEqual(autonomy(t.repo)?.reason, 'a test repo')
  assert.match(t.say(t.above, 'sdlc pause').additionalContext, /paused all agents/)
  assert.ok(isPaused(t.repo) && isPaused(other))
  t.say(t.above, 'sdlc resume')
  fs.renameSync(path.join(other, '.ai-sdlc'), path.join(other, 'moved'))
  fs.writeFileSync(path.join(other, '.ai-sdlc'), '')
  assert.match(t.say(other, 'sdlc pause').additionalContext, /did NOT take hold in \S*blog/)
})

test('a pause an older version set above the repo still holds, and a resume lifts it', () => {
  const t = thread()
  fs.mkdirSync(path.join(t.above, '.ai-sdlc'))
  fs.writeFileSync(path.join(t.above, '.ai-sdlc', 'PAUSED'), 'x')
  assert.match(t.tool(t.above, 'Bash', { command: 'ls' }).permissionDecisionReason, /guard: paused/)
  t.say(t.above, 'sdlc resume')
  assert.equal(t.tool(t.above, 'Bash', { command: 'ls' }), '')
})

test('what is set in one submodule does not hold in another', () => {
  const sub = makeRepo()
  const r = makeRepo()
  for (const n of ['s0', 's1']) r.git('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', sub.repo, n)
  r.hook('user-prompt', { cwd: path.join(r.repo, 's0'), prompt: 'sdlc autonomy on a test repo' })
  assert.equal(autonomy(path.join(r.repo, 's0')).reason, 'a test repo')
  assert.notEqual(autonomy(path.join(r.repo, 's1'))?.reason, 'a test repo')
})

test('#155: above the repo, a request is kept and a pause holds', () => {
  const t = thread()
  t.say(t.above, 'Please add a wish list to the shop page')
  assert.equal(readRequests(t.repo)[0]?.text, 'Please add a wish list to the shop page')
  t.say(t.above, 'sdlc pause')
  for (const cwd of [t.above, t.repo]) assert.match(t.tool(cwd, 'Bash', { command: 'ls' }).permissionDecisionReason, /guard: paused/)
  t.say(t.above, 'sdlc resume')
  assert.equal(t.tool(t.repo, 'Bash', { command: 'ls' }), '')
  assert.match(t.hook('session-start', t.above, {}), /ai-sdlc checks kit/)
})

test('#89: what a person sets for the repo holds in every worktree of it', () => {
  const r = makeRepo()
  const tree = `${r.repo}-tree`
  r.git('worktree', 'add', '-q', '-b', 'feature/other', tree)
  r.say('sdlc pause')
  r.say('sdlc freeze')
  r.say('sdlc autonomy on a test repo')
  assert.ok(isPaused(tree) && isFrozen(tree))
  assert.equal(autonomy(tree).reason, 'a test repo')
  r.hook('user-prompt', { cwd: tree, prompt: 'sdlc resume' })
  assert.equal(isPaused(r.repo), false, 'resumed from the worktree')
  fs.mkdirSync(path.join(tree, '.ai-sdlc'), { recursive: true })
  fs.writeFileSync(path.join(tree, '.ai-sdlc', 'AUTONOMY'), '{}')
  r.say('sdlc autonomy off')
  assert.equal(autonomy(tree), null, 'and one an older version set in the worktree')
})

test('merged work is not this branch\'s code when this clone\'s copy of main is old', () => {
  const r = makeRepo()
  const bare = r.remote()
  const old = r.git('rev-parse', 'origin/main')
  r.put('src/merged.cjs', '1\n')
  r.git('add', 'src')
  r.git('commit', '-q', '-m', 'work that merged')
  execFileSync('git', ['push', '-q', bare, 'HEAD:main'], { cwd: r.repo })
  const stop = () => r.hook('stop', { hook_event_name: 'Stop' })
  r.git('update-ref', 'refs/remotes/origin/main', old)
  assert.equal(stop(), '')
  r.put('src/own.cjs', '1\n')
  assert.match(stop(), /changes code with no open spec \(src\/own\.cjs\)/)
})
