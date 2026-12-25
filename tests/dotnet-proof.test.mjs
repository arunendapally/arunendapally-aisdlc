// The .NET test proof (issue #158): a new .NET repo proves its tests with nobody setting a command. A stand-in
// for dotnet runs here, since CI needs neither the SDK nor NuGet: it "compiles" a project's files (each names
// the product file it uses) and writes the .trx that dotnet writes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo } from './helpers.mjs'
import { runProof } from '../scripts/loop.mjs'
import { detectChecks } from '../scripts/lib.mjs'
import { classFilter, judgeDotnet, needs, readTrx } from '../scripts/dotnet.mjs'

const FAKE = `const fs = require('fs'), path = require('path')
const [, project, , filter, , , , out] = process.argv.slice(2)
const dir = path.dirname(path.resolve(project))
const refs = [...fs.readFileSync(project, 'utf8').matchAll(/Include="(.+?)"/g)].map(m => path.dirname(path.join(dir, m[1])))
const sources = [dir, ...refs].flatMap(d => fs.readdirSync(d).filter(f => f.endsWith('.cs')).map(f => [path.join(d, f), fs.readFileSync(path.join(d, f), 'utf8')]))
const broken = sources.filter(([, t]) => [...t.matchAll(/\\/\\/ uses (\\S+)/g)].some(m => !fs.existsSync(m[1])))
for (const [f] of broken) console.log(f + '(3,5): error CS0246: The type could not be found')
if (broken.length) process.exit(1)
const mine = sources.filter(([, t]) => filter.includes('.' + t.match(/class (\\w+)/)?.[1] + '.'))
const ran = mine.flatMap(([, t]) => [...t.matchAll(/\\/\\/ test "(.+?)" (\\S+) (\\w+)/g)].map(m => [m[1], fs.existsSync(m[2]) && fs.readFileSync(m[2], 'utf8').includes(m[3])]))
fs.writeFileSync(path.join(out, 'r.trx'), ran.map(([n, ok]) => '<UnitTestResult testName="' + n + '" outcome="' + (ok ? 'Passed' : 'Failed') + '" />').join(''))
process.exit(ran.some(r => !r[1]) ? 1 : 0)
`
const feature = (...acs) => `Feature: F\n\n${acs.map(n => `  @R1 @AC-${n} @unit\n  Scenario: S${n}\n    Given a\n    When b\n    Then c\n`).join('\n')}`
const cs = (name, ...lines) => `namespace Shop.Tests;\npublic class ${name}\n{\n${lines.join('\n')}\n}\n`

// A .NET repo whose main branch holds an old product file and a test project; put() adds this branch's work.
function shop(work, proof = {}) {
  const r = makeRepo()
  r.git('checkout', '-q', 'main')
  r.put('Shop.sln', '')
  r.put('src/Old.cs', 'health')
  r.put('tests/Shop.Tests/Shop.Tests.csproj', '<Project />')
  r.git('add', '-A')
  r.git('commit', '-q', '-m', 'the shop')
  r.git('checkout', '-q', 'feature/demo')
  r.git('merge', '-q', 'main')
  for (const [f, text] of Object.entries(work)) text === null ? fs.rmSync(path.join(r.repo, f)) : r.put(f, text)
  const bin = path.join(r.repo, '..', `bin-${path.basename(r.repo)}`)
  fs.mkdirSync(bin)
  fs.writeFileSync(path.join(bin, 'fake.cjs'), FAKE)
  fs.writeFileSync(path.join(bin, 'dotnet'), `#!/bin/sh\nexec node "${path.join(bin, 'fake.cjs')}" "$@"\n`, { mode: 0o755 })
  fs.writeFileSync(path.join(bin, 'dotnet.cmd'), `@node "${path.join(bin, 'fake.cjs')}" %*\r\n`)
  const PATH = process.env.PATH
  process.env.PATH = bin + path.delimiter + PATH
  try {
    return { r, result: runProof(r.repo, { feature: 'demo', lane: 'light' }, proof, { specsDir: 'specs', prLineExcludes: [], protectedBranches: ['main'], ...detectChecks(r.repo) }) }
  } finally {
    process.env.PATH = PATH
    fs.rmSync(bin, { recursive: true, force: true })
  }
}

test('a new .NET repo gets its gate and its proof with nobody asked', () => {
  const r = makeRepo()
  fs.rmSync(path.join(r.repo, '.ai-sdlc'), { recursive: true })
  r.put('Shop.sln', '')
  const out = r.sdlc('init-repo')
  assert.equal(out.status, 0, out.out)
  assert.doesNotMatch(out.out, /No proof check is known/)
  const cfg = JSON.parse(fs.readFileSync(path.join(r.repo, '.ai-sdlc', 'config.json'), 'utf8'))
  assert.match(cfg.gateCommand, / && dotnet test --no-build$/)
  assert.match(cfg.proofCommand, /^dotnet test \{project\} --filter \{classes\}/)
})

