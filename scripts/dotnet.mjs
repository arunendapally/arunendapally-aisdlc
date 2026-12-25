// The .NET test proof (issue #158). "dotnet test" takes a project and a filter, never a list of files, and one
// file that does not compile stops every test in its project. So each traced file is proved on its own: its
// project is cut down to that file and what it uses, and that same cut runs twice, with this branch's product
// code and with the base commit's. The product code is the only difference, so only it can turn the run red.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { git, isFile } from './lib.mjs'

// Shared build settings: today's test project may need a package version or a framework that they name.
const BUILD_FILE = /(^|\/)(Directory\.(Build|Packages)\.(props|targets)|nuget\.config|global\.json)$/i
// "Test" as a word in a project's name: Shop.TestSupport and UnitTests, not Contest.
const TEST_WORD = /(^|[^A-Za-z])[Tt]est(s|ing)?(?![a-z])|[a-z0-9]Test(s|ing)?(?![a-z])/
const uncommented = text => text.replace(/^\s*\/\*[\s\S]*?\*\//gm, '').replace(/^\s*\/\/.*$/gm, '')

// Each namespace and type at the start of a line: [, namespace, indent, modifiers, kind, name].
const typesIn = text => [...text.matchAll(/^\s*namespace\s+([\w.]+)|^([ \t]*)(?:\[[^\]\n]*\]\s*)*((?:(?:public|internal|private|protected|sealed|abstract|static|partial|file|unsafe|readonly|ref)\s+)*)(class|struct|interface|enum|record(?:\s+(?:class|struct))?)\s+(\w+)/gm)]

// The full names of the classes a test file holds, as a "dotnet test" filter; the "+" form is a nested class.
export function classFilter(text) {
  const names = []
  let space = ''
  for (const [, namespace, , , kind, name] of typesIn(uncommented(text))) {
    if (namespace) space = `${namespace}.`
    else if (/^(class|record)/.test(kind)) names.push(space + name)
  }
  return [...new Set(names)].flatMap(n => [`FullyQualifiedName~${n}.`, `FullyQualifiedName~${n}+`]).join('|')
}

