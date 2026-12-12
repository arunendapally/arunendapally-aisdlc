// codeql-local: the local CodeQL scan reads its SARIF into one line per result, and skips cleanly with no CLI.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { plugin } from './helpers.mjs'
import { findings } from '../scripts/codeql-scan.mjs'

test('each SARIF result is one line with its rule, file and line', () => {
  const sarif = { runs: [{ results: [{ ruleId: 'js/redos', message: { text: 'slow regex' }, locations: [{ physicalLocation: { artifactLocation: { uri: 'scripts/lib.mjs' }, region: { startLine: 12 } } }] }] }] }
  assert.deepEqual(findings(sarif), ['js/redos scripts/lib.mjs:12 slow regex'])
  assert.deepEqual(findings({ runs: [{ results: [] }] }), [])
})

test('given the files a branch changes, only results in them count', () => {
  const at = (uri, ruleId) => ({ ruleId, message: { text: 'm' }, locations: [{ physicalLocation: { artifactLocation: { uri }, region: { startLine: 1 } } }] })
  const sarif = { runs: [{ results: [at('a.mjs', 'js/x'), at('b.mjs', 'js/y')] }] }
  assert.deepEqual(findings(sarif, ['b.mjs']), ['js/y b.mjs:1 m'])
})

test('with no CodeQL CLI the scan is skipped, not failed', () => {
  const r = spawnSync('node', [path.join(plugin, 'scripts', 'codeql-scan.mjs')], { encoding: 'utf8', env: { ...process.env, CODEQL_CLI: path.join(plugin, 'no-such-codeql') } })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /Local scan skipped/)
})