test('each criterion is judged by the tests that name it', () => {
  const { r, result } = shop({
    'specs/demo/acceptance.feature': feature(1, 2),
    'src/Cart.cs': 'cart',
    'tests/Shop.Tests/CartTests.cs': cs('CartTests', '// demo', '// test "AC-1 adds to the cart" src/Cart.cs cart', '// test "AC-2 is healthy" src/Old.cs health'),
  })
  assert.deepEqual(result.problems, ['AC-2: its tests passed against the base code, so they do not depend on this change'])
  assert.equal(result.perTest, true)
  assert.equal(r.git('worktree', 'list').trim().split('\n').length, 1, 'both throwaway checkouts are gone')
})

test('a test that does not compile on the base code proves its own file only', () => {
  const work = {
    'specs/demo/acceptance.feature': feature(1, 2),
    'src/Cart.cs': 'cart',
    // The test names the helper; only the helper names the new product code.
    'tests/Shop.Tests/CartHelper.cs': 'namespace Shop.Tests;\npublic static class CartHelper { }\n// uses src/Cart.cs\n',
    'tests/Shop.Tests/CartTests.cs': cs('CartTests', '// demo', 'CartHelper helper;', '// test "AC-1 adds" src/Cart.cs cart'),
    'tests/Shop.Tests/OldTests.cs': cs('OldTests', '// demo', '// test "AC-2 is healthy" src/Old.cs health'),
  }
  assert.deepEqual(shop(work).result.problems, ['AC-2: its tests passed against the base code, so they do not depend on this change'])
  work['specs/demo/acceptance.feature'] = feature(1)
  assert.equal(shop(work).result.ok, true)
})

test('a project file the test does not use proves nothing for it', () => {
  const { result } = shop({
    'specs/demo/acceptance.feature': feature(1),
    'src/Cart.cs': 'cart',
    'tests/Shop.Tests/CartTests.cs': cs('CartTests', '    private record Row(int A);', 'foreach (var record in rows)', '// uses src/Cart.cs'),
    'tests/Shop.Tests/OldTests.cs': cs('OldTests', '// demo', '    private record Row(int A);', 'foreach (var row in rows)', '// test "AC-1 is healthy" src/Old.cs health'),
  })
  assert.match(result.problems[0], /^AC-1: its tests passed against the base code/)
})

test('a helper project comes with the tests that use it, and a product named Contest does not', () => {
  const work = (ref, folder) => ({
    'specs/demo/acceptance.feature': feature(1),
    'src/Cart.cs': 'cart',
    'tests/Shop.Tests/Shop.Tests.csproj': `<ProjectReference Include="${ref}" />`,
    'tests/Shop.Tests/CartTests.cs': cs('CartTests', '// demo', 'Fake fake;', '// test "AC-1 adds" src/Cart.cs cart'),
    [`${folder}/Fake.cs`]: 'public class Fake { }\n// uses src/Cart.cs\n',
    [`${folder}/Unused.cs`]: 'public class Unused { }\n',
    [`${folder}/Any.csproj`]: '<Project />',
  })
  assert.deepEqual(shop(work('../TestSupport/Any.csproj', 'tests/TestSupport')).result.problems, [])
  // On the base the Contest folder is missing, so the stand-in stops for a reason that is not the tests' own.
  assert.match(shop(work('../../src/Contest/Any.csproj', 'src/Contest')).result.problems[0], /stopped before any test ran/)
})

test('build settings come with the tests, and a file this branch deleted is not there', () => {
  const spec = { 'specs/demo/acceptance.feature': feature(1) }
  const file = 'tests/Shop.Tests/CartTests.cs'
  const settings = shop({ ...spec, 'Directory.Packages.props': 'cart', [file]: cs('CartTests', '// demo', '// uses Directory.Packages.props', '// test "AC-1 adds" src/Old.cs health') })
  assert.match(settings.result.problems[0], /passed against the base code/)
  const deleted = shop({ ...spec, 'src/Old.cs': null, [file]: cs('CartTests', '// demo', '// test "AC-1 adds" src/Old.cs health') })
  assert.match(deleted.result.problems[0], /no passing run on this branch/)
})

test('tests that fail, or that dotnet test does not run, on this branch prove nothing', () => {
  const spec = { 'specs/demo/acceptance.feature': feature(1) }
  const file = 'tests/Shop.Tests/CartTests.cs'
  assert.match(shop({ ...spec, [file]: cs('CartTests', '// demo', '// test "AC-1 is healthy" src/Old.cs health', '// test "AC-1 adds" src/Cart.cs cart') }).result.problems[0], /no passing run on this branch/)
  assert.match(shop({ ...spec, [file]: cs('CartTests', '// demo AC-1') }).result.problems[0], /ran none of its tests/)
  assert.match(shop({ ...spec, 'tests/unit/CartTests.cs': cs('CartTests', '// demo AC-1') }).result.problems[0], /is in no \.csproj project/)
})

