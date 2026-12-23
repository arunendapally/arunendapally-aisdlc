// Issue #76, the do-later field report: the plugin defects it found, one test or more per defect.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo, switchableGate } from './helpers.mjs'

const asked = (questions, answers) => ({ hook_event_name: 'PostToolUse', tool_name: 'AskUserQuestion', tool_input: { questions, answers } })
const config = r => JSON.parse(fs.readFileSync(path.join(r.repo, '.ai-sdlc', 'config.json'), 'utf8'))

test('#76 defect 1: a gate command typed in the chat is recorded', () => {
  const r = makeRepo()
  assert.match(r.say('sdlc gate-command npm test'), /gateCommand is \W+npm test/)
  assert.equal(config(r).gateCommand, 'npm test')
})

test('#76 defect 1: sdlc ask proposes the checks from package.json, and one click records them', () => {
  const r = makeRepo()
  r.put('package.json', '{"scripts":{"test":"node --test"}}')
  r.config({ proofWaived: undefined })
  const qs = JSON.parse(r.sdlc('ask').out).questions
  assert.deepEqual(qs.map(q => q.question.match(/\[check (\w+)\]$/)?.[1]), ['gate', 'proof'])
  assert.match(qs[0].question, /npm test/)
  const out = r.hook('answers', asked(qs, { [qs[0].question]: 'Approve', [qs[1].question]: 'node --test {files} --test-reporter=dot' }))
  assert.match(out, /gateCommand is \W+npm test/)
  assert.equal(config(r).gateCommand, 'npm test')
  assert.equal(config(r).proofCommand, 'node --test {files} --test-reporter=dot')
})

test('#76 defect 1: an agent may not answer the check question itself', () => {
  const r = makeRepo()
  const q = { question: 'Use "npm test" as the gate check? [check gate]', header: 'Gate check', options: [] }
  assert.equal(r.tool('AskUserQuestion', { questions: [q], answers: { [q.question]: 'Approve' } }).decision, 'deny')
})

test('#76 defect 2 and 8: init-repo adds no CI files unless asked, and keeps the repo\'s own constitution', () => {
  const r = makeRepo()
  fs.rmSync(path.join(r.repo, '.ai-sdlc'), { recursive: true })
  r.put('.specify/memory/constitution.md', '# Ours\n')
  const out = r.sdlc('init-repo').out
  assert.ok(!fs.existsSync(path.join(r.repo, '.github', 'workflows')), out)
  assert.ok(!fs.existsSync(path.join(r.repo, 'CONSTITUTION.md')), out)
  assert.match(out, /--ci/)
  assert.match(out, /\.specify\/memory\/constitution\.md/)
  r.sdlc('init-repo', '--ci')
  assert.ok(fs.existsSync(path.join(r.repo, '.github', 'workflows', 'ai-sdlc-gate.yml')))
})

test('#76 defect 3: a criterion is credited only with a test file that ran on its own', () => {
  const r = makeRepo()
  // A runner that, like vitest with its include list, silently leaves the e2e file out.
  r.put('run.cjs', "const f=process.argv.slice(2).filter(a=>!a.includes('e2e'));if(!f.length){console.log('No test files found');process.exit(1)}\nprocess.exit(require('child_process').spawnSync(process.execPath,['--test',...f],{stdio:'inherit'}).status)\n")
  r.config({ proofCommand: 'node run.cjs {files}' })
  r.sdlc('init', 'demo')
  r.put('specs/demo/acceptance.feature', 'Feature: F\n  As a user\n  I want x\n  So that y\n\n  @R1 @AC-1 @unit\n  Scenario: S\n    Given a\n    When b\n    Then c\n\n  @R1 @AC-2 @e2e\n  Scenario: T\n    Given a\n    When b\n    Then d\n')
  r.put('src/greet.cjs', "module.exports = () => 'hi'\n")
  r.put('tests/demo.test.cjs', "const { test } = require('node:test')\nconst assert = require('node:assert')\ntest('demo AC-1 greets', () => assert.equal(require('../src/greet.cjs')(), 'hi'))\n")
  r.put('tests/e2e/demo.e2e.cjs', "const { test } = require('node:test')\nconst assert = require('node:assert')\ntest('demo AC-2 greets', () => assert.equal(require('../../src/greet.cjs')(), 'hi'))\n")
  const out = r.sdlc('proof', 'demo')
  assert.notEqual(out.status, 0, out.out)
  assert.doesNotMatch(out.out, /AC-1, AC-2 failed on the base code/)
  assert.match(out.out, /tests\/e2e\/demo\.e2e\.cjs/)
})

