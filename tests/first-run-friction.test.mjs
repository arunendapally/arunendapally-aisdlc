// first-run-friction: what stopped a new customer who followed only the README on three open-source repos.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { makeRepo } from './helpers.mjs'
import * as lib from '../scripts/lib.mjs'
import { runProof } from '../scripts/loop.mjs'

const { detectChecks, passingCount, loadConfig, toolEnv } = lib
const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const hasGo = spawnSync('go', ['version']).status === 0
const fresh = files => {
  const r = makeRepo()
  fs.rmSync(path.join(r.repo, '.ai-sdlc'), { recursive: true })
  for (const [f, text] of Object.entries(files)) r.put(f, text)
  return r
}
const config = r => JSON.parse(fs.readFileSync(path.join(r.repo, '.ai-sdlc', 'config.json'), 'utf8'))

// "sdlc" is not on any PATH, and a plugin with a bin/ folder is one claude.ai refuses to install.
test('a session starts knowing the command behind "sdlc", and whether this repo is set up', () => {
  const r = fresh({ 'go.mod': 'module x\n' })
  const command = r.hook('session-start', {}).match(/node "([^"]+sdlc\.mjs)"/)
  assert.ok(fs.existsSync(command?.[1] ?? ''), 'the banner names the script by its full path')
  assert.match(r.hook('session-start', {}), /not set up yet.*init-repo/)
  r.sdlc('init-repo')
  assert.match(r.hook('session-start', {}), /This repo uses the ai-sdlc checks kit/)
  assert.ok(!fs.existsSync(path.join(PLUGIN, 'bin')), 'claude.ai does not install a plugin that has bin/')
})

test('a customer\'s repo gets no house style of ours: an em dash is theirs to write', () => {
  const r = fresh({ 'go.mod': 'module x\n' })
  r.sdlc('init-repo')
  assert.deepEqual(loadConfig(r.repo).bannedText, [])
  assert.doesNotMatch(fs.readFileSync(path.join(r.repo, '.claude/rules/ai-sdlc.md'), 'utf8'), /em dash/)
  assert.equal(r.tool('Write', { file_path: path.join(r.repo, 'README.md'), content: 'a \u2014 b' }).decision, 'allow')
})

test('the project\'s own virtual environment runs the checks, also from a worktree, unless one is active', () => {
  const r = fresh({ 'pyproject.toml': '[project]\nname = "x"\n' })
  const bin = path.join(r.repo, '.venv', process.platform === 'win32' ? 'Scripts' : 'bin')
  fs.mkdirSync(bin, { recursive: true })
  const first = env => (env.PATH ?? env.Path).split(path.delimiter)[0]
  assert.equal(first(toolEnv(r.repo, { PATH: '/usr/bin' })), bin)
  assert.equal(first(toolEnv(r.repo, { PATH: '/usr/bin', VIRTUAL_ENV: '/other' })), '/usr/bin')
  r.git('worktree', 'add', '-q', '-b', 'side', path.join(r.repo, 'wt'))
  assert.equal(fs.realpathSync(first(toolEnv(path.join(r.repo, 'wt'), { PATH: '/usr/bin' }))), fs.realpathSync(bin))
  // An editable install in that environment is the main checkout's: the worktree's own code comes first.
  fs.copyFileSync(path.join(r.repo, 'pyproject.toml'), path.join(r.repo, 'wt', 'pyproject.toml'))
  assert.equal(toolEnv(path.join(r.repo, 'wt'), {}).PYTHONPATH.split(path.delimiter)[0], path.join(r.repo, 'wt', 'src'))
  assert.equal(toolEnv(r.repo, {}).PYTHONPATH, undefined, 'the main checkout is left as it is')
})

