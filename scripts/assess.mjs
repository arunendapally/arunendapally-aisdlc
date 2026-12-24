// Brownfield assessment (brownfield-assess): scan an existing repo with free scanners, score how stale and
// how vulnerable it is, plan golden tests for its hotspots and write a ranked technical backlog. It fixes,
// upgrades and files nothing: its only writes go to the output folder, and a run that changed anything
// else in the repo fails. Usage: node scripts/assess.mjs [--out <dir>] [--offline] [--from <dir of SARIF>] [--months 12]
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const CODE = ['node', 'python', 'go', 'java', 'ruby', 'php', 'dotnet', 'rust']
// The scanners, read-only: no fix, write, update or secret-verification flag (AC-2). Pin versions when
// installing them; a release known to be compromised is refused (Trivy 0.69.4 to 0.69.6, CVE-2026-33634).
export const TOOLS = [
  { name: 'gitleaks', category: 'secret', stacks: 'any', version: ['version'], args: out => ['git', '--redact', '--report-format', 'sarif', '--report-path', out, '.'], install: 'brew install gitleaks, or a pinned release from github.com/gitleaks/gitleaks (Betterleaks is a drop-in)' },
  { name: 'osv-scanner', category: 'dependency', stacks: CODE, version: ['--version'], args: out => ['scan', 'source', '-r', '--format', 'sarif', '--output', out, '.'], install: 'go install github.com/google/osv-scanner/v2/cmd/osv-scanner@latest, or a pinned release' },
  { name: 'opengrep', category: 'code', stacks: CODE, version: ['--version'], args: out => ['scan', '--config', 'auto', '--sarif', `--output=${out}`, '.'], install: 'a pinned release from github.com/opengrep/opengrep (Semgrep CE works the same)' },
  { name: 'trivy', category: 'config', stacks: 'any', version: ['--version'], bad: /\b0\.69\.[4-6]\b/, args: out => ['fs', '--scanners', 'misconfig,license', '--format', 'sarif', '--output', out, '.'], install: 'a pinned release from github.com/aquasecurity/trivy, checked against its checksum' },
  { name: 'scc', category: 'quality', stacks: 'any', version: ['--version'], stdout: true, args: () => ['--by-file', '--format', 'json', '.'], install: 'go install github.com/boyter/scc/v3@latest, or brew install scc' },
]

const MANIFESTS = { node: /(^|\/)package(-lock)?\.json$|yarn\.lock$|pnpm-lock\.yaml$/, python: /(^|\/)(requirements[^/]*\.txt|pyproject\.toml|Pipfile|poetry\.lock)$/, go: /(^|\/)go\.mod$/, java: /(^|\/)(pom\.xml|build\.gradle(\.kts)?)$/, ruby: /(^|\/)Gemfile$/, php: /(^|\/)composer\.json$/, dotnet: /\.(csproj|sln)$/, rust: /(^|\/)Cargo\.toml$/, iac: /\.tf$|(^|\/)Dockerfile$|\.ya?ml$/ }
export const detectStacks = files => Object.keys(MANIFESTS).filter(s => files.some(f => MANIFESTS[s].test(f)))

// Which scanners run and which are gaps; a compromised version counts as a gap with its reason.
export function planScans(stacks, installed) {
  const run = [], gaps = []
  for (const t of TOOLS.filter(t => t.stacks === 'any' || t.stacks.some(s => stacks.includes(s)))) {
    const have = installed(t.name)
    if (have && !(typeof have === 'string' && t.bad?.test(have))) run.push(t)
    else gaps.push({ name: t.name, category: t.category, install: t.install, reason: have ? `version ${have.trim()} is known to be compromised` : 'not installed' })
  }
  return { run, gaps }
}