// The names another file can use this one by: its outermost types (a nested one is reached through its outer
// type, a private or file one not at all), extension methods and xunit collections.
const declared = text => {
  const types = typesIn(text).filter(m => m[5])
  const outer = Math.min(...types.map(m => m[2].length))
  return [...types.filter(m => m[2].length === outer && !/\b(private|file)\b/.test(m[3])).map(m => m[5].replace(/(\w)Attribute$/, '$1')),
    ...[...text.matchAll(/(\w+)\s*(?:<[^>()]*>)?\s*\(\s*this\s|CollectionDefinition\(\s*"([^"]+)"/g)].map(m => m[1] ?? m[2])]
}

// The test file and the project files it needs: those it names, those they name, and those no file has to name.
export function needs(file, texts) {
  const kept = new Set([file, ...Object.keys(texts).filter(f => !typesIn(texts[f]).some(m => m[5]) || /\[assembly:|global\s+using|SetUpFixture|AssemblyInitialize/.test(texts[f]))])
  for (const f of kept) {
    const words = new Set(texts[f].match(/\w+/g))
    for (const o of Object.keys(texts)) if (!kept.has(o) && declared(texts[o]).some(n => (/^\w+$/.test(n) ? words.has(n) : texts[f].includes(n)))) kept.add(o)
  }
  return [...kept]
}

// Each test's name and outcome, from the .trx files "dotnet test" writes.
export function readTrx(xml) {
  return [...xml.matchAll(/<UnitTestResult\b(?:"[^"]*"|[^">])*>/g)].map(([tag]) => {
    const outcome = tag.match(/\boutcome="(\w+)"/)?.[1]
    return { name: tag.match(/\btestName="([^"]*)"/)?.[1] ?? '', passed: outcome === 'Passed', red: ['Failed', 'Error', 'Timeout', 'Aborted'].includes(outcome) }
  })
}

const tail = output => output.trim().split('\n').slice(-3).join(' ')

function run(tree, project, filter, command) {
  const report = fs.mkdtempSync(path.join(os.tmpdir(), 'sdlc-trx-'))
  try {
    const full = command.replaceAll('{project}', `"${project}"`).replaceAll('{classes}', `"${filter}"`).replaceAll('{report}', `"${report}"`)
    // English output, and no build server left holding a folder that is about to go.
    const env = { ...process.env, DOTNET_CLI_UI_LANGUAGE: 'en', VSLANG: '1033', DOTNET_NOLOGO: '1', MSBUILDDISABLENODEREUSE: '1' }
    const r = spawnSync(full, { cwd: tree, env, shell: true, encoding: 'utf8', timeout: 600000, maxBuffer: 256 * 1024 * 1024 })
    const cases = fs.readdirSync(report).filter(f => f.endsWith('.trx')).flatMap(f => readTrx(fs.readFileSync(path.join(report, f), 'utf8')))
    return { status: r.status, output: `${r.stdout ?? ''}${r.stderr ?? ''}`, cases }
  } finally {
    fs.rmSync(report, { recursive: true, force: true })
  }
}

// Whether one criterion is red in a base run, by the tests that name it: one must pass on this branch (a
// skipped test proves nothing) and one must fail there. A repro has no criterion, so all its tests count.
// A C# method cannot hold "-", so AC_1 names AC-1. A build that stopped is red only when the compiler
// could not find the product code the tests use, never for a package, a setting or the base's own code.
export function judgeDotnet(ac, { green, base, kept }) {
  const naming = cases => (ac === 'the repro' ? cases : cases.filter(c => new RegExp(`(^|[^a-z0-9])${ac}(?![0-9])`, 'i').test(c.name.replace(/(AC)_(\d)/gi, '$1-$2'))))
  if (!naming(green.cases).some(c => c.passed)) return { ac, red: false, why: `no test that passes on this branch names it: put it in the test's DisplayName ("${ac} ...") or its method name (${ac.replace('-', '_')}_...), since a comment, trait or category is not in the results` }
  if (base.cases.length) {
    return naming(base.cases).some(c => c.red) ? { ac, red: true } : { ac, red: false, why: 'its tests passed against the base code, so they do not depend on this change' }
  }
  const broken = [...base.output.matchAll(/^\s*(.+?)\(\d+,\d+\): error CS\d+/gm)].map(m => m[1].replaceAll('\\', '/'))
  return broken.some(b => kept.some(k => b.endsWith(`/${k}`))) ? { ac, red: true } : { ac, red: false, why: `the base run stopped before any test ran, and not on the code under test: ${tail(base.output)}` }
}

// Each file's runs on this branch and on the base code, as { runs: { file: { green, base, kept } } }, or the problems that stop it.
export function proveDotnet(dir, base, files, command) {
  const list = git('-c core.quotepath=off ls-files -c -o --exclude-standard', dir).split('\n').filter(Boolean)
  const present = list.filter(f => isFile(path.join(dir, f)))
  const under = folder => present.filter(f => folder === '.' || f.startsWith(`${folder}/`))
  const trees = []
  const checkout = commit => {
    const tree = fs.mkdtempSync(path.join(os.tmpdir(), 'sdlc-proof-'))
    trees.push(tree)
    git(`worktree add --detach "${tree}" ${commit}`, dir)
    if (!fs.existsSync(path.join(tree, '.git'))) throw new Error(`could not create a worktree at ${commit.slice(0, 7)}`)
    return tree
  }
  const copy = (tree, wanted) => {
    for (const f of wanted) {
      fs.mkdirSync(path.dirname(path.join(tree, f)), { recursive: true })
      fs.copyFileSync(path.join(dir, f), path.join(tree, f))
    }
  }
  try {
    const now = checkout('HEAD')
    const before = checkout(base)
    // The branch as it is on disk, with what is not committed yet.
    copy(now, present)
    for (const f of list.filter(f => !present.includes(f))) fs.rmSync(path.join(now, f), { force: true })
    const problems = []
    const runs = {}
    for (const file of files) {
      let folder = path.posix.dirname(file)
      const projectIn = d => present.find(f => f.endsWith('.csproj') && path.posix.dirname(f) === d)
      while (!projectIn(folder) && folder !== '.') folder = path.posix.dirname(folder)
      const project = projectIn(folder)
      const filter = classFilter(fs.readFileSync(path.join(dir, file), 'utf8'))
      if (!project || !filter) {
        problems.push(`${file} ${project ? 'holds no class' : 'is in no .csproj project'}, so dotnet test cannot run it`)
        continue
      }
      // A test helper project it references is test code too, not the code under test, and is cut down with it.
      const helpers = [...fs.readFileSync(path.join(dir, project), 'utf8').matchAll(/<ProjectReference\s+Include="([^"]+)"/g)]
        .map(m => path.posix.dirname(path.posix.join(folder, m[1].replaceAll('\\', '/')))).filter(d => TEST_WORD.test(d.slice(d.lastIndexOf('/') + 1)))
      const cut = [folder, ...helpers]
      const code = cut.flatMap(under).filter(f => f.endsWith('.cs'))
      const kept = needs(file, Object.fromEntries(code.map(f => [f, uncommented(fs.readFileSync(path.join(dir, f), 'utf8'))])))
      for (const tree of [now, before]) {
        for (const at of cut.map(d => path.join(tree, d)).filter(d => fs.existsSync(d))) {
          for (const f of fs.readdirSync(at, { recursive: true })) if (f.endsWith('.cs') && !/(^|[\\/])(bin|obj)[\\/]/.test(f)) fs.rmSync(path.join(at, f))
        }
        copy(tree, [...kept, ...cut.flatMap(under).filter(f => !f.endsWith('.cs')), ...present.filter(f => BUILD_FILE.test(f))])
      }
      const green = run(now, project, filter, command)
      if (green.status !== 0 || !green.cases.some(c => c.passed)) {
        problems.push(`${file} has no passing run on this branch, on its own with the project files it uses, so there is nothing to prove: ${green.status === 0 ? 'dotnet test ran none of its tests' : tail(green.output)}`)
        continue
      }
      runs[file] = { green, base: run(before, project, filter, command), kept }
    }
    return problems.length ? { problems } : { runs }
  } catch (e) {
    return { problems: [e.message] }
  } finally {
    for (const tree of trees) {
      git(`worktree remove --force "${tree}"`, dir)
      fs.rmSync(tree, { recursive: true, force: true })
    }
  }
}

// The gate that fails on every compiler and analyzer warning (lint-in-gates). A build that skips a project already
// built prints none of its warnings, so each run builds everything. A newly published package advisory (NU190x)
// still shows but does not fail: it is not in the change under test.
export const STRICT_GATE = 'dotnet build --no-incremental -warnaserror -warnnotaserror:NU1901,NU1902,NU1903,NU1904 && dotnet test --no-build'

// Whether this repo's code already passes that build. A repo with findings of its own keeps a gate it can pass.
export function strictBuild(dir) {
  if (!fs.readdirSync(dir, { recursive: true }).some(f => f.endsWith('.cs'))) return { ok: true }
  const env = { ...process.env, DOTNET_CLI_UI_LANGUAGE: 'en', VSLANG: '1033', DOTNET_NOLOGO: '1' }
  const r = spawnSync(STRICT_GATE.split(' && ')[0], { cwd: dir, env, shell: true, encoding: 'utf8', timeout: 300000, maxBuffer: 256 * 1024 * 1024 })
  const found = new Set((r.stdout ?? '').match(/^.*\(\d+,\d+\): error [A-Z]+\d+/gm)?.map(l => l.trim()))
  return { ok: r.status === 0, findings: found.size }
}