test('a repro named with --files is proved the same way', () => {
  const file = 'tests/Shop.Tests/CartTests.cs'
  const { result } = shop({ 'src/Cart.cs': 'cart', [file]: cs('CartTests', '// test "keeps the item" src/Cart.cs cart') }, { files: [file] })
  assert.equal(result.ok, true, result.problems.join())
  assert.deepEqual(result.acs, ['the repro'])
})

test('a base run that stops for any other reason than the code under test is not red', () => {
  const kept = ['tests/Shop.Tests/CartTests.cs']
  const verdict = output => judgeDotnet('AC-1', { green: { cases: [{ name: 'AC-1 adds', passed: true }] }, base: { cases: [], output }, kept }).red
  assert.equal(verdict('/t/tests/Shop.Tests/CartTests.cs(9,5): error CS0246: no Cart [/t/x.csproj]'), true)
  assert.equal(verdict('C:\\t\\tests\\Shop.Tests\\CartTests.cs(9,5): error CS0246: no Cart [C:\\t\\x.csproj]'), true)
  assert.equal(verdict('/t/src/Old.cs(9,5): error CS1002: ; expected [/t/x.csproj]'), false, 'the base code itself is broken')
  assert.equal(verdict('/t/x.csproj : error NU1101: Unable to find package Moq'), false, 'a missing package')
  assert.equal(verdict('dotnet: not found'), false)
  const both = red => ({ cases: [{ name: 'AC_1_adds', passed: true, red: false }, { name: 'AC_10_removes', passed: !red, red }], output: '' })
  const judged = ac => judgeDotnet(ac, { green: both(false), base: both(true), kept })
  assert.equal(judged('AC-1').red, false, 'AC_10 does not count for AC-1')
  assert.equal(judged('AC-10').red, true)
  assert.match(judged('AC-2').why, /no test that passes on this branch names it/, 'a category or a comment is not in the results')
  const skipped = { cases: [{ name: 'AC-1 adds', passed: false, red: false }, { name: 'AC-2 other', passed: true, red: false }], output: '' }
  assert.equal(judgeDotnet('AC-1', { green: skipped, base: { cases: [], output: '/t/tests/Shop.Tests/CartTests.cs(9,5): error CS0246: x' }, kept }).red, false, 'a skipped test proves nothing')
})

test('reading C#: the classes to run, the project files a test uses, and the results', () => {
  assert.equal(classFilter('// class Not\nnamespace A.B;\n[Collection("x")] public sealed class CartTests : Base { }\n'), 'FullyQualifiedName~A.B.CartTests.|FullyQualifiedName~A.B.CartTests+')
  assert.equal(classFilter('public record Row(int A);\n'), 'FullyQualifiedName~Row.|FullyQualifiedName~Row+')
  assert.equal(classFilter('namespace A;\n'), '')
  const texts = {
    'T.cs': '[Slow, Collection("db")] class T { void M() => client.AddCart(); }',
    'Ext.cs': 'static class Ext { public static void AddCart(this HttpClient c) => new Rows(); }',
    'Rows.cs': 'class Rows { }',
    'Db.cs': '[CollectionDefinition("db")] class DbSet { }',
    'Slow.cs': 'class SlowAttribute : Attribute { }',
    'Usings.cs': 'global using Xunit;',
    'Other.cs': 'class Other { T t; }',
  }
  assert.deepEqual(needs('T.cs', texts).sort(), ['Db.cs', 'Ext.cs', 'Rows.cs', 'Slow.cs', 'T.cs', 'Usings.cs'])
  assert.deepEqual(readTrx('<UnitTestResult testName="a &gt; b" outcome="Failed" /><UnitTestResult outcome="NotExecuted" testName="c">'), [{ name: 'a &gt; b', passed: false, red: true }, { name: 'c', passed: false, red: false }])
})

test('sdlc status and sdlc ask show that Verify waits for a proof check', () => {
  const r = makeRepo()
  r.sdlc('init', 'demo')
  r.config({ proofWaived: undefined })
  r.setState('demo', { stage: 5, intent: { change: 'x' } })
  assert.match(r.sdlc('status').out, /WAITING ON A PERSON: demo cannot pass Verify/)
  assert.match(r.sdlc('ask', 'demo').out, /no proof check is known for this stack/)
  r.put('Shop.sln', '')
  assert.match(r.sdlc('ask', 'demo').out, /\[check proof\]/)
  r.config({ proofWaived: 'no tests here yet' })
  assert.doesNotMatch(r.sdlc('status').out, /WAITING ON A PERSON/)
})
