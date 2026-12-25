// lint-in-gates: a repo that uses the plugin finds code problems when it builds, before its tests, with nobody
// setting it up, and the rules that keep stopping builds are fed back.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo } from './helpers.mjs'
import { STRICT_GATE } from '../scripts/dotnet.mjs'
import { detectChecks, runtimePath } from '../scripts/lib.mjs'
import { brokenRules, collectFriction } from '../scripts/feedback.mjs'

const RULES = '.globalconfig'
const read = (r, f) => fs.readFileSync(path.join(r.repo, f), 'utf8')
const gateOf = r => JSON.parse(read(r, '.ai-sdlc/config.json')).gateCommand

// Set up a repo the plugin has never seen. build is what a stand-in "dotnet build" prints and exits with.
function setUp(files, build = { print: '', exit: 0 }) {
  const r = makeRepo()
  fs.rmSync(path.join(r.repo, '.ai-sdlc'), { recursive: true })
  for (const [f, text] of Object.entries(files)) r.put(f, text)
  const bin = path.join(r.repo, '..', `bin-${path.basename(r.repo)}`)
  fs.mkdirSync(bin)
  const js = path.join(bin, 'fake.cjs')
  fs.writeFileSync(js, `require('fs').appendFileSync(${JSON.stringify(path.join(bin, 'calls'))}, process.argv.slice(2).join(' ') + '\\n')\nconsole.log(${JSON.stringify(build.print)})\nprocess.exit(${build.exit})\n`)
  fs.writeFileSync(path.join(bin, 'dotnet'), `#!/bin/sh\nexec node "${js}" "$@"\n`, { mode: 0o755 })
  fs.writeFileSync(path.join(bin, 'dotnet.cmd'), `@node "${js}" %*\r\n`)
  const PATH = process.env.PATH
  process.env.PATH = bin + path.delimiter + PATH
  try {
    const out = r.sdlc('init-repo')
    assert.equal(out.status, 0, out.out)
    return { r, out: out.out, calls: fs.existsSync(path.join(bin, 'calls')) ? fs.readFileSync(path.join(bin, 'calls'), 'utf8').trim().split('\n') : [] }
  } finally {
    process.env.PATH = PATH
    fs.rmSync(bin, { recursive: true, force: true })
  }
}

