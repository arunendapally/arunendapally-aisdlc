// The loop spine (ADR-0002): plan, test, implement, verify, review, release and observe, remember.
// - proof: the new criteria's tests, run against the base branch's code, must fail; their files are
//   hashed then and must not change before the final green run.
// - release: rollout readiness blocks; stale knowledge or facts the change touched, superseded ADRs
//   left unmarked and unlinked postmortem actions only warn (ADR-0003).
// - outcome: a follow-up after a full-lane release with an owner and a due date.
// - advance: the one way a feature moves on, after a human approval or a gate passed on checks.
// - retro triggers: an escalation past the cap, or the same review finding twice.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { STAGES, git, isFile, loadConfig, passingCount, baseCommit, runtimePath, section, changedFiles, listFeatures, nextStage, writeState, matches, destructiveMigrations, scaffoldFiles, designDoc, stageSpec, shapeOf, LANES, toolEnv, copyGenerated, hasApp } from './lib.mjs'
import { proveDotnet, judgeDotnet } from './dotnet.mjs'
import { RUST_TEST, cargoTargets, crateMissing, cratesOf, helperCrates, shareDevDependencies, unbuiltWhy } from './rust.mjs'
import { matrix } from './testmatrix.mjs'
import { parseLedger } from './review.mjs'

export const sha256 = text => crypto.createHash('sha256').update(text).digest('hex').slice(0, 16)

// A proved test, whatever line endings a checkout wrote (core.autocrlf). The last two match a hash taken before
// endings were left out of it.
const lf = text => text.replace(/\r\n/g, '\n')
export const isProved = (dir, f, hash) => {
  if (!fs.existsSync(path.join(dir, f))) return false
  const text = fs.readFileSync(path.join(dir, f), 'utf8')
  return [lf(text), text, lf(text).replaceAll('\n', '\r\n')].some(t => sha256(t) === hash)
}

const mergeBase = (dir, cfg) => baseCommit(dir, cfg)

// The test files that trace this feature's criteria, from the test matrix.
// Levels the proof leaves to their own run (proofSkipLevels, finding V6): a browser suite needs tools the
// proof command does not have. runProof and proofProblems both read the traced files through this.
const keptLevel = (test, skip) => !skip.includes(test.match(/ \((\w+)\)$/)?.[1])
export function provable(dir, feature, cfg = loadConfig(dir)) {
  const skip = cfg.proofSkipLevels ?? []
  const { rows } = tracedFiles(dir, feature)
  const kept = rows.map(r => ({ ...r, tests: r.tests.filter(t => keptLevel(t, skip)) }))
  return { rows: kept, files: [...new Set(kept.flatMap(r => r.tests.map(t => t.replace(/ \(\w+\)$/, ''))))] }
}

export function tracedFiles(dir, feature) {
  const rows = matrix(dir, feature).rows
  const files = [...new Set(rows.flatMap(r => r.tests.map(t => t.replace(/ \(\w+\)$/, ''))))]
  return { rows, files }
}

// JUnit XML from any runner: each testcase's name and classname, and whether it failed or errored.
export function readJunit(xml) {
  const cases = []
  for (const m of xml.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const attr = name => m[1].match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? ''
    const body = m[3] ?? ''
    cases.push({ name: `${attr('classname')} ${attr('name')}`.trim(), red: /<(failure|error)\b/.test(body), skipped: /<skipped\b/.test(body) })
  }
  return cases
}