const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12)
const categoryOf = tool => TOOLS.find(t => t.name === tool)?.category ?? 'quality'
// One record per result. The fingerprint ignores line numbers so items survive code moves; a secret keeps
// only its rule, file and line, never its snippet or message (Never: print a secret's value).
export function readSarif(sarif, tool, root = '') {
  return (sarif.runs ?? []).flatMap(run => {
    const sev = Object.fromEntries((run.tool?.driver?.rules ?? []).map(r => [r.id, Number(r.properties?.['security-severity'] ?? 0)]))
    return (run.results ?? []).map(r => {
      const loc = r.locations?.[0]?.physicalLocation
      const uri = decodeURI(loc?.artifactLocation?.uri ?? '?').replace(/^file:\/\//, '')
      const file = root && uri.startsWith(`${root}/`) ? uri.slice(root.length + 1) : uri
      const line = loc?.region?.startLine ?? 0
      const text = r.message?.text ?? ''
      const category = categoryOf(tool)
      const pkg = r.properties?.package ?? text.match(/Package '([^@']+)@/)?.[1] ?? null
      const cve = (r.ruleId ?? '').match(/^CVE-\d+-\d+$/) ? r.ruleId : text.match(/CVE-\d+-\d+/)?.[0] ?? null
      const message = category === 'secret' ? `${r.ruleId} in ${file}:${line} (value redacted)` : text
      const fingerprint = Object.values(r.partialFingerprints ?? {})[0] ?? hash([tool, r.ruleId, file, pkg].join('|'))
      return { tool, category, rule: r.ruleId, sev: sev[r.ruleId] ?? 0, file, line, message, pkg, cve, fingerprint }
    })
  })
}

// P0: exploited (CISA KEV) or a leaked secret. P1: EPSS 0.1 or more with severity 7. P2: severity 7. P3: the rest.
export function band(f, kev, epss) {
  if (f.category === 'secret' || (f.cve && kev.has(f.cve))) return 'P0'
  if (f.sev >= 7 && (epss.get(f.cve) ?? 0) >= 0.1) return 'P1'
  return f.sev >= 7 ? 'P2' : 'P3'
}

const SOURCE = /\.(m?[jt]sx?|cjs|py|go|java|kt|scala|rb|php|cs|rs|swift|c|cc|cpp|h|hpp|sql)$/
// Tornhill's hotspot: commits in the window times complexity (or lines when a file has none), from
// "git log --numstat --format=--%h". Files no longer in the size table were deleted and drop out.
export function hotspots(log, sizes, top = 20) {
  const commits = {}
  for (const chunk of log.split(/^--/m).slice(1)) for (const f of new Set(chunk.split('\n').slice(1).map(l => l.split('\t')[2]).filter(Boolean))) commits[f] = (commits[f] ?? 0) + 1
  const known = Object.keys(sizes).length
  return Object.entries(commits).filter(([f]) => SOURCE.test(f) && (!known || sizes[f]))
    .map(([file, n]) => ({ file, commits: n, complexity: sizes[file]?.complexity ?? 0, score: n * (sizes[file]?.complexity || sizes[file]?.lines || 1) }))
    .sort((a, b) => b.score - a.score).slice(0, top)
}

// Runtime versions a repo pins, as endoflife.date products and cycles.
export function runtimes(read) {
  const out = []
  const add = (product, v) => { const cycle = v?.trim().replace(/^v/, '').match(/^\d+(\.\d+)?/)?.[0]; if (cycle && !out.some(o => o.product === product)) out.push({ product, cycle: product === 'nodejs' ? cycle.split('.')[0] : cycle }) }
  add('nodejs', read('.nvmrc') ?? read('.node-version'))
  try { add('nodejs', JSON.parse(read('package.json') ?? '{}').engines?.node?.replace(/^[^\d]*/, '')) } catch { /* unreadable package.json: no version to report */ }
  add('python', read('.python-version'))
  add('go', read('go.mod')?.match(/^go (\d+\.\d+)/m)?.[1])
  add('ruby', read('.ruby-version'))
  return out
}
export const staleRuntimes = (rts, eol, today) => rts.map(r => ({ ...r, eol: eol[`${r.product}/${r.cycle}`] })).filter(r => r.eol === true || (typeof r.eol === 'string' && r.eol <= today))

