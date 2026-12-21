// /doctor items 4 to 6: the guardrail-command guard stays out of repos with no ai-sdlc feature, every hook
// has a timeout and PreToolUse runs only on the tools it judges, and the advisory agents run on sonnet.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo, plugin } from './helpers.mjs'

const SWEEP = 'find . -path "*/specs/*/state.json" -newer README.md'

test('doctor 4: a repo with no ai-sdlc feature may read state.json and settings files', () => {
  const r = makeRepo()
  fs.rmSync(path.join(r.repo, '.ai-sdlc'), { recursive: true })
  assert.equal(r.bash(SWEEP), 'allow')
  assert.equal(r.bash('find . -name settings.json -path "*/.claude/*"'), 'allow')
})

test('doctor 4: a repo with a feature no longer refuses the same read', () => {
  const r = makeRepo()
  r.sdlc('bug', 'demo')
  assert.equal(r.bash(SWEEP), 'allow')
})

test('doctor 4: a repo with an ai-sdlc config no longer refuses it', () => {
  const r = makeRepo()
  r.config({})
  assert.equal(r.bash('find .ai-sdlc -name config.json'), 'allow')
})

test('doctor 5: every hook has a timeout, and PreToolUse runs only on the tools it judges', () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(plugin, 'hooks', 'hooks.json'), 'utf8'))
  for (const [event, groups] of Object.entries(hooks)) {
    for (const h of groups.flatMap(g => g.hooks)) assert.ok(h.timeout > 0 && h.timeout <= 60, `${event} has no timeout of 60s or less`)
  }
  const matcher = new RegExp(`^(?:${hooks.PreToolUse[0].matcher})$`)
  for (const t of ['Bash', 'PowerShell', 'Read', 'Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'AskUserQuestion', 'WebFetch', 'mcp__x__merge']) assert.ok(matcher.test(t), t)
  for (const t of ['Glob', 'Grep', 'ToolSearch', 'TodoWrite']) assert.ok(!matcher.test(t), t)
})

test('doctor 6: the advisory agents run on sonnet', () => {
  // fewer-agents (0.13.0): four agents; the product owner is the advisory one on sonnet.
  assert.deepEqual(fs.readdirSync(path.join(plugin, 'agents')).sort(), ['architect.md', 'pre-reviewer.md', 'product-owner.md', 'safe-ai-sdlc-expert.md'])
  for (const a of ['product-owner']) {
    assert.match(fs.readFileSync(path.join(plugin, 'agents', `${a}.md`), 'utf8'), /^model: sonnet$/m, a)
  }
})