// The test cases of a run whose name holds this criterion.
const casesOf = (run, ac) => {
  const named = new RegExp(`\\b${ac.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
  return run.cases.filter(c => named.test(c.name))
}

// Decide, per criterion, whether its tests were red against the base code. With a JUnit report,
// a criterion is red when a testcase naming it failed or errored; "no testcase" means not collected.
// Without a report, the whole run must fail and must not say that nothing was collected.
export function judgeProof(acs, run) {
  const notCollected = /(?<!^running [1-9][^]*)^running 0 tests$(?![^]*^running [1-9])|no tests? (were )?(found|collected|ran|to run)|no test files found|collected 0 items|0 tests? (run|executed)/im
  if (run.cases) {
    return acs.map(ac => {
      const mine = casesOf(run, ac)
      if (!mine.length) return { ac, red: false, why: 'no test naming it was collected' }
      return mine.some(c => c.red) ? { ac, red: true } : { ac, red: false, why: 'its tests passed against the base code, so they do not depend on this change' }
    })
  }
  if (run.unstarted) return acs.map(ac => ({ ac, red: false, why: `the proof command did not start on the base code (${run.output.trim().split('\n').pop()}), so no test ran there` }))
  if (run.stopped) return acs.map(ac => ({ ac, red: false, why: 'the base run was stopped before it ended, so it shows nothing' }))
  if (run.unbuilt) return acs.map(ac => ({ ac, red: false, why: `the base code did not get as far as this test, so its failure shows nothing (${run.unbuilt})` }))
  if (notCollected.test(run.output)) return acs.map(ac => ({ ac, red: false, why: 'the runner collected no tests' }))
  // Red because a package is missing is not red because the code under test is missing.
  const pkg = run.output?.match(/Cannot find (?:module|package) '((?:@[\w.-]+\/)?[\w][\w.-]*)'|no required module provides package ([^\s;:]+)|(?:unlinked crate(?: or module)?|undeclared crate or module|can't find crate for|unresolved import) `(\w+)`/)?.slice(1).find(Boolean)
  // A new package of the repo's own Go module, or the test's own crate, is the code under test, not a dependency.
  if (run.status !== 0 && pkg && !run.crates?.includes(pkg) && !`${pkg}/`.startsWith(`${run.module}/`)) return acs.map(ac => ({ ac, red: false, why: `the base run failed on a missing package (${pkg}), not on the code under test${run.crates ? `. If ${pkg} is a crate of this repo, put the test in its own tests/ folder` : ''}` }))
  return acs.map(ac => (run.status !== 0 ? { ac, red: true } : { ac, red: false, why: 'the run passed against the base code: the tests do not depend on this change, or the runner loads an installed copy of it' }))
}

// The criteria whose every test was skipped on this branch: a skip is neither green here nor red there. Without a
// per-test report only a run with nothing but skips can be told.
const skippedHere = (acs, run) => {
  if (run.cases) return acs.filter(ac => { const mine = casesOf(run, ac); return mine.length > 0 && mine.every(c => c.skipped) })
  return passingCount(run.output) === 0 && /\bskipped:? +[1-9]|\b[1-9]\d* (skipped|ignored)\b/i.test(run.output) ? acs : []
}
const skipProblem = ac => `${ac}: its tests were skipped on this branch, so they prove nothing: give them what they need to run (a key, a service), or leave that level to its own run with proofSkipLevels`

// The criteria this branch adds: those the base commit's acceptance.feature does not already have.
const newCriteria = (dir, state, rows, base, cfg) => {
  const before = git(`show ${base}:${cfg.specsDir}/${state.feature}/acceptance.feature`, dir)
  return rows.filter(r => !new RegExp(`\\b${r.ac}\\b`).test(before))
}

// What "go test" takes instead of files: the packages they sit in, and the tests they hold.
const goPackages = files => [...new Set(files.map(f => `"./${path.posix.dirname(f)}"`))].join(' ')
const goTestsIn = (cwd, f) => [...fs.readFileSync(path.join(cwd, f), 'utf8').matchAll(/^func ((?:Test|Example|Fuzz)\w*)\(/gm)].map(m => m[1])
const goTests = (cwd, files) => `"^(${files.flatMap(f => goTestsIn(cwd, f)).join('|') || 'none'})$"`

// Run the proof command in a folder; with {report} it also reads the JUnit report the runner wrote.
const runIn = (cwd, files, cfg, report, root = cwd) => {
  fs.rmSync(report, { force: true })
  const command = cfg.proofCommand.replaceAll('{files}', files.map(f => `"${f}"`).join(' ')).replaceAll('{report}', `"${report}"`)
    .replaceAll('{packages}', () => goPackages(files)).replaceAll('{tests}', () => goTests(cwd, files)).replaceAll('{targets}', () => cargoTargets(root, files))
  // A node test runner inside another one reports to its parent and exits 0, so the proof runs alone.
  const env = toolEnv(root, process.env, cwd)
  delete env.NODE_TEST_CONTEXT
  const cargo = cfg.proofCommand.includes('{targets}')
  // In a build folder both share, cargo takes the base's build for the branch's.
  if (cargo && cwd !== root) env.CARGO_TARGET_DIR = path.join(cwd, 'target')
  const r = spawnSync(command, { cwd, env, shell: true, encoding: 'utf8', timeout: 600000, maxBuffer: 256 * 1024 * 1024 })
  const output = `${r.stdout ?? ''}${r.stderr ?? ''}`
  // The shell found no command to run (126, 127, or cmd.exe's words), unless a test that is itself a script says so.
  const unstarted = Boolean(r.status) && ([126, 127].includes(r.status) || /^'[^']+' is not recognized as an internal/m.test(output)) && !files.some(f => output.includes(`${f}: `))
  const goMod = path.join(cwd, 'go.mod')
  const module = isFile(goMod) ? fs.readFileSync(goMod, 'utf8').match(/^module\s+(\S+)/m)?.[1] : undefined
  const crates = cargo ? cratesOf(root, files) : undefined
  // Killed by the time limit or for its output, not by a crash of its own.
  const stopped = Boolean(r.error)
  const unbuilt = cargo && r.status ? unbuiltWhy(cwd, files, output) : undefined
  return { status: r.status, output, stopped, unstarted, module, crates, unbuilt, cases: fs.existsSync(report) ? readJunit(fs.readFileSync(report, 'utf8')) : null }
}

// The proof: the traced tests pass on this branch, and fail against the base commit's code in a
// throwaway worktree holding today's test files. Their hashes are recorded, so a test cannot be
// weakened between the red run and the green one. opts.files names the tests in a lane with no
// acceptance.feature (a hotfix's repro); opts.base proves against a commit other than the merge-base.
export function runProof(dir, state, opts = {}, cfg = loadConfig(dir)) {
  const base = opts.base ?? mergeBase(dir, cfg)
  if (!base) return { ok: false, problems: ['no base commit to prove against'] }
  // Levels the proof leaves to their own run (proofSkipLevels, finding V6): a browser suite needs tools
  // the proof command does not have.
  const skip = cfg.proofSkipLevels ?? []
  const all = opts.files ? { rows: [], files: opts.files } : tracedFiles(dir, state.feature)
  const traced = opts.files ? all : provable(dir, state.feature, cfg)
  const skippedAcs = opts.files ? [] : all.rows.filter(r => r.tests.length && !r.tests.some(t => keptLevel(t, skip))).map(r => r.ac)
  const added = opts.files ? [] : newCriteria(dir, state, traced.rows, base, cfg)
  // Only a criterion a test traces can be proved; the rest are named, never listed as proved (finding V1).
  const acs = opts.files ? ['the repro'] : added.filter(r => r.tests.length).map(r => r.ac)
  // A @manual or @release criterion has no test by design: it is proved by hand or by a release probe.
  const due = added.filter(r => !r.tests.length && r.due && !skippedAcs.includes(r.ac)).map(r => `${r.ac} (${r.due === 'release' ? 'at release' : 'by hand'})`)
  const untested = added.filter(r => !r.tests.length && !r.due && !skippedAcs.includes(r.ac)).map(r => r.ac)
  const skipped = added.filter(r => skippedAcs.includes(r.ac)).map(r => r.ac)
  const files = traced.files
  // Nothing to run, because every new criterion is proved another way: say so, and pass.
  if (!acs.length && !untested.length && (due.length || skipped.length)) return { ok: true, problems: [], base: base.slice(0, 7), files: {}, acs: [], ...(due.length ? { due } : {}), ...(skipped.length ? { skipped, skipLevels: skip } : {}), at: new Date().toISOString() }
  if (!acs.length) return { ok: false, problems: [untested.length ? `no test traces the new criteria yet (${untested.join(', ')}): write the tests first (sdlc tests)` : 'no new criteria to prove: acceptance.feature adds none on this branch'] }
  if (!files.length) return { ok: false, problems: ['no test traces any criterion yet: write the tests first (sdlc tests)'] }
  const missing = files.filter(f => !fs.existsSync(path.join(dir, f)))
  if (missing.length) return { ok: false, problems: [`${missing.join(', ')} does not exist`] }
  const testsOf = ac => (opts.files ? files : traced.rows.find(r => r.ac === ac).tests.map(t => t.replace(/ \(\w+\)$/, '')))
  const finish = (verdicts, perTest) => {
    const problems = verdicts.filter(v => !v.red).map(v => `${v.ac}: ${v.why}`)
    const hashes = Object.fromEntries(files.map(f => [f, sha256(lf(fs.readFileSync(path.join(dir, f), 'utf8')))]))
    // A base with no code (finding F-9): every test fails there for want of the code, which proves less.
    const listed = git(`ls-tree -r --name-only ${base}`, dir).split('\n').filter(Boolean)
    // What "sdlc init-repo" writes is not product code either (finding V2).
    const scaffold = scaffoldFiles()
    const greenfield = listed.length > 0 && !listed.some(f => !matches(f, cfg.prLineExcludes) && !scaffold.has(f))
    return { ok: !problems.length, problems, base: base.slice(0, 7), files: hashes, acs, ...(untested.length ? { untested } : {}), ...(due.length ? { due } : {}), ...(skipped.length ? { skipped, skipLevels: skip } : {}), perTest, ...(greenfield ? { greenfield } : {}), at: new Date().toISOString() }
  }
  // dotnet test takes a project and a filter, not files (issue #158).
  if (cfg.proofCommand.includes('{project}')) {
    const { problems, runs } = proveDotnet(dir, base, files, cfg.proofCommand)
    if (problems) return { ok: false, problems }
    return finish(acs.map(ac => {
      const mine = testsOf(ac).map(f => judgeDotnet(ac, runs[f]))
      return mine.find(v => v.red) ?? mine[0]
    }), !opts.files && Object.values(runs).every(r => r.base.cases.length))
  }
  const cargo = cfg.proofCommand.includes('{targets}')
  const inline = cargo ? files.filter(f => !RUST_TEST.test(f)) : []
  if (inline.length) return { ok: false, problems: [`${inline.join(', ')} is no file of its own under tests/, and the proof runs only those: a test inside the code it tests cannot be run against the base's code. Put the test that shows the change in tests/`] }
  const tree = fs.mkdtempSync(path.join(os.tmpdir(), 'sdlc-proof-'))
  const report = path.join(os.tmpdir(), `sdlc-proof-${process.pid}.xml`)
  // Every installed node_modules, at the root and in subfolders such as web/ or packages/x/.
  const modules = ['node_modules', ...fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules')
    .flatMap(e => [path.join(e.name, 'node_modules'), ...fs.readdirSync(path.join(dir, e.name), { withFileTypes: true })
      .filter(s => s.isDirectory() && !s.name.startsWith('.') && s.name !== 'node_modules').map(s => path.join(e.name, s.name, 'node_modules'))])]
    .filter(m => fs.existsSync(path.join(dir, m)))
  // And the runner the command names, which the base may lack (B-4): the topmost folder holding nothing of the
  // project (.venv) is shared; a file this branch adds is copied.
  const named = cfg.proofCommand.split(/[\s"'=]+/).filter(t => !t.includes('..') && isFile(path.join(dir, t)))
  modules.push(...named.map(t => t.split(/[\\/]/).slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'))
    .find(p => !git(`ls-files -c -o --exclude-standard "${p}"`, dir))).filter(Boolean))
  const linked = []
  // Without a per-test report, one run over every file credits each criterion with any file's failure,
  // even a file the runner never collected (#76): then each file runs on its own, and a criterion is
  // credited only with its own files.
  const go = cfg.proofCommand.includes('{packages}')
  const perFile = !opts.files && !cfg.proofCommand.includes('{report}') && (files.length > 1 || go || cargo)
  try {
    if (perFile) {
      const idle = []
      const silent = files.filter(f => { const g = runIn(dir, [f], cfg, report); idle.push(...skippedHere([f], { ...g, cases: null })); return g.status !== 0 || judgeProof(['x'], { ...g, status: 1 })[0].why })
      if (silent.length) return { ok: false, problems: [`${silent.join(', ')} did not pass on this branch when run on its own with the proof command, so the runner may not collect it (for example an e2e file outside vitest's include): fix the command, or leave that level to its own run with proofSkipLevels`] }
      const unproved = acs.filter(ac => testsOf(ac).every(f => idle.includes(f)))
      if (unproved.length) return { ok: false, problems: unproved.map(skipProblem) }
    }
    const green = runIn(dir, files, cfg, report)
    if (green.unbuilt) return { ok: false, problems: [`cargo did not run ${files.join(', ')} on this branch: ${green.unbuilt}`] }
    if (green.status !== 0) return { ok: false, problems: [`the traced tests do not pass on this branch, so there is no green run to prove: ${green.output.trim().split('\n').slice(-3).join(' ')}. If the gate passes these tests, the proof command itself may be broken: run it by hand with these files to see why (${files.join(' ')})`] }
    const none = cargo && judgeProof(['x'], { ...green, status: 1 })[0].why
    if (none) return { ok: false, problems: [`${files.join(', ')}: ${none}`] }
    const idle = skippedHere(acs, opts.files ? { ...green, cases: null } : green)
    if (idle.length) return { ok: false, problems: idle.map(skipProblem) }
    git(`worktree add --detach "${tree}" ${base}`, dir)
    if (!fs.existsSync(path.join(tree, '.git'))) return { ok: false, problems: [`could not create a worktree at the base commit ${base.slice(0, 7)}`] }
    // Installed dependencies are not in git: share them, or every test would fail for that reason alone.
    for (const m of modules) {
      const shared = path.join(tree, m)
      if (fs.existsSync(shared)) continue
      fs.mkdirSync(path.dirname(shared), { recursive: true })
      fs.symlinkSync(path.join(dir, m), shared, 'junction')
      linked.push(shared)
    }
    copyGenerated(dir, tree)
    const place = f => {
      if (cargo && crateMissing(tree, f)) return
      fs.mkdirSync(path.dirname(path.join(tree, f)), { recursive: true })
      fs.copyFileSync(path.join(dir, f), path.join(tree, f))
    }
    // One Go file that does not compile turns its whole package red, so each traced file goes in without the
    // others, and with the branch's helper files (no tests of their own), whose absence would turn it red too.
    const alone = go && perFile
    const testCrates = cargo ? helperCrates(dir, files) : []
    const isHelper = f => (go ? /_test\.go$/.test(f) && !goTestsIn(dir, f).length : cargo && (/(^|\/)tests\//.test(f) || testCrates.some(c => f.startsWith(`${c}/`))))
    const helpers = changedFiles(dir, cfg).map(c => c.file).filter(f => !files.includes(f) && isFile(path.join(dir, f)) && isHelper(f))
    for (const f of [...named.filter(t => !fs.existsSync(path.join(tree, t))), ...helpers, ...(alone ? [] : files)]) place(f)
    if (cargo) shareDevDependencies(dir, tree)
    const runAlone = f => {
      const was = isFile(path.join(tree, f)) ? fs.readFileSync(path.join(tree, f)) : null
      place(f)
      const result = runIn(tree, [f], cfg, report, dir)
      if (was) fs.writeFileSync(path.join(tree, f), was)
      else fs.rmSync(path.join(tree, f))
      return result
    }
    const red = perFile ? null : runIn(tree, files, cfg, report, dir)
    const own = perFile && Object.fromEntries(files.map(f => [f, alone ? runAlone(f) : runIn(tree, [f], cfg, report, dir)]))
    const verdicts = perFile
      ? acs.map(ac => {
        const mine = testsOf(ac).filter(f => own[f]).map(f => judgeProof([ac], own[f])[0])
        return mine.find(v => v.red) ?? mine[0]
      })
      : judgeProof(acs, opts.files ? { ...red, cases: null } : red)
    return finish(verdicts, Boolean(red?.cases) && !opts.files)
  } finally {
    // Unlink the shared folder first, so removing the worktree cannot reach through it.
    for (const shared of linked) fs.unlinkSync(shared)
    git(`worktree remove --force "${tree}"`, dir)
    fs.rmSync(tree, { recursive: true, force: true })
    fs.rmSync(report, { force: true })
  }
}

// The proved test files an agent may not change (test-lock): those of the last passing proof (state.lock,
// which a failed or narrower proof never clears), none once a person approved a new spec version after
// it (a Define gate passed on checks does not count: review F3), less a criterion's files whose conflict
// a person, or a repo where the PR review decides, settled as "change the test".
export function lockedFiles(state) {
  const p = state.lock
  // The bug and task lanes lock nothing (ADR-0009): their PR review is the check.
  if (!p?.files || state.closedAt || ['bug', 'task'].includes(shapeOf(state))) return []
  const g = state.gates?.[1]
  if (g?.status === 'approved' && !g.auto && !String(g.by ?? '').startsWith('checks:') && g.approvedAt > p.at) return []
  const freed = Object.values(state.conflicts ?? {}).filter(c => c.decision === 'change' && c.settledAt > p.at).flatMap(c => c.files)
  return Object.keys(p.files).filter(f => !freed.includes(f))
}

// Verify waits for a person to set the proof command, or to waive it with a reason (issue #158).
export const noProofCheck = (state, cfg) => ['full', 'light'].includes(shapeOf(state)) && !state.closedAt && !cfg.proofCommand && !(typeof cfg.proofWaived === 'string' && cfg.proofWaived.trim())

// What the Verify gate requires of the proof. Without a proofCommand it refuses, unless a person waived
// the proof for this repo with a reason ("proofWaived"); then it warns, and the PR must say the proof did not run.
export function proofProblems(dir, state, artefactText, cfg = loadConfig(dir)) {
  if (!['full', 'light'].includes(shapeOf(state))) return { problems: [], warning: null }
  if (state.spike) return { problems: ['this slice is a spike: spike code merges only once a non-spike slice replaces it (sdlc spike <feature> --off)'], warning: null }
  if (noProofCheck(state, cfg)) return { problems: ['no proof check is set, so nothing shows the tests fail without the change. A person sets it: run "sdlc ask" and put its question, or they type it in their terminal (sdlc proof-command "<command>", for example node --test {files}), or waives it for this repo with a reason: "proofWaived": "<why>" in the repo config'], warning: null }
  if (!cfg.proofCommand) {
    const notVerified = section(artefactText, '## Not verified') ?? ''
    return {
      problems: /proof/i.test(notVerified) ? [] : ['no proofCommand is set, so the PR must say under "## Not verified" that the test proof did not run'],
      warning: 'No proofCommand in .ai-sdlc/config.json: the test proof cannot run.',
    }
  }
  const p = state.proof
  if (!p) return { problems: [`the test proof has not run: sdlc proof ${state.feature}`], warning: null }
  if (!p.ok) return { problems: [`the test proof failed: ${p.problems.join('; ')}`], warning: null }
  // With --files one failing file vouches for all of them (#76), which is for a lane with no criteria.
  if (p.acs?.includes('the repro')) return { problems: [`the test proof ran with --files, which proves no criterion: run sdlc proof ${state.feature}`], warning: null }
  const changed = Object.entries(p.files).filter(([f, h]) => !isProved(dir, f, h)).map(([f]) => f)
  const problems = changed.map(f => `${f} changed after the proof; a test may not change between red and green: run sdlc proof ${state.feature} again`)
  // The files the proof was meant to run: proofSkipLevels left out, as in runProof.
  const { files } = provable(dir, state.feature, cfg)
  for (const f of files.filter(f => !p.files[f])) problems.push(`${f} traces a criterion but was not in the proof: run sdlc proof ${state.feature} again`)
  return { problems, warning: null }
}

// The value on a "Metric:" or "Owner:" line, on that line only, and never one holding a "<placeholder>".
const outcomeValue = (text, label) => {
  const value = text.match(new RegExp(`${label}:(?:\\*\\*)?[ \\t]*(.*)`, 'i'))?.[1]?.replace(/^\*+\s*/, '').trim()
  return value && !/<[^>]*>/.test(value) ? value : null
}

// The outcome follow-up a released feature leaves behind: the metric, its owner and when to read it.
// Only lanes with an outcome window open one, and "Metric: None, because ..." opens none.
export function outcomeFollowUp(state, artefactText, cfg) {
  const days = cfg.outcomeWindowDays[shapeOf(state)]
  const outcome = section(artefactText, '## Outcome metric') ?? ''
  const metric = outcomeValue(outcome, 'Metric')
  if (!days || !metric || /^None, because/i.test(metric)) return null
  const owner = outcomeValue(outcome, 'Owner')
  const readOn = outcome.match(/Read on:\s*(\d{4}-\d{2}-\d{2})/i)?.[1]
  const due = readOn ? new Date(`${readOn}T00:00:00Z`).toISOString() : new Date(Date.now() + days * 864e5).toISOString()
  return { metric, owner, due, status: 'open', openedAt: new Date().toISOString() }
}

export function overdueOutcomes(dir, now = Date.now()) {
  return listFeatures(dir).filter(s => s.outcome?.status === 'open' && Date.parse(s.outcome.due) < now)
}

// Retro triggers: why a retro is due before its schedule.
const triggerFile = dir => runtimePath(dir, 'retro-due.json')
export function readTriggers(dir) {
  return fs.existsSync(triggerFile(dir)) ? JSON.parse(fs.readFileSync(triggerFile(dir), 'utf8')) : []
}
export function addTrigger(dir, reason) {
  const list = readTriggers(dir)
  if (list.some(t => t.reason === reason)) return false
  fs.mkdirSync(path.dirname(triggerFile(dir)), { recursive: true })
  fs.writeFileSync(triggerFile(dir), JSON.stringify([...list, { reason, at: new Date().toISOString() }], null, 2) + '\n')
  return true
}
export function clearTriggers(dir) {
  fs.rmSync(triggerFile(dir), { force: true })
}

// The same serious finding twice: a checklist item with blocker or major findings in two features.
export function repeatedFindings(dir, cfg = loadConfig(dir)) {
  const byItem = {}
  for (const s of listFeatures(dir)) {
    const file = path.join(dir, cfg.specsDir, s.feature, 'review.md')
    if (!fs.existsSync(file)) continue
    for (const f of parseLedger(fs.readFileSync(file, 'utf8')).filter(f => ['blocker', 'major'].includes(f.severity) && f.checklist)) {
      byItem[f.checklist] = new Set([...(byItem[f.checklist] ?? []), s.feature])
    }
  }
  return Object.entries(byItem).filter(([, features]) => features.size >= 2).map(([item, features]) => ({ item, features: [...features] }))
}

// Close finished work: at Verify (ADR-0008), or when its PR merged with its checks green (merged-closes-spec).
// A hotfix's postmortem and a feature's outcome, from the PRD, open as follow-ups. Returns what they ask.
export function completeFeature(dir, state, at, cfg = loadConfig(dir)) {
  state.closedAt = at
  if (shapeOf(state) === 'hotfix') state.postmortemDue = new Date(Date.now() + cfg.postmortemDays * 864e5).toISOString()
  const prd = path.join(dir, cfg.specsDir, state.feature, 'prd.md')
  const outcome = fs.existsSync(prd) ? outcomeFollowUp(state, fs.readFileSync(prd, 'utf8'), cfg) : null
  if (outcome) state.outcome = outcome
  writeState(dir, state)
  const proofNote = cfg.proofCommand ? `, and the test proof: sdlc proof ${state.feature} --files <repro tests>` : ''
  const due = state.postmortemDue ? ` Postmortem due by ${state.postmortemDue.slice(0, 10)}: sdlc incident ${state.feature}${proofNote}` : ''
  const follow = outcome ? ` Outcome follow-up: ${outcome.owner} reads "${outcome.metric}" by ${outcome.due.slice(0, 10)}, then: sdlc outcome ${state.feature} met|missed|breach` : ''
  return `${due}${follow}`
}

// Move to the lane's next stage once the gate is approved; past the last stage, close the run.
// Returns what to tell the person or agent.
export function advanceFeature(dir, state) {
  const cfg = loadConfig(dir)
  const now = new Date().toISOString()
  state.stages[state.stage].leftAt = now
  const next = nextStage(state)
  if (next === undefined) return `${state.feature} is complete.${completeFeature(dir, state, now, cfg)}`
  state.stage = next
  state.stages[state.stage] = { enteredAt: now }
  writeState(dir, state)
  return `${state.feature} is now at ${STAGES[state.stage].name}. ${requestChecks(state)}`
}

// The risk tier of a change (ADR-0005), set by what it touches, never by who wrote it. The pre-review's
// "Risk:" label can raise it, never lower it, so an agent cannot talk its own work down.
const TIERS = ['low', 'medium', 'high']
const DOCS_ONLY = ['**/*.md', 'docs/**', '**/*.txt', 'specs/**', ...['svg', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'ico'].map(e => `**/*.${e}`)]
const ALWAYS_A_PERSON = ['.github/**', '**/migrations/**']
export function riskTier(dir, all, preText = '', cfg = loadConfig(dir)) {
  const why = []
  // The plugin's own state and settings are not part of the change: agents cannot write them at all.
  const files = all.filter(f => !f.startsWith('.ai-sdlc/'))
  const high = files.filter(f => matches(f, [...cfg.highRiskPaths, ...cfg.askPaths, ...ALWAYS_A_PERSON]))
  if (high.length) why.push(`${high.slice(0, 3).join(', ')} ${high.length > 1 ? 'are' : 'is'} on a high-risk path, so the org's review rules decide who looks`)
  const destructive = destructiveMigrations(dir, cfg)
  if (destructive.length) why.push(`${destructive.join(', ')} alters or drops data`)
  const code = files.filter(f => !matches(f, DOCS_ONLY))
  const rule = why.length ? 'high' : code.length ? 'medium' : 'low'
  if (rule === 'medium') why.push(`it changes code (${code.slice(0, 3).join(', ')})`)
  if (rule === 'low') why.push('it changes only documents and specs')
  const label = preText.match(/Risk:\s*(low|medium|high)\b/i)?.[1]?.toLowerCase() ?? null
  const tier = TIERS[Math.max(TIERS.indexOf(rule), label ? TIERS.indexOf(label) : 0)]
  return { tier, rule, label, why }
}

// What a gate's approval covers (ADR-0005): the spec's text at Plan, the plan at Design, and otherwise
// the content of every file the change touches. Committing, amending or rebasing the same content does
// not lapse it; any new content does.
export function gateFingerprint(dir, state, stage, cfg = loadConfig(dir)) {
  const folder = path.join(dir, cfg.specsDir, state.feature)
  const read = f => (fs.existsSync(path.join(folder, f)) ? fs.readFileSync(path.join(folder, f), 'utf8').replace(/\r\n/g, '\n') : '')
  // The intent is part of what Plan approves, so a new one lapses a waiting gate 1.
  const intent = state.intent ? JSON.stringify([state.intent.change, state.intent.smallest, state.intent.dropIf]) : ''
  // db-design.md's sections approved at Plan and Design; its Build and Release sections may grow later
  // without lapsing an approval.
  // Nothing when the feature has no db-design.md, so other features hash exactly as before.
  const db = (...hs) => (state.dataDoc ? hs.map(h => `${h}\n${section(read('db-design.md'), h) ?? ''}`).join('\n') : '')
  if (stage === 1) return sha256(read('prd.md') + read('acceptance.feature') + intent + db('## Data impact'))
  if (stage === 3) return sha256(read(designDoc(dir, state)) + db('## Data model', '## Migration plan (expand-contract)'))
  const files = changedFiles(dir, cfg).map(f => f.file).filter(f => !f.startsWith(`${cfg.specsDir}/`) && !f.startsWith('.ai-sdlc/')).sort()
  const hashes = contentHashes(dir, files)
  return sha256(files.map(f => `${f}:${hashes[f] ?? 'deleted'}`).join('\n'))
}

// What Verify reviewed, file by file, so Release can tell reviewed code from code added later.
export const contentHashes = (dir, files) => Object.fromEntries(files.filter(f => fs.existsSync(path.join(dir, f)) && fs.statSync(path.join(dir, f)).isFile())
  .map(f => [f, sha256(lf(fs.readFileSync(path.join(dir, f), 'utf8')))]))

// Code that changed after Verify reviewed it never reached a reviewer (ADR-0005). A file committed
// later with the content the review saw is not new.
export function unreviewedChanges(dir, state, cfg = loadConfig(dir)) {
  if (!state.reviewedSha || git(`cat-file -t ${state.reviewedSha}`, dir) !== 'commit') return []
  const reviewed = state.reviewedHashes ?? {}
  return git(`diff --name-only ${state.reviewedSha} HEAD`, dir).split('\n')
    .filter(f => f && !f.startsWith(`${cfg.specsDir}/`) && !f.startsWith('.ai-sdlc/'))
    .filter(f => !(f in reviewed) || contentHashes(dir, [f])[f] !== reviewed[f])
}

// Every step of a small feature, said once at the start (short-light-path): an agent that has to find the next
// step reads five command files and ten templates first.
// A bug or a task has its own steps (short-bug-task-path); a hotfix has none here, since a person declares it.
export function shortPath(dir, state) {
  const { feature } = state
  const shape = shapeOf(state)
  const added = (state.kinds ?? []).filter(k => k !== shape)
  const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sdlc.mjs')
  const enough = added.length ? `This work is also ${added.join(' and ')}: that adds sections or documents, and each request names the ones missing.` : 'It is enough on its own: open a command file or a standard only when a step is unclear or refused.'
  const review = `sdlc review ${feature}. Under 30 code lines and no high-risk path, review the diff yourself against standards/code-review-checklist.md; otherwise the pre-reviewer agent does. Fix what it finds and commit.${hasApp(dir) ? ` After a code change, sdlc run ${feature} again.` : ''}`
  const ship = `sdlc ship ${feature}, which runs the gate, pushes and raises the PR. Then read the PR's file list: every file you changed is in it`
  const changelog = fs.existsSync(path.join(dir, 'CHANGELOG.md')) ? ` Add changelog.d/${feature}.md (or what the repo's own rules say).` : ''
  // With no proofCommand the red gate run before the fix is the proof, and "sdlc proof" refuses.
  const proof = loadConfig(dir).proofCommand ? `sdlc proof ${feature} --files <the test file> (it must fail on the old code), ` : ''
  // Only a repo with an app that starts is told to run it (run-like-a-user).
  const run = hasApp(dir) ? ` Then run the app like a user: sdlc run ${feature}. The first time it writes journey.mjs with an example to fill in; after that it starts the app, takes your steps and reads console and network errors. Fix and run again until it is green.` : ''
  const steps = {
    light: [
      `Write prd.md and acceptance.feature, short, then: sdlc request ${feature}. If it waits for a person: sdlc ask ${feature}.`,
      `sdlc gate ${feature} records the baseline. Write tasks.md: "## Approach", ten lines at most. Write a test per criterion, named after it (AC-1 ...), in a file that names ${feature}, and see it fail; then the code.${changelog}${run} Commit, then: sdlc gate ${feature} and sdlc request ${feature}.`,
      review,
      `Write pr.md (the review prints its outline), then: sdlc proof ${feature} (the new tests must fail on the old code) and ${ship}.`,
    ],
    bug: [
      `Write the test that reproduces it, then: sdlc gate ${feature}. It must fail: that run records the repro.`,
      `Make the smallest fix. Fill bug.md down to "## Fix", short.${changelog}${run && ` If a user meets the bug in the app, run it too: sdlc run ${feature}.`} Commit, then: sdlc gate ${feature}, ${proof}sdlc request ${feature}.`,
      `${review}${proof ? ' If the test changed, prove it again.' : ''}`,
      `Fill the rest of bug.md, then: ${ship}.`,
    ],
    task: [
      `sdlc gate ${feature} records the baseline.`,
      `Make the change. See any new test fail without the change. Fill task.md down to "## Behaviour change", short.${changelog} Commit, then: sdlc gate ${feature} and sdlc request ${feature}.`,
      review,
      `Fill the rest of task.md, then: ${ship}.`,
    ],
  }[shape]
  return `The whole path to a raised PR (sdlc is: node "${cli}"). ${enough}\n${steps.map((s, n) => `${n + 1}. ${s}`).join('\n')}`
}

// What the stage's request will check, said when the stage starts rather than found at the request (#76).
export function requestChecks(state) {
  const spec = stageSpec(state)
  const docs = Object.entries(spec.docs ?? {}).map(([d, h]) => `; ${d}: ${h.join(', ')}`).join('')
  // The light lane's Define (light-prd-weight) refuses only on its own headings; the rest of the PRD warns.
  if ((LANES[shapeOf(state)]?.advisory ?? []).includes(state.stage)) return `Its request checks ${spec.artefact}: ${spec.headings.join(', ')}${docs}, plus the "## Intent"; the other PRD sections, the Definition of done and the non-functional lines only warn.`
  return `Its request checks ${spec.artefact}: ${spec.headings.join(', ')}${docs}; its Definition of done checklist, if it has one, ticked ("- [x]" or "- N/A: <reason>")${state.stage === 1 ? '; each question asked answered "A: ..." or marked unanswered' : ''}.`
}