test('a Python file the build wrote and git ignores is in the new worktree and in the proof\'s base copy', () => {
  const r = makeRepo()
  r.put('.gitignore', '_version.py\n.venv/\n')
  r.put('src/pkgx/__init__.py', 'V = 1\n')
  r.put('pyproject.toml', '[project]\nname = "pkgx"\n')
  r.git('add', '-A')
  r.git('commit', '-qm', 'base')
  r.git('branch', '-f', 'main')
  r.put('src/pkgx/_version.py', 'V = 1\n')
  r.put('.venv/lib/x.py', '')
  assert.equal(r.sdlc('worktree', 'task', 'bump').status, 0)
  const wt = path.join(r.repo, '.claude', 'worktrees', 'bump')
  assert.ok(fs.existsSync(path.join(wt, 'src/pkgx/_version.py')))
  assert.ok(!fs.existsSync(path.join(wt, '.venv')))
  // This test passes with the base code, so the proof must refuse it: a base without the file would fail and hide that.
  r.put('specs/demo/acceptance.feature', 'Feature: demo\n\n  @AC-1 @R1\n  Scenario: x\n    Given a\n    When b\n    Then c\n')
  r.put('tests/test_v.py', '# demo AC-1\n')
  const check = 'node -e "process.exit(require(\'fs\').existsSync(\'src/pkgx/_version.py\') ? 0 : 1)" {files}'
  const { ok, problems } = runProof(r.repo, { feature: 'demo', lane: 'light' }, {}, { ...loadConfig(r.repo), proofCommand: check })
  assert.equal(ok, false)
  assert.match(problems.join(), /passed against the base code/)
})

test('a stack init-repo does not know is said out loud, with what to set', () => {
  const r = fresh({ 'Cargo.toml': '[package]\nname = "x"\n' })
  const { out } = r.sdlc('init-repo')
  assert.match(out, /No test command was found/)
  assert.match(out, /sdlc gate-command/)
})

test('the setup itself is not called code without a spec', () => {
  const r = fresh({ 'go.mod': 'module x\n' })
  r.git('add', '-A')
  r.git('commit', '-qm', 'a repo')
  r.git('branch', '-f', 'main')
  r.sdlc('init-repo', '--ci')
  const stop = () => spawnSync('node', [path.join(PLUGIN, 'scripts/hooks/stop.mjs')], { cwd: r.repo, input: JSON.stringify({ cwd: r.repo, hook_event_name: 'Stop' }), encoding: 'utf8' }).stdout
  assert.equal(stop(), '')
  r.put('main.go', 'package main\n')
  assert.match(stop(), /main\.go/)
  fs.rmSync(path.join(r.repo, 'main.go'))
  fs.rmSync(lib.runtimePath(r.repo, 'no-spec-said.json'))
  r.put('.github/workflows/ai-sdlc-gate.yml', 'on: push\n')
  assert.match(stop(), /ai-sdlc-gate\.yml/, 'a kit file that was changed is work like any other')
})

test('work opened without its request can still take it as the intent', () => {
  const r = makeRepo()
  r.say('Please add a Commau function that prints values above the int64 maximum with commas')
  assert.match(r.sdlc('init', 'commau').out, /sdlc init commau --request <n>/)
  const out = r.sdlc('init', 'commau', '--request', '1')
  assert.equal(out.status, 0, out.out)
  assert.match(r.state('commau').intent.change, /Commau/)
  assert.notEqual(r.sdlc('init', 'commau', '--request', '1').status, 0, 'an intent is never replaced')
})

test('publishing a package is a person\'s step in every stack, not only npm', () => {
  const r = fresh({ 'Cargo.toml': '' })
  r.sdlc('init-repo')
  const { deny } = JSON.parse(fs.readFileSync(path.join(r.repo, '.claude/settings.json'), 'utf8')).permissions
  for (const c of ['cargo publish', 'uv publish', 'poetry publish', 'twine upload dist/*', 'gem push x.gem', 'dotnet nuget push x.nupkg', 'pnpm publish', 'yarn npm publish']) {
    assert.equal(r.tool('Bash', { command: c }).decision, 'deny', c)
    assert.ok(deny.some(d => `Bash(${c}`.startsWith(d.replace(/:\*\)$/, ''))), `no permission rule for ${c}`)
  }
  for (const c of ['cargo publish --dry-run', 'cargo test', 'uv run pytest', 'dotnet publish -c Release']) assert.notEqual(r.tool('Bash', { command: c }).decision, 'deny', c)
})

test('a Go gate counts the tests that passed', () => {
  assert.equal(passingCount('=== RUN   TestA\n--- PASS: TestA (0.00s)\n    --- PASS: TestA/one (0.00s)\n--- SKIP: TestB (0.00s)\nPASS\nok  \tx\t0.01s\n'), 2)
  assert.equal(passingCount('--- PASS: TestA (0.00s)\nok x\nTests: 40 passed, 40 total\n'), 41, 'another runner in the gate still counts')
  const r = fresh({ 'go.mod': 'module x\n' })
  r.sdlc('init-repo')
  assert.match(config(r).gateCommand, /go test -v \.\/\.\.\.$/)
})