test('AC-1 a new .NET repo gets the rules file, and its gate fails on every finding before it runs a test', () => {
  const { r, calls } = setUp({ 'Shop.sln': '' })
  assert.equal(gateOf(r), STRICT_GATE)
  assert.deepEqual(calls, [], 'with no code yet there is nothing to try')
  // Every rule says why it is there, and an incremental build would hide the warnings of a project already built.
  const lines = read(r, RULES).split('\n')
  lines.forEach((l, i) => { if (/^dotnet_/.test(l)) assert.match(lines[i - 1], /^# /, `${l} has no reason`) })
  assert.match(STRICT_GATE, /^dotnet build --no-incremental -warnaserror .*&& dotnet test --no-build$/)
})

test('AC-2 a .NET repo whose code is clean gets the strict gate, proved by running the build once', () => {
  const { r, calls } = setUp({ 'Shop.sln': '', 'src/Cart.cs': 'class Cart {}' })
  assert.equal(gateOf(r), STRICT_GATE)
  assert.deepEqual(calls, [STRICT_GATE.split(' && ')[0].replace(/^dotnet /, '')])
})

test('AC-3 a .NET repo with findings of its own keeps a gate it can pass, and is told how many there are', () => {
  const line = n => `/x/Cart.cs(${n},5): error CA1305: The behavior could vary [/x/Shop.csproj]`
  const found = setUp({ 'Shop.sln': '', 'src/Cart.cs': 'class Cart {}' }, { print: [line(3), line(9), line(9)].join('\n'), exit: 1 })
  assert.equal(gateOf(found.r), 'dotnet test')
  assert.match(found.out, /already has 2 compiler or analyzer findings/)
  const broken = setUp({ 'Shop.sln': '', 'src/Cart.cs': 'class Cart {}' }, { print: 'no SDK', exit: 1 })
  assert.equal(gateOf(broken.r), 'dotnet test')
  assert.match(broken.out, /strict build could not run here/)
})

test('AC-4 a rules file the repo already has is left alone, and only a .NET repo gets one', () => {
  assert.equal(read(setUp({ 'Shop.sln': '', [RULES]: 'is_global = true\n' }).r, RULES), 'is_global = true\n')
  assert.equal(fs.existsSync(path.join(setUp({ 'package.json': '{}' }).r.repo, RULES)), false)
})

test("AC-5 a repo's own lint and type checks run in the gate before its tests", () => {
  const gate = files => {
    const r = makeRepo()
    for (const [f, text] of Object.entries(files)) r.put(f, text)
    return detectChecks(r.repo).gateCommand
  }
  const node = scripts => gate({ 'package.json': JSON.stringify({ scripts }) })
  assert.equal(node({ lint: 'eslint .', typecheck: 'tsc --noEmit', test: 'vitest run' }), 'npm run lint && npm run typecheck && npm test')
  assert.equal(node({ lint: 'eslint .', pretest: 'npm run lint', test: 'vitest run' }), 'npm test', 'not twice')
  assert.equal(node({ lint: 'eslint . --fix', test: 'vitest run' }), 'npm test', 'a check never rewrites files')
  assert.equal(node({ lint: 'eslint .', gate: 'make all', test: 'vitest run' }), 'npm run gate')
  assert.equal(node({ lint: 'eslint .' }), '', 'lint alone is not a gate: it proves no behaviour')
  assert.equal(gate({ 'pyproject.toml': '[tool.ruff]\nline-length = 100\n' }), 'ruff check . && pytest')
  assert.equal(gate({ 'requirements.txt': 'pytest\n', 'ruff.toml': '' }), 'ruff check . && pytest')
  assert.equal(gate({ 'pyproject.toml': '[project]\nname = "ruffle"\n' }), 'pytest')
  assert.equal(gate({ 'go.mod': 'module x\n' }), 'go vet ./... && go test ./...')
})

test('AC-6 rules that stop the build again and again are fed back by name', () => {
  const r = makeRepo()
  r.config({ gateCommand: 'node gate.cjs' })
  r.sdlc('task', 'demo')
  const run = (print, exit) => {
    r.put('gate.cjs', `console.log(${JSON.stringify(print)})\nprocess.exit(${exit})\n`)
    r.sdlc('gate', 'demo')
  }
  const lint = opts => collectFriction(r.repo, { since: '2000', ...opts }).find(f => f.key === 'lint')
  const ca = '/secret/Cart.cs(3,5): error CA1305: The behavior could vary [/secret/Shop.csproj]\n  3:1  error  Use the client  acme/no-fetch'
  run(ca, 1)
  assert.equal(lint(), undefined, 'once is the rule doing its job')
  run(ca, 1)
  run('/x/Cart.cs(3,5): warning CA9999: seen but passing', 0)
  assert.deepEqual(lint().lines.slice(0, -1), ['CA1305 stopped the build in 2 gate runs.'])
  assert.match(lint({ detail: true }).lines.join('\n'), /acme\/no-fetch/)
  assert.doesNotMatch(fs.readFileSync(runtimePath(r.repo, 'audit.jsonl'), 'utf8'), /secret/)
})

test('AC-6 the rules are read from the output of each stack\'s analyzer, and a test with no code yet is not one', () => {
  assert.deepEqual(brokenRules('/x/A.cs(1,2): error CS0246: no such type [/x/A.csproj]\n/x/A.csproj : error NU1101: no package\n/x/A.cs(1,2): error CA2016: pass the token [/x/A.csproj]'), ['CA2016'])
  assert.deepEqual(brokenRules('/x/a.js\n  3:7  error  \'a\' is assigned a value but never used  no-unused-vars\n  4:7  warning  meh  no-var\n'), ['no-unused-vars'])
  assert.deepEqual(brokenRules('app.py:1:8: F401 [*] `os` imported but unused\nB006 Do not use mutable defaults\n --> app.py:3:9'), ['F401', 'B006'])
})
