// What the gate and the proof get wrong on real repos: a Python repo installed into its own venv (issue #138),
// a gate that runs two kinds of test runner (issue #139), and a skipped test taken for a proof (issue #89).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { makeRepo } from './helpers.mjs'
import { passingCount } from '../scripts/lib.mjs'

// "pip install -e ." leaves a .pth file that puts this checkout at the end of Python's path, whatever folder a
// test runs in. This runner does the same, then runs the test files it is given.
const python = (r, layout) => {
  const runner = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ai-sdlc-py-')), 'run.py')
  fs.writeFileSync(runner, `import sys, runpy\nsys.path.append(${JSON.stringify(path.join(r.repo, layout))})\nfor f in sys.argv[1:]: runpy.run_path(f)\n`)
  r.config({ proofCommand: `python3 "${runner}" {files}` })
}
const layouts = { flat: '', src: 'src' }

for (const [name, at] of Object.entries(layouts)) {
  test(`#138: a Python repo with a ${name} layout, installed into its own venv, proves an honest test`, () => {
    const r = makeRepo()
    const pkg = path.join(at, 'shop', '__init__.py')
    r.git('checkout', '-q', 'main')
    r.put('pyproject.toml', '[project]\nname = "shop"\n')
    r.put(pkg, 'def price(n): return n\n')
    r.git('add', '-A')
    r.git('commit', '-q', '-m', 'the shop')
    r.git('checkout', '-q', 'feature/demo')
    r.git('merge', '-q', 'main')
    python(r, at)
    r.sdlc('bug', 'demo')
    r.put(pkg, 'def price(n): return n * 2\n')
    r.put('tests/test_price.py', 'from shop import price\nassert price(2) == 4\n')
    const good = r.sdlc('proof', 'demo', '--files', 'tests/test_price.py')
    assert.equal(good.status, 0, good.out)
    r.put('tests/test_same.py', 'from shop import price\nassert price(0) == 0\n')
    const same = r.sdlc('proof', 'demo', '--files', 'tests/test_same.py')
    assert.match(same.out, /the run passed against the base code/, 'a test the change does not matter to is still refused')
  })
}

test('#139: different runners in one gate command are added up, their other lines are not', () => {
  const vitest = ' Test Files  2 passed (2)\n      Tests  12 passed (12)\n'
  const jest = 'Test Suites: 2 passed, 2 total\nTests:       7 passed, 7 total\nSnapshots:   3 passed, 3 total\n'
  const pytest = '===== 1 skipped, 5 passed in 0.10s =====\n'
  const node = '✔ lets 3 passed items through (1ms)\nℹ tests 4\nℹ pass 4\n'
  const net = 'Passed!  - Failed:     0, Passed:     6, Skipped:     0, Total: 6 - A.dll (net8.0)\n'
  for (const [out, count] of [[vitest + pytest, 17], [pytest + vitest, 17], [jest + pytest, 12], [node + pytest, 9], [net + jest, 13], [vitest + '  9 passing (1s)\n', 21],
    ['test result: ok. 8 passed; 0 failed\n' + vitest, 20]]) assert.equal(passingCount(out), count, out)
})

test('#89: a test that was skipped here proves nothing', () => {
  const r = makeRepo()
  r.config({ proofCommand: 'node --test {files}' })
  r.sdlc('bug', 'demo')
  r.put('src/greet.cjs', "module.exports = () => 'hi'\n")
  r.put('tests/greet.test.cjs', "const { test } = require('node:test')\nconst greet = require('../src/greet.cjs')\ntest('greets', { skip: !process.env.NO_SUCH_KEY }, () => greet())\n")
  const out = r.sdlc('proof', 'demo', '--files', 'tests/greet.test.cjs')
  assert.equal(out.status, 1, out.out)
  assert.match(out.out, /skipped/)
})

test('#89: with a report, one skipped criterion is named beside one that ran', () => {
  const r = makeRepo()
  r.config({ proofCommand: 'node --test --test-reporter=junit --test-reporter-destination={report} {files}' })
  r.sdlc('init', 'demo')
  const scenario = n => `  @R1 @AC-${n} @unit\n  Scenario: S${n}\n    Given a\n    When b\n    Then c${n}\n\n`
  r.put('specs/demo/acceptance.feature', `Feature: F\n  As a user\n  I want x\n  So that y\n\n${scenario(1)}${scenario(2)}`)
  r.put('src/greet.cjs', "module.exports = () => 'hi'\n")
  r.put('tests/demo.test.cjs', "const { test } = require('node:test')\nconst greet = () => require('../src/greet.cjs')()\ntest('demo AC-1 greets', greet)\ntest('demo AC-2 greets', { skip: !process.env.NO_SUCH_KEY }, greet)\n")
  const out = r.sdlc('proof', 'demo')
  assert.equal(out.status, 1, out.out)
  assert.match(out.out, /AC-2: .*skipped/)
  assert.doesNotMatch(out.out, /AC-1:/)
})