test('#76 defect 4: a "did not answer" placeholder is not recorded as the intent', () => {
  const r = makeRepo()
  r.sdlc('init', 'demo')
  const qs = JSON.parse(r.sdlc('ask', 'demo').out).questions
  const none = '[User did not answer this question. They sent a message instead.]'
  assert.match(r.hook('answers', asked(qs, Object.fromEntries(qs.map(q => [q.question, none])))), /needs all three answers/)
  assert.equal(r.state('demo').intent, undefined)
})

test('#76 defect 4: a clicked option is recorded with its description', () => {
  const r = makeRepo()
  r.sdlc('init', 'demo')
  const qs = JSON.parse(r.sdlc('ask', 'demo').out).questions
  qs[0].options = [{ label: 'Do later on each card', description: 'a card can be put off until tomorrow' }]
  const answers = { [qs[0].question]: 'Do later on each card', [qs[1].question]: 'a button', [qs[2].question]: 'nobody uses it' }
  assert.match(r.hook('answers', asked(qs, answers)), /set the intent for demo/)
  assert.equal(r.state('demo').intent.change, 'Do later on each card (a card can be put off until tomorrow)')
})

test('#76 defect 5: a read-only grep is not refused for the words it searches for', () => {
  const r = makeRepo()
  assert.equal(r.bash('grep -n "sdlc approve\\|sdlc reject" scripts/hooks/answers.mjs'), 'allow')
  // A backslash before $ or a quote still makes it code: PowerShell reads those differently.
  assert.equal(r.bash('grep -n "\\$(gh pr merge 1)" x'), 'deny')
})

test('#76 defect 5: git merge-base in a read on the protected branch is not a commit, and a local merge is not refused', () => {
  const r = makeRepo()
  r.git('checkout', '-q', 'main')
  assert.equal(r.bash('git diff $(git merge-base main HEAD) -- README.md'), 'allow')
  assert.equal(r.bash('git merge feature/demo'), 'allow')
})

test('#76 defect 5: git worktree remove after a cd is judged in the repo the cd enters', () => {
  const r = makeRepo()
  const outside = fs.mkdtempSync(path.join(path.dirname(r.repo), 'elsewhere-'))
  const run = command => r.hook('pre-tool', { cwd: outside, tool_name: 'Bash', tool_input: { command } })
  assert.equal(run(`cd "${r.repo}" && git worktree remove .claude/worktrees/x`), '')
  assert.match(run(`cd "${r.repo}" && git worktree remove --force .claude/worktrees/x`), /delete-outside/)
})

test('#76 defect 5: a held session can still ask the person a question', () => {
  const r = makeRepo()
  r.config({ protectedBranches: ['feature/demo'] }) // the hold applies on a protected branch (ADR-0009)
  for (let i = 0; i < 2; i++) assert.equal(r.tool('Bash', { command: 'gh pr merge 5' }, 's1').decision, 'deny')
  assert.match(r.tool('Write', { file_path: path.join(r.repo, 'notes.txt'), content: 'x' }, 's1').reason, /waiting for the user/)
  assert.equal(r.tool('AskUserQuestion', { questions: [{ question: 'Merge it yourself?', header: 'Merge', options: [] }] }, 's1').decision, 'allow')
})

test('#76 defect 6: a gate count that changes on the same code says so', () => {
  const r = makeRepo()
  const gate = switchableGate(r)
  r.config({ gateCommand: 'node gate.cjs' })
  r.put('.gitignore', 'GREEN\n')
  r.sdlc('bug', 'demo', '--branch', 'feature/demo')
  gate.green()
  assert.equal(r.sdlc('gate', 'demo').status, 0)
  gate.red()
  assert.match(r.sdlc('gate', 'demo').out, /same code passed 12/)
})

test('#76 defect 7: a new feature is told what its first request checks', () => {
  const r = makeRepo()
  const out = r.sdlc('init', 'demo', '--kind', 'brownfield').out
  assert.match(out, /## Current system/)
  assert.match(out, /Definition of done/)
  // light-prd-weight: the light lane says what only warns; the full lane names every check.
  assert.match(out, /only warn/)
  const full = r.sdlc('init', 'demo-full', '--full').out
  assert.match(full, /"A: /)
})