const TEST = /(^|\/)(tests?|__tests__|spec)\/|[._-](test|spec)\.|_test\.|(^|\/)test_/
const stem = f => path.basename(f).replace(/^test_/, '').replace(/([._-](test|spec))?\.[^.]+$/, '').replace(/_test$/, '')
const TECHNIQUES = [
  [/(api|route|controller|handler|endpoint)/i, 'request-to-response approval tests, real services, stubbed persistence'],
  [/(report|render|view|serial|format|export|template)/i, 'whole-output snapshot (approval) tests with scrubbers'],
  [/(client|gateway|http|integration|adapter)/i, 'recorded fixtures plus a scheduled contract test'],
  [/./, 'combination approvals over its public functions; a sensing seam where it only has side effects'],
]
// Golden (characterisation) tests for the hotspots no test file names or imports, most changed first (R5).
export function goldenPlan(hs, files, read = () => '', top = 10) {
  const testFiles = files.filter(f => TEST.test(f))
  const tested = new Set(testFiles.map(stem))
  const texts = testFiles.map(f => read(f) ?? '')
  const covered = f => tested.has(stem(f)) || texts.some(t => t.includes(path.basename(f)))
  return hs.filter(h => SOURCE.test(h.file) && !TEST.test(h.file) && !covered(h.file)).slice(0, top).map(h => ({
    file: h.file, why: `${h.commits} commits in the window, complexity ${h.complexity}`,
    technique: TECHNIQUES.find(([re]) => re.test(h.file))[1],
    inputs: ['typical case', 'null', 'empty', 'negative or zero', 'at the limit', 'each dependency failing'],
    nondeterminism: 'scrub or inject time, random ids, ordering and environment',
    target: 'branch coverage of 60% or more on this file, then a mutation score the team sets',
  }))
}

