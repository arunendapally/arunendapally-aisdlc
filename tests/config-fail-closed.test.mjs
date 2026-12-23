// A config a person mistyped (a trailing comma) must not switch the guards off. Before the fix,
// loadConfig threw, the pre-tool hook exited 1, and Claude Code ran the tool anyway: every guard failed open.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'

test('a config that does not parse keeps the guards on and says what to fix', () => {
  const r = makeRepo()
  r.put('.ai-sdlc/config.json', '{ "gateCommand": "npm test", }\n')
  const push = r.tool('Bash', { command: 'git push origin main' })
  assert.equal(push.decision, 'deny', 'a push to main is still refused')
  const edit = r.tool('Write', { file_path: `${r.repo}/src/a.js`, content: 'x' })
  assert.equal(edit.decision, 'deny', 'no writes until a person fixes the config')
  assert.match(edit.reason, /config\.json does not parse/)
  assert.equal(r.tool('Read', { file_path: `${r.repo}/README.md` }).decision, 'allow', 'reading still works')
  const status = r.sdlc('status')
  assert.notEqual(status.status, 0)
  assert.match(status.out, /config\.json does not parse/)
  assert.doesNotMatch(status.out, /at loadConfig|SyntaxError: Expected/, 'a message, not a stack trace')
})

// The guard no longer reads feature state (guard-permissions), so the crash here is a config value of the
// wrong type, which parses but cannot be matched.
test('any guard crash, such as a config value of the wrong type, refuses all but reads', () => {
  const r = makeRepo()
  r.config({ denyPaths: [null] })
  const edit = r.tool('Write', { file_path: `${r.repo}/src/a.js`, content: 'x' })
  assert.equal(edit.decision, 'deny')
  assert.match(edit.reason, /The guard failed/)
  assert.equal(r.tool('Read', { file_path: `${r.repo}/README.md` }).decision, 'allow')
})
