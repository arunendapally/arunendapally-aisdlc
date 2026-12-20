// brownfield-assess: one read-only assessment of an existing repo that writes a ranked technical backlog.
// Each test names the acceptance criterion it proves (specs/brownfield-assess/acceptance.feature).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { makeRepo, plugin } from './helpers.mjs'
import { TOOLS, detectStacks, planScans, readSarif, band, hotspots, runtimes, staleRuntimes, goldenPlan, backlog, render } from '../scripts/assess.mjs'

const sarif = (tool, results) => ({ runs: [{ tool: { driver: { name: tool, rules: results.map(r => ({ id: r.rule, properties: { 'security-severity': String(r.sev ?? 0) } })) } }, results: results.map(r => ({
  ruleId: r.rule, level: r.level ?? 'warning', message: { text: r.msg ?? r.rule },
  locations: [{ physicalLocation: { artifactLocation: { uri: r.file }, region: { startLine: r.line ?? 1, snippet: { text: r.snippet ?? '' } } } }],
  properties: r.pkg ? { package: r.pkg } : undefined,
})) }] })

test('AC-1: the assessment leaves the repo\'s own files unchanged', () => {
  const { repo, git } = makeRepo()
  fs.mkdirSync(path.join(repo, 'src'))
  fs.writeFileSync(path.join(repo, 'src', 'app.js'), 'module.exports = 1\n')
  git('add', '.'); git('commit', '-m', 'app')
  const r = spawnSync('node', [path.join(plugin, 'scripts', 'assess.mjs'), '--out', 'docs/assessment', '--offline'], { cwd: repo, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr + r.stdout)
  const changed = git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean)
  assert.ok(changed.length > 0, 'it wrote its backlog')
  for (const line of changed) assert.match(line, /docs\/assessment\//)
  assert.ok(fs.existsSync(path.join(repo, 'docs', 'assessment', 'backlog.md')))
  assert.ok(!changed.some(l => l.includes('/raw/')), 'raw scanner output stays out of commits')
})

test('AC-1: a scanner that edits a file already modified fails the run', () => {
  const { repo, git } = makeRepo()
  fs.writeFileSync(path.join(repo, 'README.md'), 'edited by the person\n')
  const bin = fs.mkdtempSync(path.join(repo, '..', 'bin-'))
  // A stand-in gitleaks that changes the person's file: the run must notice and fail.
  fs.writeFileSync(path.join(bin, 'gitleaks'), `#!/bin/sh\n[ "$1" = version ] && { echo 8.0.0; exit 0; }\necho changed >> README.md\nexit 0\n`, { mode: 0o755 })
  const r = spawnSync('node', [path.join(plugin, 'scripts', 'assess.mjs'), '--out', 'docs/assessment', '--offline'], { cwd: repo, encoding: 'utf8', env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` } })
  assert.equal(r.status, 1, r.stdout)
  assert.match(r.stderr, /changed the repo outside docs\/assessment/)
  assert.equal(git('status', '--porcelain', 'README.md'), 'M README.md')
})

test('AC-2: no scanner is run with a fix or write flag', () => {
  for (const t of TOOLS) for (const a of t.args('out')) assert.doesNotMatch(a, /fix|^--write$|^--update$|^--verify$/, `${t.name}: ${a}`)
})

test('AC-3: a scanner missing for a detected stack is a gap', () => {
  const stacks = detectStacks(['package.json', 'package-lock.json'])
  assert.ok(stacks.includes('node'))
  const { run, gaps } = planScans(stacks, name => name === 'gitleaks')
  assert.deepEqual(run.map(t => t.name), ['gitleaks'])
  for (const name of ['osv-scanner', 'opengrep']) {
    const gap = gaps.find(g => g.name === name)
    assert.ok(gap, `${name} is a gap`)
    assert.match(gap.install, /\S/)
  }
})

test('AC-4: exploited vulnerabilities and leaked secrets rank first', () => {
  const kev = new Set(['CVE-2021-44228'])
  const rows = [
    ['osv-scanner', 'CVE-2021-44228', 10.0, 'P0'],
    ['gitleaks', 'generic-api-key', 0, 'P0'],
    ['osv-scanner', 'CVE-2024-0001', 7.5, 'P2'],
    ['opengrep', 'eval-use', 3.0, 'P3'],
  ]
  for (const [tool, rule, sev, want] of rows) {
    const [f] = readSarif(sarif(tool, [{ rule, sev, file: 'x' }]), tool)
    assert.equal(band(f, kev, new Map()), want, rule)
  }
  const [hot] = readSarif(sarif('osv-scanner', [{ rule: 'CVE-2024-0001', sev: 7.5, file: 'x' }]), 'osv-scanner')
  assert.equal(band(hot, new Set(), new Map([['CVE-2024-0001', 0.4]])), 'P1', 'EPSS at least 0.1 with severity 7 is P1')
})

test('AC-5: staleness lists end-of-life runtimes and hotspots', () => {
  const files = { '.nvmrc': 'v16.20.0\n' }
  const rts = runtimes(f => files[f])
  assert.deepEqual(rts, [{ product: 'nodejs', cycle: '16' }])
  const stale = staleRuntimes(rts, { 'nodejs/16': '2023-09-11' }, '2026-12-20')
  assert.deepEqual(stale.map(s => `${s.product} ${s.cycle}`), ['nodejs 16'])
  const log = [...Array.from({ length: 12 }, (_, i) => `--c${i}\n\n1\t1\tsrc/billing.js`), '--d\n\n3\t0\tsrc/util.js'].join('\n')
  const hs = hotspots(log, { 'src/billing.js': { lines: 400, complexity: 60 }, 'src/util.js': { lines: 50, complexity: 4 } })
  assert.equal(hs[0].file, 'src/billing.js')
  assert.equal(hs[0].commits, 12)
})

const twoHotspots = [{ file: 'src/billing.js', commits: 12, complexity: 60, score: 720 }, { file: 'src/util.js', commits: 1, complexity: 4, score: 4 }]

test('AC-6: golden tests are planned for untested hotspots', () => {
  const plan = goldenPlan(twoHotspots, ['src/billing.js', 'src/util.js', 'test/util.test.js'])
  assert.equal(plan.length, 1)
  const [item] = plan
  assert.equal(item.file, 'src/billing.js')
  assert.match(item.technique, /\S/)
  assert.ok(item.inputs.includes('null') && item.inputs.includes('empty'), 'boundary inputs listed')
  assert.match(item.target, /branch coverage/)
})

test('AC-7: one upgrade groups its vulnerabilities into one item, with no secret value', () => {
  const findings = [
    ...readSarif(sarif('osv-scanner', ['CVE-2020-1', 'CVE-2020-2', 'CVE-2020-3'].map(rule => ({ rule, sev: 7.5, file: 'package-lock.json', pkg: 'lodash' }))), 'osv-scanner'),
    ...readSarif(sarif('gitleaks', [{ rule: 'generic-api-key', file: '.env', line: 3, snippet: 'placeholder-value-42', msg: 'found placeholder-value-42' }]), 'gitleaks'),
  ]
  const items = backlog({ findings, hotspots: [], files: [], kev: new Set(), epss: new Map(), stale: [], gaps: [] })
  const up = items.filter(i => /Upgrade lodash/.test(i.title))
  assert.equal(up.length, 1)
  assert.equal(up[0].evidence.length, 3)
  assert.match(up[0].arithmetic, /=/)
  assert.match(up[0].effort, /^(S|M|L|XL)$/)
  assert.ok(up[0].acceptance.length > 0)
  const out = render(items, { hotspots: [], stale: [], gaps: [], golden: [], tools: [] })
  for (const text of Object.values(out)) assert.doesNotMatch(text, /placeholder-value-42/)
})

test('AC-8: a hotspot refactor waits for its golden tests', () => {
  const findings = readSarif(sarif('lizard', [{ rule: 'complexity', sev: 0, file: 'src/billing.js' }]), 'lizard')
  const items = backlog({ findings, hotspots: twoHotspots, files: ['src/billing.js', 'src/util.js', 'test/util.test.js'], kev: new Set(), epss: new Map(), stale: [], gaps: [] })
  const golden = items.findIndex(i => i.type === 'golden-tests' && i.files.includes('src/billing.js'))
  const refactor = items.findIndex(i => i.type === 'refactor' && i.files.includes('src/billing.js'))
  assert.ok(golden >= 0 && refactor >= 0, JSON.stringify(items.map(i => i.title)))
  assert.ok(golden < refactor)
  assert.ok(items[refactor].prerequisites.includes(items[golden].id))
})

test('AC-7: OSV-Scanner\'s own SARIF names the package and CVE, with the path made relative', () => {
  const real = { runs: [{ tool: { driver: { name: 'osv-scanner', rules: [{ id: 'CVE-2020-28500', properties: { 'security-severity': '5.3' } }] } }, results: [{
    ruleId: 'CVE-2020-28500', partialFingerprints: { primaryLocationLineHash: 'abc' },
    message: { text: "Package 'lodash@4.17.15' is vulnerable to 'CVE-2020-28500' (also known as 'GHSA-29mw-wpgm-hmr9')." },
    locations: [{ physicalLocation: { artifactLocation: { uri: 'file:///work/repo/package-lock.json' } } }],
  }] }] }
  const [f] = readSarif(real, 'osv-scanner', '/work/repo')
  assert.deepEqual([f.pkg, f.cve, f.file, f.sev, f.fingerprint], ['lodash', 'CVE-2020-28500', 'package-lock.json', 5.3, 'abc'])
})