const SIZE = { S: 1, M: 2, L: 3, XL: 5 }
const RANK = { P0: 0, P1: 1, gap: 1.5, golden: 2, eol: 3, P2: 4, refactor: 5, P3: 6 }
const BAND_VALUE = { P0: 13, P1: 8, P2: 5, P3: 2 }
// Findings grouped by the fix that clears them, scored WSJF-style with the arithmetic shown, ordered
// security first, then safety nets, end of life, refactors; a refactor names its golden tests (R6, R7).
export function backlog({ findings, hotspots: hs, files, kev, epss, stale, gaps, read }) {
  const seen = new Set(), groups = new Map()
  const hot = new Map(hs.map((h, i) => [h.file, i + 1]))
  for (const f of findings) {
    if (seen.has(f.fingerprint)) continue
    seen.add(f.fingerprint)
    const key = f.category === 'secret' ? `secret:${f.fingerprint}` : f.pkg ? `dep:${f.pkg}` : f.category === 'quality' && hot.has(f.file) ? `refactor:${f.file}` : `rule:${f.tool}:${f.rule}`
    groups.set(key, [...(groups.get(key) ?? []), f])
  }
  const items = []
  const item = (key, type, title, rank, value, effort, acceptance, extra = {}) => {
    const files = extra.files ?? []
    const interest = files.some(f => hot.has(f)) ? 2 : 1
    const time = extra.time ?? 1
    const enables = type === 'golden-tests' ? 5 : 0
    const score = Math.round((value + time + enables) * interest / SIZE[effort] * 10) / 10
    items.push({ key, type, title, rank, effort, score, arithmetic: `(value ${value} + time ${time} + enables ${enables}) x interest ${interest} / size ${effort} ${SIZE[effort]} = ${score}`, acceptance, prerequisites: [], evidence: [], files, ...extra })
  }
  for (const [key, fs_] of groups) {
    const b = fs_.map(f => band(f, kev, epss)).sort()[0]
    const evidence = fs_.map(f => ({ tool: f.tool, rule: f.rule, file: f.file, line: f.line, cve: f.cve, fingerprint: f.fingerprint, band: band(f, kev, epss), message: f.message }))
    const files = [...new Set(fs_.map(f => f.file))]
    const rescan = `A rescan shows none of these fingerprints: ${fs_.map(f => f.fingerprint.slice(0, 12)).join(', ')}`
    const triage = b === 'P3' ? undefined : 'untriaged (Confirmed, False positive or Accepted risk; a person decides)'
    const kevN = fs_.filter(f => f.cve && kev.has(f.cve)).length
    const [, name] = key.split(':')
    if (key.startsWith('secret:')) item(key, 'secret', `Rotate and remove the ${fs_[0].rule} secret in ${fs_[0].file}`, 0, 13, 'S', ['Its owner rotated the secret (a person does this)', rescan], { evidence, files, triage, band: 'P0', time: 8 })
    else if (key.startsWith('dep:')) item(key, 'security', `Upgrade ${name} (${fs_.length} vulnerabilit${fs_.length === 1 ? 'y' : 'ies'}${kevN ? `, ${kevN} known exploited` : ''})`, RANK[b], BAND_VALUE[b], fs_.length > 1 ? 'M' : 'S', [rescan, 'The test suite passes after the upgrade'], { evidence, files, triage, band: b, time: kevN ? 8 : 1 })
    else if (key.startsWith('refactor:')) item(key, 'refactor', `Refactor ${name} (hotspot #${hot.get(name)})`, RANK.refactor, 3, 'L', ['Its golden tests pass before and after', 'A rescan shows lower complexity', rescan], { evidence, files })
    else item(key, b === 'P3' ? 'quality' : 'security', `Fix ${fs_[0].rule} (${fs_.length} place${fs_.length === 1 ? '' : 's'})`, RANK[b], BAND_VALUE[b], fs_.length <= 3 ? 'S' : fs_.length <= 20 ? 'M' : 'L', [rescan], { evidence, files, triage, band: b })
  }
  for (const g of goldenPlan(hs, files, read)) item(`golden:${g.file}`, 'golden-tests', `Golden tests for ${g.file}`, RANK.golden, 5, 'M', [`${g.target}`, 'Each test builds and passes 5 runs in a row', 'A person reviewed every approved output', 'Behaviour that looks wrong is listed as a bug item, not approved silently'], { files: [g.file], plan: g })
  for (const r of stale) item(`eol:${r.product}`, 'eol', `Upgrade ${r.product} ${r.cycle} (end of life${typeof r.eol === 'string' ? ` ${r.eol}` : ''})`, RANK.eol, 8, 'L', [`The repo runs on a supported ${r.product} release`, 'The test suite passes on it'], { time: 8 })
  for (const g of gaps) item(`gap:${g.name}`, 'tool-gap', `Install ${g.name} and rerun the assessment (${g.category} findings are missing)`, RANK.gap, 3, 'S', [`${g.name} ran in the next assessment`], { install: g.install, reason: g.reason })
  items.sort((a, b) => a.rank - b.rank || b.score - a.score)
  items.forEach((it, i) => { it.id = `B-${String(i + 1).padStart(3, '0')}` })
  for (const it of items.filter(i => i.type === 'refactor')) it.prerequisites = items.filter(g => g.type === 'golden-tests' && g.files.some(f => it.files.includes(f))).map(g => g.id)
  return items.map(({ key, rank, ...it }) => it)
}

