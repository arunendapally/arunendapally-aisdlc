// lint-rules: every rule this repo added catches the mistake it names, and lint runs before the tests.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ESLint } from 'eslint'
import { rules } from '../eslint.config.mjs'

const BAD = {
  eqeqeq: 'export const f = a => a == 0',
  'array-callback-return': 'export const f = a => a.map(x => { x + 1 })',
  'no-template-curly-in-string': 'export const f = "hi $' + '{name}"',
  'no-eval': "eval('1')",
  'no-implied-eval': "setTimeout('go()', 1)",
  'no-new-func': "export const f = new Function('return 1')",
  'no-var': 'export var a = 1',
  'no-unused-vars': 'const a = 1',
  'no-restricted-imports': "import 'chalk'",
  'no-restricted-syntax': "export const f = async t => { t.test('x', () => {}) }",
}
const eslint = new ESLint({ cwd: fileURLToPath(new URL('..', import.meta.url)) })
const caught = async code => (await eslint.lintText(code, { filePath: 'scripts/sample.mjs' }))[0].messages.map(m => m.ruleId)

test('every rule has a bad example, and catches it', async () => {
  assert.deepEqual(Object.keys(BAD).sort(), Object.keys(rules).filter(r => rules[r] !== 'off').sort())
  for (const [rule, code] of Object.entries(BAD)) assert.ok((await caught(code)).includes(rule), `${rule} missed: ${code}`)
})

test('a subtest started in a forEach is caught too', async () => {
  assert.deepEqual(await caught("export const f = (t, a) => a.forEach(x => t.test(x, () => {}))"), ['no-restricted-syntax'])
})

test('the allowed forms pass', async () => {
  assert.deepEqual(await caught("export const f = async (t, a) => { await t.test('x', () => {}); return a == null }"), [])
  assert.deepEqual(await caught('export const f = ({ key, ...rest }) => rest'), [])
  assert.deepEqual(await caught("import 'node:fs'\nimport './lib.mjs'\nimport '../evals/agents.mjs'"), [])
})

test('npm test lints first, so a finding stops the build before the tests', () => {
  const { scripts } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.match(scripts.pretest, /npm run lint/)
  assert.match(scripts.lint, /eslint \. --max-warnings 0$/)
})
