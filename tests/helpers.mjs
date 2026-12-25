// Shared helpers: each test gets a throwaway git repo and drives the hooks and CLI as Claude Code would.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const plugin = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

// The feedback loop files issues on a real repo: off in every test, unless a test turns it on with a stand-in gh.
process.env.AI_SDLC_FEEDBACK ??= 'off'

const PERSON_GATES = { 1: ['Test Human'], 3: ['Test Human'] }

// An origin that is acme/shop on GitHub to the plugin and a bare folder to git, so nothing leaves the machine.
export function githubOrigin(git, bare) {
  git('config', 'remote.origin.url', 'https://github.com/acme/shop.git')
  git('config', 'remote.origin.fetch', '+refs/heads/*:refs/remotes/origin/*')
  git('config', `url.${bare}.insteadOf`, 'https://github.com/acme/shop.git')
}

export function makeRepo(branch = 'feature/demo') {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-sdlc-'))
  const g = (...a) => execFileSync('git', a, { cwd: repo, stdio: 'ignore' })
  g('init', '-b', 'main')
  g('config', 'user.name', 'Test Human')
  g('config', 'user.email', 'test@example.com')
  fs.writeFileSync(path.join(repo, 'README.md'), 'hi\n')
  g('add', '.')
  g('commit', '-m', 'init')
  g('checkout', '-b', branch)

  // Each call is its own session unless a test names one, so denials in one check never hold the next.
  let calls = 0
  const hook = (name, input) => spawnSync('node', [path.join(plugin, 'scripts', 'hooks', `${name}.mjs`)], {
    cwd: repo, input: JSON.stringify({ cwd: repo, session_id: `call-${++calls}`, ...input }),
  }).stdout.toString().trim()
  const decision = out => (out ? JSON.parse(out).hookSpecificOutput?.permissionDecision : 'allow')
  const reasonOf = out => (out ? JSON.parse(out).hookSpecificOutput?.permissionDecisionReason ?? '' : '')
  const pre = (tool_name, tool_input, session) => hook('pre-tool', { tool_name, tool_input, ...(session ? { session_id: session } : {}) })
  const api = {
    // The decision and its reason, for checks on what a denial tells the agent.
    tool: (tool_name, tool_input, session) => {
      const out = pre(tool_name, tool_input, session)
      return { decision: decision(out), reason: reasonOf(out) }
    },
    sayIn: (prompt, session) => hook('user-prompt', { prompt, session_id: session }),
    repo,
    git: (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' }).trim(),
    hook,
    sdlc: (...args) => {
      const r = spawnSync('node', [path.join(plugin, 'scripts', 'sdlc.mjs'), ...args], { cwd: repo, encoding: 'utf8' })
      return { status: r.status, out: `${r.stdout}${r.stderr}` }
    },
    say: prompt => hook('user-prompt', { prompt }),
    bash: command => decision(hook('pre-tool', { tool_name: 'Bash', tool_input: { command } })),
    write: (file, content = 'x') => decision(hook('pre-tool', { tool_name: 'Write', tool_input: { file_path: path.join(repo, file), content } })),
    state: f => JSON.parse(fs.readFileSync(path.join(repo, 'specs', f, 'state.json'), 'utf8')),
    setState: (f, change) => {
      const file = path.join(repo, 'specs', f, 'state.json')
      fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), ...change }))
    },
    put: (file, text) => {
      fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
      fs.writeFileSync(path.join(repo, file), text)
    },
    // ADR-0007: on the feature branch Define and Design pass on checks unless gateOwners names a person, so
    // tests keep the person's path by naming the test person; tests of the branch rule pass gateOwners: {}.
    config: cfg => api.put('.ai-sdlc/config.json', JSON.stringify({ gateOwners: PERSON_GATES, proofWaived: 'a test repo', ...cfg })),
    // Fill a document's sections with content, in the given order.
    fill: (file, headings, extra = '') => api.put(file, headings.map(h => `${h}\n\nFilled.\n`).join('\n') + extra),
    // A bare "origin" holding main, so release checks have a remote to look at.
    remote: () => {
      const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-sdlc-origin-'))
      execFileSync('git', ['init', '--bare', '-b', 'main'], { cwd: bare, stdio: 'ignore' })
      githubOrigin(api.git, bare)
      api.git('push', '-q', 'origin', 'main')
      return bare
    },
    // Commit everything on this branch, merge it into main and push main: the change has landed.
    land: (message = 'land') => {
      const branch = api.git('rev-parse', '--abbrev-ref', 'HEAD')
      api.git('add', '-A')
      execFileSync('git', ['commit', '-q', '--allow-empty', '-m', message], { cwd: repo, stdio: 'ignore' })
      api.git('checkout', '-q', 'main')
      api.git('merge', '-q', '--no-ff', '-m', `merge ${branch}`, branch)
      api.git('push', '-q', 'origin', 'main')
      api.git('checkout', '-q', branch)
      return api.git('rev-parse', 'origin/main')
    },
  }
  api.config({})
  return api
}

// A spec the Plan gate accepts: every PRD section filled, one requirement, and its scenario.
export const READY_PRD = ['## Problem', '## Users and jobs', '## Questions asked', '## Assumptions', '## Never', '## Out of scope', '## Outcome metric', '## Open questions']
  .map(h => `${h}\n\nFilled.\n`).join('\n') + '\n## Requirements\n\n- R1. (must) Save an item.\n' +
  '\n## Non-functional requirements\n\n- Performance: None, because a short list\n- Security and privacy: None, because nothing new is stored\n- Accessibility: None, because no new screen\n- Limits and quotas: None, because one list per user\n'
export const READY_FEATURE = 'Feature: Save\n  As a shopper\n  I want to save items\n  So that I buy later\n\n  @R1 @AC-1 @unit\n  Scenario: Save an item\n    Given an item\n    When I save it\n    Then it is saved\n'

// A gate command whose result the test flips: node reads a file to decide pass or fail.
export function switchableGate(api) {
  api.put('gate.cjs', "const fs=require('fs');const ok=fs.existsSync('GREEN');console.log((ok?12:11)+' passing');process.exit(ok?0:1)\n")
  return { green: () => api.put('GREEN', 'y'), red: () => fs.rmSync(path.join(api.repo, 'GREEN'), { force: true }) }
}