const cell = s => `"${String(s ?? '').replace(/"/g, '""')}"`
export function render(items, { hotspots: hs, stale, gaps, golden, tools, notes = [] }) {
  const bands = ['P0', 'P1', 'P2', 'P3'].map(b => `${b} ${items.filter(i => i.band === b).length}`).join(', ')
  const health = ['# Health card', '', 'Each number stands alone; there is no blended grade.', '',
    `- Security items by band: ${bands}`, `- Runtimes past end of life: ${stale.length ? stale.map(r => `${r.product} ${r.cycle}`).join(', ') : 'none found'}`,
    `- Top hotspots: ${hs.slice(0, 5).map(h => `${h.file} (${h.commits} commits)`).join(', ') || 'no history'}`,
    `- Hotspots with no tests: ${golden.length}`, `- Scanners run: ${tools.map(t => `${t.name} ${t.version ?? ''}`.trim()).join(', ') || 'none'}`,
    `- Scanner gaps: ${gaps.map(g => `${g.name} (${g.reason})`).join(', ') || 'none'}`, ...notes.map(n => `- ${n}`), ''].join('\n')
  const md = ['# Technical backlog', '', 'Prepared by the brownfield assessment. Nothing here was fixed or filed: a person reviews it and creates the tickets.', '',
    ...items.flatMap(i => [`## ${i.id} ${i.title}`, '', `- Type: ${i.type}${i.band ? `, band ${i.band}` : ''}; effort ${i.effort}; score ${i.arithmetic}`,
      ...(i.prerequisites.length ? [`- Prerequisites: ${i.prerequisites.join(', ')}`] : []), ...(i.triage ? [`- Triage: ${i.triage}`] : []), ...(i.install ? [`- Install: ${i.install}`] : []),
      ...(i.files.length ? [`- Files: ${i.files.slice(0, 10).join(', ')}${i.files.length > 10 ? ` and ${i.files.length - 10} more` : ''}`] : []),
      ...(i.evidence.length ? [`- Evidence (${i.evidence.length}): ${i.evidence.slice(0, 10).map(e => `${e.tool} ${e.rule} ${e.file}${e.line ? `:${e.line}` : ''}`).join('; ')}`] : []),
      ...(i.plan ? [`- Plan: ${i.plan.technique}; inputs: ${i.plan.inputs.join(', ')}; ${i.plan.nondeterminism}`] : []),
      '- Acceptance:', ...i.acceptance.map(a => `  - [ ] ${a}`), ''])].join('\n')
  const tests = ['# Golden test plan', '', 'Characterisation tests record what the code does today. Write them before changing these files.', '',
    ...golden.flatMap((g, n) => [`## ${n + 1}. ${g.file}`, '', `- Why: ${g.why}`, `- Technique: ${g.technique}`, `- Inputs: ${g.inputs.join(', ')}`, `- Non-determinism: ${g.nondeterminism}`, `- Target: ${g.target}`, ''])].join('\n')
  const csv = ['Summary,Issue Type,Priority,Labels,Description', ...items.map(i => [i.title, 'Task', i.band ?? i.type, `tech-debt ${i.type}`, i.acceptance.join('; ')].map(cell).join(','))].join('\n') + '\n'
  return { 'health.md': health, 'backlog.md': md, 'golden-tests.md': tests, 'backlog.csv': csv, 'backlog.json': JSON.stringify(items, null, 2) + '\n' }
}