const GO = 'package sum\n\nimport "testing"\n\n'
const HONEST = 'func TestSub(t *testing.T) {\n\tif Sub(3, 1) != 2 {\n\t\tt.Fatal("no")\n\t}\n}\n'
const EMPTY = 'func TestNil(t *testing.T) {\n\tif Add(1, 1) != 2 {\n\t\tt.Fatal("no")\n\t}\n}\n'
const proveGo = (files, module = 'x', opts = {}) => {
  const r = makeRepo()
  r.put('go.mod', `module ${module}\n\ngo 1.21\n`)
  r.put('sum/sum.go', 'package sum\n\nfunc Add(a, b int) int { return a + b }\n')
  r.git('add', '-A')
  r.git('commit', '-qm', 'base')
  r.git('branch', '-f', 'main')
  const scenario = n => `\n  @AC-${n} @R1\n  Scenario: x\n    Given a\n    When b\n    Then c\n`
  r.put('specs/demo/acceptance.feature', `Feature: demo\n${scenario(1)}${JSON.stringify(files).includes('AC-2') ? scenario(2) : ''}`)
  r.put('sum/sub.go', 'package sum\n\nfunc Sub(a, b int) int { return a - b }\n')
  for (const [f, text] of Object.entries(files)) r.put(f, text)
  return runProof(r.repo, { feature: 'demo', lane: 'light' }, opts, { ...loadConfig(r.repo), ...detectChecks(r.repo) })
}

for (const [what, files, refused, module] of [
  ['an honest test passes', { 'sum/a_test.go': `${GO}// demo AC-1\n${HONEST}` }, null],
  ['a test of old code is refused', { 'sum/a_test.go': `${GO}// demo AC-1\n${EMPTY}` }, /passed against the base code/],
  ['a test of old code is refused beside an honest one in its package', { 'sum/a_test.go': `${GO}// demo AC-1\n${HONEST}`, 'sum/b_test.go': `${GO}// demo AC-2\n${EMPTY}` }, /^AC-2: the run passed/],
  ['a test of old code is refused when it needs a new helper file', { 'sum/a_test.go': `${GO}// demo AC-1\nfunc TestNil(t *testing.T) { check(t, Add(1, 1)) }\n`, 'sum/helper_test.go': `${GO}func check(t *testing.T, n int) {\n\tif n != 2 {\n\t\tt.Fatal("no")\n\t}\n}\n` }, /passed against the base code/],
  ['a test of old code is refused beside a new test file that traces nothing', { 'sum/a_test.go': `${GO}// demo AC-1\n${EMPTY}`, 'sum/z_test.go': `${GO}${HONEST}` }, /passed against the base code/],
  ['a file whose tests never run is refused', { 'sum/a_test.go': `${GO}type S struct{}\n\n// demo AC-1\nfunc (s S) TestSub(t *testing.T) { _ = Sub(3, 1) }\n` }, /did not pass on this branch when run on its own/],
  ['an honest test of a new package in the same module passes', { 'foo/foo.go': 'package foo\n\nfunc F() int { return 1 }\n', 'tests/foo_test.go': 'package tests\n\nimport (\n\t"testing"\n\n\t"github.com/me/x/foo"\n)\n\n// demo AC-1\nfunc TestF(t *testing.T) {\n\tif foo.F() != 1 {\n\t\tt.Fatal("no")\n\t}\n}\n' }, null, 'github.com/me/x'],
]) {
  test(`a Go repo proves its tests with nothing set by a person: ${what}`, { skip: !hasGo }, () => {
    const { ok, problems } = proveGo(files, module)
    assert.equal(ok, !refused, problems.join())
    if (refused) assert.match(problems.join(), refused)
  })
}

test('a Go bug fix\'s repro of old code is refused when it needs a new helper file', { skip: !hasGo }, () => {
  const files = { 'sum/a_test.go': `${GO}func TestNil(t *testing.T) { check(t, Add(1, 1)) }\n`, 'sum/helper_test.go': `${GO}func check(t *testing.T, n int) {\n\tif n != 2 {\n\t\tt.Fatal("no")\n\t}\n}\n` }
  const { ok, problems } = proveGo(files, 'x', { files: ['sum/a_test.go'] })
  assert.equal(ok, false)
  assert.match(problems.join(), /passed against the base code/)
})
