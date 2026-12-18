// fewer-agents (0.13.0): four agents. The session builds, tests and runs bugs, tasks and hotfixes itself;
// the architect and the pre-reviewer's lenses carry the checks the nine removed roles held.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { plugin } from './helpers.mjs'

const REMOVED = ['builder', 'tech-lead', 'qa-engineer', 'sre', 'dba', 'design-reviewer', 'ux-designer', 'performance-engineer', 'agentic-ai-expert']
const read = p => fs.readFileSync(path.join(plugin, p), 'utf8')

test('AC-1: the plugin ships four agents', () => {
  assert.deepEqual(fs.readdirSync(path.join(plugin, 'agents')).sort(), ['architect.md', 'pre-reviewer.md', 'product-owner.md', 'safe-ai-sdlc-expert.md'])
})

test('AC-2: no command, template or skill hands work to a removed agent', () => {
  const files = [
    ...fs.readdirSync(path.join(plugin, 'commands')).map(f => `commands/${f}`),
    ...fs.readdirSync(path.join(plugin, 'agents')).map(f => `agents/${f}`),
    ...fs.readdirSync(path.join(plugin, 'skills', 'org-ai-sdlc', 'templates')).filter(f => f.endsWith('.md')).map(f => `skills/org-ai-sdlc/templates/${f}`),
    'skills/org-ai-sdlc/SKILL.md',
  ]
  for (const f of files) {
    // An agent is named in backticks, or as the owner of a document.
    for (const a of REMOVED) assert.doesNotMatch(read(f), new RegExp(`\`${a}\`|Owner: ${a} agent`), `${f} names ${a}`)
  }
})

test('AC-3: the review packet names lenses, not removed agents', () => {
  const src = read('scripts/review.mjs')
  assert.match(src, /'data \(pre-reviewer lens\)'/)
  for (const a of ['qa-engineer', 'dba', 'performance-engineer', 'sre']) assert.doesNotMatch(src, new RegExp(`\\(${a}\\)`))
})

test('AC-4: the architect owns data, screens and the review of each ADR', () => {
  const text = read('agents/architect.md')
  assert.match(text, /expand-contract/)
  assert.match(text, /accessibility/)
  assert.match(text, /at least one other discipline/)
})