async function main(argv) {
  const opt = n => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined }
  const repo = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).stdout?.trim() || process.cwd()
  const sh = (cmd, args, extra = {}) => spawnSync(cmd, args, { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 28, ...extra })
  const out = path.resolve(repo, opt('out') ?? `docs/assessment/${new Date().toISOString().slice(0, 10)}`)
  const rel = path.relative(repo, out).split(path.sep).join('/')
  const status = () => sh('git', ['status', '--porcelain', '--untracked-files=all']).stdout.split('\n').filter(l => l && !l.slice(3).startsWith(`${rel}/`))
  // Status lines miss a further edit to a file already modified, so the tracked diff is compared too.
  const snapshot = () => [...status(), sh('git', ['diff', 'HEAD']).stdout]
  const before = new Set(snapshot())
  fs.mkdirSync(path.join(out, 'raw'), { recursive: true })
  // Raw scanner output can quote source lines: it stays on this machine, out of commits.
  fs.writeFileSync(path.join(out, 'raw', '.gitignore'), '*\n')
  const files = sh('git', ['ls-files']).stdout.split('\n').filter(Boolean)
  const versions = {}
  const installed = name => { const t = TOOLS.find(x => x.name === name), r = sh(name, t.version); return r.status === 0 && !r.error ? (versions[name] = (r.stdout || r.stderr).trim().split('\n')[0]) || true : false }
  const { run, gaps } = planScans(detectStacks(files), installed)
  const findings = [], sizes = {}, notes = []
  for (const t of run) {
    const file = path.join(out, 'raw', `${t.name}.${t.stdout ? 'json' : 'sarif'}`)
    const r = sh(t.name, t.args(file), { timeout: 30 * 60e3 })
    // Exit 1 means "found something" for these scanners; anything else is a failure worth saying.
    if (r.status > 1 || r.error) notes.push(`${t.name} exited ${r.status ?? r.error?.code}: ${(r.stderr ?? '').trim().split('\n').pop()}. Its findings may be incomplete`)
    if (t.stdout) fs.writeFileSync(file, r.stdout ?? '')
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'))
      if (t.name === 'scc') for (const lang of data) for (const f of lang.Files ?? []) {
        const p = f.Location.replace(/^\.\//, '')
        sizes[p] = { lines: f.Code, complexity: f.Complexity }
        if (f.Complexity >= 50) findings.push({ tool: 'scc', category: 'quality', rule: 'complexity', sev: 0, file: p, line: 0, message: `complexity ${f.Complexity}`, pkg: null, cve: null, fingerprint: hash(`scc|complexity|${p}`) })
      } else findings.push(...readSarif(data, t.name, repo))
    } catch { gaps.push({ name: t.name, category: t.category, install: t.install, reason: `it ran but wrote no readable output: ${(r.stderr || `exit ${r.status}`).trim().split('\n').pop()}` })  }
  }
  // SARIF a person already made (--from <dir>, one <tool>.sarif per tool) stands in for that tool's run.
  for (const f of opt('from') ? fs.readdirSync(opt('from')).filter(f => f.endsWith('.sarif')) : []) gaps.splice(0, gaps.length, ...gaps.filter(g => `${g.name}.sarif` !== f)), findings.push(...readSarif(JSON.parse(fs.readFileSync(path.join(opt('from'), f), 'utf8')), f.replace(/\.sarif$/, ''), repo))
  const hs = hotspots(sh('git', ['log', `--since=${opt('months') ?? 12}.months`, '--numstat', '--no-renames', '--format=--%h']).stdout, sizes)
  const read = f => (fs.existsSync(path.join(repo, f)) ? fs.readFileSync(path.join(repo, f), 'utf8') : undefined)
  const rts = runtimes(read)
  const epss = new Map(), eol = {}
  let kev = new Set()
  if (argv.includes('--offline')) notes.push('Offline: CISA KEV, EPSS and end-of-life data were not fetched, so P0 and P1 rest on secrets alone')
  else {
    const get = async url => (await fetch(url, { signal: AbortSignal.timeout(30e3) })).json()
    // CISA's feed, else its official mirror on GitHub (cisagov/kev-data, CC0).
    for (const url of ['https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json', 'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json']) {
      if (!kev.size) try { kev = new Set((await get(url)).vulnerabilities.map(v => v.cveID)) } catch { /* the next mirror, or the note below */ }
    }
    if (!kev.size) notes.push('CISA KEV could not be fetched')
    const cves = [...new Set(findings.map(f => f.cve).filter(Boolean))]
    try { for (let i = 0; i < cves.length; i += 100) for (const d of (await get(`https://api.first.org/data/v1/epss?cve=${cves.slice(i, i + 100).join(',')}`)).data ?? []) epss.set(d.cve, Number(d.epss)) } catch { notes.push('EPSS could not be fetched') }
    for (const r of rts) try { eol[`${r.product}/${r.cycle}`] = (await get(`https://endoflife.date/api/${r.product}/${r.cycle}.json`)).eol } catch { notes.push(`End of life for ${r.product} ${r.cycle} could not be fetched`) }
  }
  const stale = staleRuntimes(rts, eol, new Date().toISOString().slice(0, 10))
  const items = backlog({ findings, hotspots: hs, files, kev, epss, stale, gaps, read })
  const docs = render(items, { hotspots: hs, stale, gaps, golden: goldenPlan(hs, files, read), tools: run.filter(t => !gaps.some(g => g.name === t.name)).map(t => ({ name: t.name, version: versions[t.name] })), notes })
  for (const [name, text] of Object.entries(docs)) fs.writeFileSync(path.join(out, name), text)
  const changed = snapshot().filter(l => !before.has(l)).map(l => (l.includes('\n') ? 'a further change to a file that was already modified' : l))
  if (changed.length) { console.error(`The assessment changed the repo outside ${rel}, which it must never do:\n- ${changed.join('\n- ')}\nRestore those files; the backlog is in ${rel}.`); return 1 }
  console.log(`Assessment written to ${rel}: ${items.length} backlog items, ${run.length} scanners run, ${gaps.length} gaps. Read health.md, then backlog.md and golden-tests.md. Nothing was fixed or filed.`)
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) process.exitCode = await main(process.argv.slice(2))
