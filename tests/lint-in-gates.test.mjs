// lint-in-gates: a repo that uses the plugin finds code problems when it builds, before its tests, with nobody
// setting it up, and the rules that keep stopping builds are fed back.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo } from './helpers.mjs'
import { STRICT_BUILD, buildChecks } from '../scripts/checks.mjs'
import { changedLines, runtimePath } from '../scripts/lib.mjs'
import { brokenRules, collectFriction } from '../scripts/feedback.mjs'

const RULES = '.globalconfig'
const STRICT_GATE = `${STRICT_BUILD} && dotnet test --no-build`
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
  assert.deepEqual(calls, [STRICT_BUILD.replace(/^dotnet /, '')])
})

test('AC-3 a repo that does not pass a check keeps a gate it can pass, and is told why', () => {
  const why = '/x/Cart.cs(3,5): error CA1305: The behavior could vary'
  for (const code of ['src/Cart.cs', 'src/Cart.fs']) {
    const { r, out } = setUp({ 'Shop.sln': '', [code]: 'code' }, { print: `Restored.\n${why}\n1 Error(s)`, exit: 1 })
    assert.equal(gateOf(r), 'dotnet test')
    assert.ok(out.includes(why), out)
    assert.ok(out.includes(`sdlc gate-command "${STRICT_GATE}"`), out)
  }
  // Each check is judged on its own, on every stack.
  const { r, out } = setUp({ 'package.json': JSON.stringify({ scripts: { lint: 'node -e "process.exit(1)"', typecheck: 'node -e "0"', test: 'node --test' } }) })
  assert.equal(gateOf(r), 'npm run typecheck && npm test')
  assert.match(out, /does not pass here today: npm run lint/)
})

test('AC-4 a rules file the repo already has is left alone, and only a .NET repo gets one', () => {
  assert.equal(read(setUp({ 'Shop.sln': '', [RULES]: 'is_global = true\n' }).r, RULES), 'is_global = true\n')
  assert.equal(fs.existsSync(path.join(setUp({ 'package.json': '{}' }).r.repo, RULES)), false)
})

test("AC-5 a repo's own lint and type checks run in the gate before its tests", () => {
  const { r } = setUp({ 'package.json': JSON.stringify({ scripts: { lint: 'node -e "0"', typecheck: 'node -e "0"', test: 'node --test' } }) })
  assert.equal(gateOf(r), 'npm run lint && npm run typecheck && npm test')
  // Two stacks in one repo: its own gate stays.
  assert.equal(gateOf(setUp({ 'Shop.sln': '', 'package.json': JSON.stringify({ scripts: { gate: 'node all.mjs' } }) }).r), 'npm run gate')

  const checks = (tests, files) => {
    const repo = makeRepo()
    for (const [f, text] of Object.entries(files)) repo.put(f, text)
    return buildChecks(repo.repo, tests)
  }
  const node = scripts => checks('npm test', { 'package.json': JSON.stringify({ scripts }) })
  assert.deepEqual(node({ lint: 'eslint .', pretest: 'npm run lint', test: 'vitest run' }), [], 'not twice')
  assert.deepEqual(node({ lint: 'eslint . --fix', test: 'vitest run' }), [], 'a check never rewrites files')
  assert.deepEqual(checks('pytest', { 'pyproject.toml': '[tool.ruff]\nline-length = 100\n' }), ['ruff check --no-fix .'])
  assert.deepEqual(checks('pytest', { 'ruff.toml': '' }), ['ruff check --no-fix .'])
  assert.deepEqual(checks('pytest', { 'pyproject.toml': '[project]\nname = "ruffle"\n' }), [])
  assert.deepEqual(checks('go test -v ./...', {}), ['go vet ./...'])
})

test('AC-5 a gate with lint in it leaves its test script out of the PR size, and not the files lint names', () => {
  const r = makeRepo()
  r.config({ gateCommand: 'npm run lint && npm test' })
  r.put('package.json', '{"scripts":{"lint":"eslint src/main.js","test":"node tools/run.mjs"}}\n')
  const before = changedLines(r.repo)
  r.put('tools/run.mjs', 'x\n'.repeat(40))
  assert.equal(changedLines(r.repo), before)
  r.put('src/main.js', 'x\n'.repeat(10))
  assert.ok(changedLines(r.repo) >= before + 10)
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
  const ca = '/secret/Cart.cs(3,5): error CA1305: The behavior could vary [/secret/Shop.csproj]\n  3:1  error  Use the client  no-acme-client\n/secret/A.cs(1,1): error ACME0001: ours'
  run(ca, 1)
  assert.equal(lint(), undefined, 'once is the rule doing its job')
  run(ca, 1)
  run('/x/Cart.cs(3,5): warning CA9999: seen but passing', 0)
  assert.deepEqual(lint().lines.slice(0, -1), ['CA1305 stopped the build in 2 gate runs.'])
  assert.match(lint({ detail: true }).lines.join('\n'), /no-acme-client[^]*ACME0001/)
  assert.doesNotMatch(fs.readFileSync(runtimePath(r.repo, 'audit.jsonl'), 'utf8'), /secret/)
})

test('AC-6 the rules are read from the output of each stack\'s analyzer, and a test with no code yet is not one', () => {
  assert.deepEqual(brokenRules('/x/A.cs(1,2): error CS0246: no such type [/x/A.csproj]\n/x/A.csproj : error NU1101: no package\n/x/A.cs(1,2): error CA2016: pass the token [/x/A.csproj]\n/x/T.cs(1,2): error xUnit2004: use Assert.True\n/x/A.cs(1,2): warning CA1305: only a warning'), ['CA2016', 'xUnit2004'])
  assert.deepEqual(brokenRules('/x/a.js\n  3:7  error  \'a\' is assigned a value but never used  no-unused-vars\n  4:7  warning  meh  no-var\n'), ['no-unused-vars'])
  assert.deepEqual(brokenRules('app.py:1:8: F401 [*] `os` imported but unused\nB006 Do not use mutable defaults\n --> app.py:3:9'), ['F401', 'B006'])
})
