#!/usr/bin/env node
// The only way agents move a feature through the cycle. Approvals are not here:
// a human records them by typing "sdlc approve <feature> <stage>" in the prompt.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { readRequests, STAGES, root, git, gitOk, branchName, loadConfig, readState, writeState, listFeatures, missingHeadings, isFrozen, destructiveMigrations,
  stageSpec, section, stripComments, matches, changedFiles, changedLines, createFeature, copyTemplate, templateFor, TEMPLATES, overdueGates, overduePostmortems,
  KINDS, trustedGates, promotable, readTrust, writeTrust, lessonPaid, lessonProblem, lessonsOwed, audit, withIntent, INTENT_PARTS, autonomy, designDoc, BRANCH_AUTO, branchAutoBlock, overviewFile, decisionProblems, openDoneItems, slicesOf, roadmapProblems, LANES, shapeOf, laneName, baseCommit, baseRef, configFile, codeTree, passingCount, mainWorktree, worktrees, featureDir, relPath, detectChecks, isDotnet, setCheck, toolEnv, copyGenerated, PR_REVIEW } from './lib.mjs'
import { check, conformance, OKF_VERSION, relevant, writeIndex } from './knowledge.mjs'
import { collect, analyze, report, approvalSignals, approvalLines } from './retro.mjs'
import { brokenRules, runFeedback } from './feedback.mjs'
import { buildChecks, gateOf, whyNot } from './checks.mjs'
import { writePermissions } from './permissions.mjs'
import { lint, requirementsFrom } from './gherkin.mjs'
import { packet, packetText, parseLedger, ledgerProblems } from './review.mjs'
import { boardProblems } from './design-review.mjs'
import { roadmapOf, sliceProblems, waiting } from './slices.mjs'
import { matrix, matrixText } from './testmatrix.mjs'
import { trace, traceText, traceBack } from './trace.mjs'
import { workTokens, tokensText } from './tokens.mjs'
const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
import { factsGateProblems, assumptionProblems } from './facts.mjs'
import { erProblems, openapiProblems, breakingChanges, undefinedFields } from './contracts.mjs'
import { runJourney, runProblems } from './journey.mjs'
import { solutionWarnings } from './solutions.mjs'
import { parseSpecKit, prdFromSpecKit, featureFromSpecKit } from './speckit.mjs'
import { runProof, lockedFiles, isProved, proofProblems, noProofCheck, shortPath, advanceFeature, completeFeature, overdueOutcomes, riskTier, gateFingerprint, unreviewedChanges, contentHashes, readTriggers, addTrigger, clearTriggers, repeatedFindings, requestChecks } from './loop.mjs'

const dir = root()
// owner/repo from the origin remote, in any form: git@github.com:o/r.git, https://github.com/o/r, or a
// proxy URL that ends in /o/r. Null when there is no origin, or it is a folder: its last two names are nobody's repo
// (issue #168). Read as the person wrote it first, then as git rewrites it (url.<base>.insteadOf).
const githubRepo = () => [git('config --get remote.origin.url', dir), git('remote get-url origin', dir)]
  .filter(u => /^([\w+.-]+:\/\/|[^/\\:]{2,}:)/.test(u) && !/^file:/i.test(u))
  .map(u => u.replace(/\.git\/?$/, '').match(/[/:]([\w.-]+)\/([\w.-]+)\/?$/)?.slice(1, 3).join('/')).find(Boolean) ?? null
const needGithub = () => githubRepo() ?? fail(`origin (${git('remote get-url origin', dir) || 'none set'}) is not a GitHub repo, so there is nowhere to open the PR. Nothing was pushed. Point origin at the GitHub repo and run it again.`)
const [cmd, feature, ...rest] = process.argv.slice(2)
const flag = name => {
  const i = rest.indexOf(`--${name}`)
  return i === -1 ? undefined : rest[i + 1]
}

// The branches no work lives on: the one this repo's work goes to, whatever its name, and the protected ones.
const mainlines = cfg => [...new Set([baseRef(dir, cfg)?.replace(/^origin\//, ''), ...cfg.protectedBranches])].filter(Boolean)
// Origin names its default branch and sends it as it is now, so the base is right after a rename, a "git init" and
// in a clone of one branch. One time cap covers it all; offline, what is recorded stands.
const askOrigin = cfg => {
  const end = Date.now() + 20000
  const ask = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8', timeout: Math.max(1, end - Date.now()), env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } })
  const said = ask('ls-remote', '--symref', 'origin', 'HEAD')
  const home = said.stdout?.match(/^ref: refs\/heads\/(\S+)/)?.[1]
  for (const b of said.status !== 0 ? [] : home ? [home] : cfg.protectedBranches) ask('fetch', '--quiet', 'origin', `+${b}:refs/remotes/origin/${b}`)
  if (home) git(`symbolic-ref refs/remotes/origin/HEAD refs/remotes/origin/${home}`, dir)
  return said.status === 0
}

// The branch new work lives on (branch-convention): --branch names one; else the branch checked out, when
// it is the developer's own (not protected, no other work on it); else the repo's convention (branchNames),
// created and switched to here, so "sdlc bug <slug>" on main leaves you on bugfix/<slug>.
const startBranch = lane => {
  const cfg = loadConfig(dir)
  const here = git('rev-parse --abbrev-ref HEAD', dir)
  const given = flag('branch')
  const own = here && here !== 'HEAD' && !mainlines(cfg).includes(here) && !listFeatures(dir).some(s => s.branch === here)
  const branch = given ?? (own ? here : branchName(cfg, lane, feature, flag('ticket') ?? flag('issue')))
  return { branch, go: () => {
    if (!here || here === 'HEAD' || here === branch) return ''
    const exists = gitOk(`rev-parse --verify --quiet refs/heads/${branch}`, dir)
    const sw = spawnSync('git', ['switch', ...(exists ? [] : ['-c']), branch], { cwd: dir, encoding: 'utf8' })
    return sw.status === 0 ? ` On branch ${branch}${exists ? '' : `, new from ${here}`}.` : ` Switch to ${branch} before you go on (git switch ${exists ? '' : '-c '}${branch}): ${(sw.stderr || sw.stdout).trim()}`
  } }
}
const fail = msg => {
  console.error(msg)
  process.exit(1)
}
// Close work whose PR merged with its checks green (merged-closes-spec). The merged PR is the evidence a
// person accepted it and the checks proved it, so finished work needs no typed close. Reads GitHub only,
// through REST. Returns one line per feature looked at; { closed } is true for each one it closed.
const ghRead = p => {
  const r = spawnSync('gh', ['api', p], { cwd: dir, encoding: 'utf8' })
  try { return r.status === 0 ? JSON.parse(r.stdout) : null } catch { return null }
}
const GREEN = ['success', 'neutral', 'skipped']
const closeIfMerged = (state, prNumber) => {
  const slug = githubRepo()
  const cfg = loadConfig(dir)
  const open = why => ({ closed: false, line: `${state.feature}: ${state.closedAt ? 'merge not recorded' : 'still open'}, ${why}` })
  if (!slug) return open('no GitHub origin to read its PR from')
  const merged = p => p?.merged_at && mainlines(cfg).includes(p.base?.ref)
  let pr
  if (prNumber) {
    pr = ghRead(`repos/${slug}/pulls/${prNumber}`)
    if (!pr) return open(`PR #${prNumber} could not be read`)
    if (!merged(pr)) return open(`PR #${prNumber} is not merged into ${mainlines(cfg).join(' or ')}`)
    // A PR from another branch counts only if it carries this spec's documents, so one PR cannot close
    // unrelated work. A state.json alone does not count: other work's commits can carry it.
    const files = pr.head?.ref === state.branch ? null : ghRead(`repos/${slug}/pulls/${prNumber}/files?per_page=100`)
    const own = f => f.filename?.startsWith(`${cfg.specsDir}/${state.feature}/`) && !f.filename.endsWith('/state.json')
    if (files && !files.some(own)) return { closed: false, refused: true, line: `${state.feature}: still open, PR #${prNumber} is from ${pr.head?.ref} and does not carry the documents in ${cfg.specsDir}/${state.feature}/` }
    if (!files && pr.head?.ref !== state.branch) return open(`the files of PR #${prNumber} could not be read`)
  } else {
    const owner = slug.split('/')[0]
    const list = ghRead(`repos/${slug}/pulls?state=closed&head=${owner}:${encodeURIComponent(state.branch)}&per_page=100`)
    if (!list) return open(`its PRs could not be read (gh api repos/${slug}/pulls)`)
    // Work that Verify closed was merged after that: an earlier PR from the branch carried other work.
    pr = list.find(p => merged(p) && !(Date.parse(p.merged_at) < Date.parse(state.closedAt)))
    if (!pr) return open(`no merged PR from ${state.branch}${list.length ? '' : ' yet'}. If it merged from another branch: sdlc merged ${state.feature} --pr <n>`)
    // The list leaves out who merged it; the PR itself says.
    pr = ghRead(`repos/${slug}/pulls/${pr.number}`) ?? pr
  }
  const runs = ghRead(`repos/${slug}/commits/${pr.head.sha}/check-runs?per_page=100`)?.check_runs ?? []
  let checks = runs.map(c => `${c.name}: ${c.conclusion ?? c.status}`)
  const red = runs.filter(c => c.status !== 'completed' || !GREEN.includes(c.conclusion))
  if (red.length) return open(`PR #${pr.number} merged but its checks were not green: ${red.map(c => `${c.name} ${c.conclusion ?? c.status}`).join(', ')}`)
  if (!runs.length) {
    // Commit statuses, for a repo whose CI reports through them instead of check runs.
    const status = ghRead(`repos/${slug}/commits/${pr.head.sha}/status`)
    if (status?.state !== 'success' || !status.statuses?.length) return open(`PR #${pr.number} merged but no check ran on it`)
    checks = status.statuses.map(s => `${s.context}: ${s.state}`)
  }
  const now = new Date().toISOString()
  state.merged = { pr: pr.number, url: pr.html_url, mergedAt: pr.merged_at, mergedBy: pr.merged_by?.login ?? null, base: pr.base.ref, mergeSha: pr.merge_commit_sha, headSha: pr.head.sha, checks }
  audit(dir, { event: 'merged', feature: state.feature, pr: pr.number, by: state.merged.mergedBy, at: now })
  // What Verify closed keeps its date and its running follow-ups: only the merge is new.
  if (state.closedAt) {
    writeState(dir, state)
    return { closed: false, line: `${state.feature}: merge of PR #${pr.number} recorded.` }
  }
  if (state.stages[state.stage]) state.stages[state.stage].leftAt = pr.merged_at
  state.closedBy = `merge of PR #${pr.number}${pr.merged_by?.login ? ` by ${pr.merged_by.login}` : ''}`
  const follow = completeFeature(dir, state, pr.merged_at, cfg)
  return { closed: true, line: `${state.feature}: closed, PR #${pr.number} merged${pr.merged_by?.login ? ` by ${pr.merged_by.login}` : ''} on ${pr.merged_at.slice(0, 10)} with ${checks.length} check${checks.length === 1 ? '' : 's'} green.${follow}` }
}
// Starting new work closes what has merged since, so the board stays true without anyone typing a close.
// It never stops the start: no origin, no gh or no network only leaves the work open.
const closeMergedQuietly = except => {
  if (!githubRepo()) return
  for (const s of listFeatures(dir).filter(s => !s.closedAt && s.feature !== except && s.branch)) {
    const r = closeIfMerged(s)
    if (r.closed) console.log(r.line)
  }
}

// The feedback loop that ends a run (feedback-loop): it files the run's friction on the plugin's issues
// and never fails the run. Prints one line per thing it did.
const feedbackAfter = (run, features) => {
  try {
    for (const line of runFeedback(dir, { run, features, here: githubRepo() })) console.log(`Feedback: ${line.replace(/^Feedback: /, '')}`)
  } catch (e) {
    console.log(`Feedback: skipped (${e.message})`)
  }
}

const need = () => {
  if (!feature) fail(`Usage: sdlc ${cmd} <feature>`)
  const state = readState(dir, feature)
  const home = state ? dir : featureDir(dir, feature)
  if (home !== dir) fail(`"${feature}" lives in another worktree. Run this there: cd "${home}"`)
  if (!state) fail(`No feature "${feature}". Run: sdlc init <feature>`)
  return state
}
// The work in this checkout, then what the repo's other worktrees hold on its own branch, each slug once.
const allFeatures = () => {
  const all = listFeatures(dir)
  for (const { where, branch } of worktrees(dir)) {
    try {
      all.push(...listFeatures(where).filter(s => s.branch === branch && !all.some(a => a.feature === s.feature)).map(s => ({ ...s, worktree: where })))
    } catch (e) { console.error(`The work in ${where} could not be read: ${e.message}`) }
  }
  return all
}
// The gate, proof, review and Build or Verify requests judge the diff of the branch checked out, so
// they run only on the feature's own branch: otherwise one feature is judged by another's code.
const onBranch = state => {
  const here = git('rev-parse --abbrev-ref HEAD', dir)
  if (state.branch && here !== state.branch) fail(`${feature} lives on ${state.branch}, but ${here} is checked out, so its diff would be the wrong one. Switch first: git switch ${state.branch}`)
  // With no commit to measure from, every check of the change sees an empty one and passes, so the work stops here.
  const cfg = loadConfig(dir)
  const raises = ['ship', 'pr'].includes(cmd)
  const reached = !(raises || cmd === 'gate' || !baseCommit(dir, cfg)) || askOrigin(cfg)
  const base = baseRef(dir, cfg)
  const why = !base && !reached ? 'origin could not be reached, and this clone has no copy of its default branch'
    : !base ? 'origin did not name a default branch. Check the remote, or run "git remote set-head origin <branch>"'
      : raises && mainlines(cfg)[0] === state.branch ? `${state.branch} is origin's default branch itself. Move the work to its own branch, or change the default on the remote`
        : !baseCommit(dir, cfg) && `this clone shares no history with ${base}. If it is shallow, run "git fetch --unshallow"`
  if (why && (raises || git('remote', dir))) fail(`Cannot measure what ${feature} changes: ${why}, then run this again.`)
}
const kinds = () => {
  const list = (flag('kind') ?? '').split(',').map(k => k.trim()).filter(Boolean)
  const unknown = list.filter(k => !KINDS[k])
  if (unknown.length) fail(`Unknown kind ${unknown.join(', ')}. Kinds: ${Object.keys(KINDS).join(', ')}`)
  return list
}
// A bug that escaped a shipped feature is evidence against every gate that feature passed: each
// one loses its clean streak and any promotion. This only ever tightens, so agents may record it.
const chargeEscape = (causedBy, bug) => {
  const source = readState(dir, causedBy)
  const now = new Date().toISOString()
  source.escapes = [...(source.escapes ?? []), { bug, at: now }]
  writeState(dir, source)
  const ledger = readTrust(dir)
  const passed = Object.entries(source.gates).filter(([, g]) => g.status === 'approved').map(([stage]) => `${shapeOf(source)}:${stage}`)
  for (const key of passed) {
    const was = ledger[key] ?? {}
    ledger[key] = { ...was, streak: 0, promoted: false, escapes: (was.escapes ?? 0) + 1, ...(was.promoted ? { demotedAt: now, demotedBy: `escape: bug ${bug}` } : {}) }
  }
  writeTrust(dir, ledger)
  return `Charged to ${causedBy}: gates ${passed.join(', ') || 'none'} lose their streak${passed.some(k => readTrust(dir)[k]?.demotedBy === `escape: bug ${bug}`) ? ' and promotion' : ''}.`
}
// A task line: "- [ ] T1 ...", "- T1 ...", "1. [ ] T1 ..." or "- [ ] **T1** ..." (pre-review F-5).
const TASK_LINE = /^\s*(?:[-*]|\d+\.)\s*(?:\[[ xX]\]\s*)?\**(T\d+)\b\**(.*)$/gm
// Issue #26: task order is data. Every task in tasks.md names what it waits for ("depends-on: []" for
// nothing), only tasks that exist, and never in a loop, so batches can be released in order.
const taskProblems = text => {
  const tasks = new Map([...(section(text, '## Tasks') ?? '').matchAll(TASK_LINE)].map(m => [m[1], m[2]]))
  const problems = []
  const deps = new Map()
  for (const [id, rest] of tasks) {
    const list = rest.match(/depends-on:\s*\[([^\]]*)\]/)
    if (!list) problems.push(`tasks.md: ${id} has no "depends-on: []". Every task ends with the tasks it waits for, for example "depends-on: [T1]", or "depends-on: []" when it waits for none`)
    deps.set(id, (list?.[1] ?? '').split(',').map(d => d.trim()).filter(Boolean))
    for (const d of deps.get(id)) if (!tasks.has(d)) problems.push(`tasks.md: ${id} depends on ${d}, which is not a task here`)
  }
  const done = new Set()
  const visit = (id, trail) => {
    if (trail.includes(id)) return [...trail.slice(trail.indexOf(id)), id]
    if (done.has(id) || !tasks.has(id)) return null
    for (const d of deps.get(id)) {
      const loop = visit(d, [...trail, id])
      if (loop) return loop
    }
    done.add(id)
    return null
  }
  for (const id of tasks.keys()) {
    const loop = visit(id, [])
    if (loop) return [...problems, `tasks.md: the tasks wait for each other in a loop (${loop.join(' > ')}), so none can start`]
  }
  return problems
}
// What the gate command needs and cannot find: its own program, or a file or folder it names. A module a
// test imports is not the command's fault: that is how a red-first run looks.
function commandBroken(command, out) {
  const tokens = command.match(/"[^"]*"|'[^']*'|\S+/g)?.map(t => t.replace(/^["']|["']$/g, '')) ?? []
  const program = tokens[0]
  const notFound = out.match(/(?:^|\s|:)(\S+): (?:command )?not found|'(\S+)' is not recognized as an internal or external command/m)
  if (notFound && [notFound[1], notFound[2]].includes(program)) return notFound[0].trim()
  const named = new Set(tokens.slice(1).filter(t => !t.startsWith('-')).map(t => path.resolve(dir, t).replace(/[\\/]+$/, '')))
  for (const m of out.matchAll(/Cannot find module '([^']+)'|Could not find '([^']+)'/g)) {
    const missing = path.resolve(dir, m[1] ?? m[2]).replace(/[\\/]+$/, '')
    if (named.has(missing)) return m[0]
  }
  return null
}

// Field names the feature's contract does not define: a warning at Design and Build, never a refusal.
const fieldWarnings = state => {
  const folder = path.join(dir, loadConfig(dir).specsDir, state.feature)
  if (!fs.existsSync(openapiFile(state))) return []
  const docs = Object.fromEntries(['acceptance.feature', 'tasks.md'].filter(f => fs.existsSync(path.join(folder, f))).map(f => [f, fs.readFileSync(path.join(folder, f), 'utf8')]))
  const missing = undefinedFields(fs.readFileSync(openapiFile(state), 'utf8'), docs)
  return missing.length ? [`field names not defined in openapi.yaml: ${missing.map(m => `${m.name} (${m.where})`).join(', ')}. Use the contract's names, or add them to it`] : []
}
// Work across repos (issue #27 d, #26 packets). Each task names its repos ("repos: [web]", this repo when
// absent); architecture-overview.md (the capability's, or the feature's own) declares the systems under change.
const thisRepo = () => path.basename(git('remote get-url origin', dir) || dir).replace(/\.git$/, '')
const tasksOf = text => [...(section(text, '## Tasks') ?? '').matchAll(TASK_LINE)].map(([line, id, rest]) => ({
  line: line.trim(),
  id,
  repos: (rest.match(/repos:\s*\[([^\]]*)\]/)?.[1] ?? thisRepo()).split(',').map(s => s.trim()).filter(Boolean),
  deps: (rest.match(/depends-on:\s*\[([^\]]*)\]/)?.[1] ?? '').split(',').map(s => s.trim()).filter(Boolean),
  scenarios: [...rest.matchAll(/\bAC-\d+\b/g)].map(m => m[0]),
}))
const CHANGE_TYPES = ['new', 'modified', 'config-only', 'consumer-only (verify)']
const systemsOf = text => (section(text, '## Systems under change') ?? '').split('\n').filter(l => /^\s*\|/.test(l) && !/^\s*\|[\s:|-]+$/.test(l)).slice(1)
  .map(l => l.split('|').slice(1, -1).map(c => c.trim().replace(/`/g, ''))).map(([system, type, owner, contract, data, order]) => ({ system, type, owner, contract, data, order }))
const systemProblems = state => {
  const folder = path.join(dir, loadConfig(dir).specsDir, state.feature)
  const tasks = fs.existsSync(path.join(folder, 'tasks.md')) ? tasksOf(fs.readFileSync(path.join(folder, 'tasks.md'), 'utf8')) : []
  const repos = [...new Set(tasks.flatMap(t => t.repos))]
  const file = overviewFile(dir, state)
  if (!fs.existsSync(file)) return repos.length > 1 ? [`tasks.md names more than one repo (${repos.join(', ')}): write ${path.relative(dir, file).split(path.sep).join('/')} from the plugin's architecture-overview.md template, with a "## Systems under change" table, before the tasks are built`] : []
  const systems = systemsOf(fs.readFileSync(file, 'utf8'))
  const problems = systems.filter(s => !CHANGE_TYPES.includes(s.type)).map(s => `architecture-overview.md: ${s.system} has change type "${s.type}": use new, modified, config-only or consumer-only (verify)`)
  for (const t of tasks) for (const repo of t.repos.filter(r => !systems.some(s => s.system === r))) problems.push(`architecture-overview.md: ${t.id} changes ${repo}, which is not in "## Systems under change"`)
  // A capability's systems are changed across its features, so one feature need not change them all.
  for (const s of systems.filter(s => !state.capability && ['new', 'modified'].includes(s.type) && !tasks.some(t => t.repos.includes(s.system)))) problems.push(`architecture-overview.md: ${s.system} is ${s.type}, but no task in tasks.md changes it`)
  return problems
}
// The Analyze gate needs acceptance.feature: valid Gherkin that covers every PRD requirement.
const acceptanceProblems = state => {
  const folder = path.join(dir, loadConfig(dir).specsDir, state.feature)
  const file = path.join(folder, 'acceptance.feature')
  if (!fs.existsSync(file)) return ['acceptance.feature does not exist: write every acceptance criterion as a Gherkin scenario']
  const prd = path.join(folder, 'prd.md')
  const reqs = fs.existsSync(prd) ? requirementsFrom(fs.readFileSync(prd, 'utf8')) : []
  // No parsable requirement ids would switch coverage off, so it is a problem in itself.
  const noIds = fs.existsSync(prd) && !reqs.length ? ['prd.md has no requirement ids (R1, R2, ...) in "## Requirements", so coverage cannot be checked'] : []
  return [...noIds, ...lint(fs.readFileSync(file, 'utf8'), reqs.length ? reqs : null).errors.map(e => `acceptance.feature line ${e.line}: ${e.message}`)]
}
// Issue #29: each non-functional need is a requirement acceptance.feature tests, or says why not. A
// security and privacy need that touches auth, payments or personal data is a high-risk path.
const NON_FUNCTIONAL = ['Performance', 'Security and privacy', 'Accessibility', 'Limits and quotas']
const HIGH_RISK_NEED = /\b(auth|authenticat\w*|authori[sz]\w*|passwords?|payments?|credit cards?|card details|personal data|PII|oauth|sso|log ?ins?|sign[- ]?ins?|credentials?|access tokens?|e-?mail addresses?|phone numbers?|home addresses?|GDPR)\b/i
const nonFunctionalProblems = prdText => {
  const body = section(prdText, '## Non-functional requirements')
  if (body === null) return { problems: [], risky: null }
  const reqs = requirementsFrom(prdText)
  const reqText = id => (section(prdText, '## Requirements') ?? '').split('\n').find(l => new RegExp(`^\\s*[-*]?\\s*\\**${id}\\b`).test(l)) ?? ''
  const problems = []
  let risky = null
  for (const need of NON_FUNCTIONAL) {
    const line = body.split('\n').find(l => new RegExp(`^\\s*[-*]\\s*${need}\\s*:`, 'i').test(l))
    if (!line) {
      problems.push(`prd.md "## Non-functional requirements" has no "- ${need}:" line: name the requirement that states it (R3), or write "None, because ..."`)
      continue
    }
    const value = line.replace(/^[^:]*:/, '').trim()
    if (/^None, because \S/i.test(value)) continue
    const ids = value.match(/\bR\d+\b/g) ?? []
    if (!ids.length) problems.push(`prd.md: "${need}: ${value}" is neither a requirement (R1, R2, ...) nor "None, because ...". Write it as a requirement in "## Requirements", so acceptance.feature tests it`)
    for (const id of ids.filter(i => !reqs.includes(i))) problems.push(`prd.md: ${need} names ${id}, which is not in "## Requirements"`)
    if (need === 'Security and privacy') risky = [value, ...ids.map(reqText)].join(' ').match(HIGH_RISK_NEED)?.[0] ?? null
  }
  return { problems, risky }
}
// Data work shows its ER diagram and API work keeps a well-formed OpenAPI file: both only warn. A
// breaking API change against the base branch must be declared in the plan's Contracts section.
const openapiFile = state => path.join(dir, loadConfig(dir).specsDir, state.feature, 'openapi.yaml')
const openapiBreaks = state => {
  const file = openapiFile(state)
  const cfg = loadConfig(dir)
  const base = baseCommit(dir, cfg)
  const rel = path.relative(dir, file).split(path.sep).join('/')
  const before = base ? git(`show ${base}:${rel}`, dir) : ''
  return before ? breakingChanges(before, fs.readFileSync(file, 'utf8')) : []
}
const contractProblems = state => {
  const kinds = state.kinds ?? []
  const folder = path.join(dir, loadConfig(dir).specsDir, state.feature)
  const design = designDoc(dir, state)
  const plan = path.join(folder, design)
  const planText = fs.existsSync(plan) ? fs.readFileSync(plan, 'utf8') : ''
  const db = path.join(folder, 'db-design.md')
  const problems = []
  const warnings = []
  // The ER diagram is in db-design.md, or in plan.md for a data feature started before it.
  if (kinds.includes('data')) warnings.push(...erProblems(state.dataDoc ? (fs.existsSync(db) ? fs.readFileSync(db, 'utf8') : '') : planText, state.dataDoc ? 'db-design.md' : design).map(p => `ER diagram: ${p}`))
  if (kinds.includes('api')) {
    const file = openapiFile(state)
    if (!fs.existsSync(file)) problems.push(`no ${path.relative(dir, file).split(path.sep).join('/')}: API work needs its OpenAPI contract (sdlc api ${state.feature})`)
    else {
      warnings.push(...openapiProblems(fs.readFileSync(file, 'utf8')).map(p => `openapi.yaml: ${p}`))
      const contracts = (section(planText, '## Contracts') ?? '').toLowerCase()
      for (const b of openapiBreaks(state)) if (!contracts.includes('breaking') || !contracts.includes(b.replace(/^removed /, '').split(' no longer')[0].toLowerCase())) problems.push(`openapi.yaml breaks clients (${b}): declare it as breaking in ${design} "## Contracts", with the version bump and migration path`)
    }
  }
  return { problems, warnings }
}
const kindNote = () => (kinds().length ? `, ${kinds().join(', ')}` : '')
const hours = (a, b = new Date().toISOString()) => Math.round((Date.parse(b) - Date.parse(a)) / 36e5 * 10) / 10

// Everything a feature's kinds need at Plan is put in front of the agent before it writes (issue #17):
// facts.md for brownfield and data work, and each kind's PRD sections in prd.md.
const scaffoldKinds = state => {
  if (!['full', 'light'].includes(shapeOf(state))) return
  if ((state.kinds ?? []).some(k => ['brownfield', 'data'].includes(k))) copyTemplate(dir, feature, 'facts.md')
  const prd = path.join(dir, loadConfig(dir).specsDir, feature, 'prd.md')
  if (!fs.existsSync(prd)) return
  let text = fs.readFileSync(prd, 'utf8')
  for (const k of state.kinds ?? []) {
    // A kind with its own document (data: db-design.md) starts it from the template instead, and the
    // feature is stamped so the gates read that document; a feature without the stamp keeps the old homes.
    if (KINDS[k]?.artefact) {
      copyTemplate(dir, feature, KINDS[k].artefact)
      if (k === 'data' && !state.dataDoc) { state.dataDoc = true; writeState(dir, state) }
      continue
    }
    for (const h of KINDS[k]?.headings?.[1] ?? []) if (!text.split(/\r?\n/).some(l => l.trim() === h)) text += `\n${h}\n\n<!-- Required for ${k} work. -->\n`
  }
  fs.writeFileSync(prd, text)
}

// A spec or plan edited after it was approved has not been seen by a person: back to that stage,
// not on to ship. The approvals after it went with the old version, so they go too.
const driftOf = (state, cfg) => (state.dataDoc
  ? [[1, 'Define', 'the spec (prd.md, acceptance.feature, or db-design.md "## Data impact")'], [3, 'Design', `the design (${designDoc(dir, state)}, or db-design.md "## Data model" or "## Migration plan (expand-contract)")`]]
  : [[1, 'Define', 'the spec (prd.md or acceptance.feature)'], [3, 'Design', `the design (${designDoc(dir, state)})`]])
  .find(([s]) => state.stage > s && state.gates[s]?.status === 'approved' && state.gates[s].fingerprint && state.gates[s].fingerprint !== gateFingerprint(dir, state, s, cfg))
const goBack = (state, [back, name, what], cfg = loadConfig(dir)) => {
  const now = new Date().toISOString()
  state.stages[state.stage] = { ...state.stages[state.stage], leftAt: now }
  for (const s of Object.keys(state.gates)) if (Number(s) >= back) delete state.gates[s]
  // Gate runs on the old version go too: a stale Verify count would read as below the baseline.
  for (const s of Object.keys(state.gateRuns ?? {})) if (Number(s) >= back) delete state.gateRuns[s]
  state.stage = back
  state.stages[back] = { enteredAt: now }
  writeState(dir, state)
  audit(dir, { event: back === 1 ? 'spec-drift' : 'plan-drift', feature })
  // ADR-0007: a gate the branch rule passes is requested again on its checks; otherwise a person approves.
  const prdFile = path.join(dir, cfg.specsDir, feature, 'prd.md')
  const risky = back === 3 && fs.existsSync(prdFile) ? nonFunctionalProblems(fs.readFileSync(prdFile, 'utf8')).risky : null
  const next = autonomy(dir) ? `Request the ${name} gate again: it passes on its checks under autonomy.` : BRANCH_AUTO.includes(back) && !branchAutoBlock(dir, { ...state, stage: back, gates: {} }, cfg, risky) ? `Request the ${name} gate again: it passes on its checks on this branch.` : `Request the ${name} gate again so a person approves the new version.`
  return `${what[0].toUpperCase()}${what.slice(1)} has changed since ${name} was approved, so ${feature} goes back to ${name}. ${next} Tests already written stay.`
}

// A request the prompt hook kept (newest is 1) as an intent; the parts a request does not state say so.
const NOT_STATED = 'not stated in the request'
const requestIntent = n => {
  if (n === undefined) return null
  const r = readRequests(dir)[Number(n) - 1]
  if (!/^[1-9]\d*$/.test(n) || !r) fail(`No request ${n}. "sdlc requests" lists what people asked for in this repo, newest first.`)
  return { change: r.text, smallest: NOT_STATED, dropIf: NOT_STATED, by: r.by, at: r.at, from: 'request' }
}

// The gates waiting on a person, oldest first (agile change 3): the human queue is the constraint.
const gateQueue = () => allFeatures().filter(s => !s.closedAt && s.gates[s.stage]?.status === 'waiting')
  .sort((a, b) => Date.parse(a.gates[a.stage].requestedAt) - Date.parse(b.gates[b.stage].requestedAt))

const refuseFrozen = () => isFrozen(dir) && fail('The error budget is spent, so new features wait until a human unfreezes it. Bug, hotfix and reliability tasks stay open (sdlc bug, sdlc task).')

const commands = {
  // What people asked for in this repo, newest first, as the prompt hook kept it (request-as-intent).
  requests() {
    const all = readRequests(dir)
    if (!all.length) return console.log('No requests kept yet: the prompt hook keeps what a person asks for in this repo.')
    all.forEach((r, i) => console.log(`${i + 1}. ${r.by}, ${String(r.at).slice(0, 16)}: ${r.text.replace(/\s+/g, ' ').slice(0, 200)}`))
    console.log('Start work with one as its intent: sdlc init <slug> --request <n>')
  },

  // Create a feature at stage 1, in the light lane unless --full. Starting full is always allowed
  // (it only adds the Design gate); only a human moves a feature from full to light ("sdlc lane").
  init() {
    if (!feature || !/^[a-z0-9][a-z0-9-]*$/.test(feature)) fail('Usage: sdlc init <feature-slug> [--full] [--kind a,b] [--branch <name>] [--capability <capability>] [--request <n>]')
    // Work opened without its request takes it here; an intent it has is never replaced (first-run-friction).
    const opened = readState(dir, feature)
    if (opened?.stage === 1 && !opened.intent && flag('request')) {
      opened.intent = requestIntent(flag('request'))
      writeState(dir, opened)
      audit(dir, { event: 'intent-from-request', feature, by: opened.intent.by, change: opened.intent.change })
      return console.log(`${feature}'s intent is now ${opened.intent.by}'s request, in their words: "${opened.intent.change}".`)
    }
    if (opened) fail(`Feature "${feature}" already exists.`)
    refuseFrozen()
    // An optional WIP limit a person sets: new features wait while that many gates wait on a person.
    const wip = loadConfig(dir).wipLimit
    const queued = wip ? gateQueue().length : 0
    if (wip && queued >= wip) fail(`${queued} gate${queued === 1 ? ' waits' : 's wait'} on a person (wipLimit ${wip}): clear the queue before starting a feature (sdlc status lists it). Bugs and tasks stay open.`)
    // A slice of a big capability (issue #28) names it, so status can show the capability's slices.
    const capability = flag('capability')
    const slices = capability && `${loadConfig(dir).specsDir}/${capability}/slices.md`
    if (capability && !fs.existsSync(path.join(dir, slices))) fail(`No ${slices}: write the capability's outcome and slices there first (template: slices.md).`)
    // A slice is one agent's work, so one cut badly is sent back before anything is created (plan-slice-size).
    const planned = !capability && roadmapOf(dir, feature)
    if (planned) fail(`${feature} is a slice of ${planned}: start it with sdlc init ${feature} --capability ${planned}`)
    if (capability) {
      const text = fs.readFileSync(path.join(dir, slices), 'utf8')
      if (!slicesOf(text).some(s => s.slug === feature)) fail(`${feature} is not a slice in ${slices}: add its line there first.`)
      const badCut = sliceProblems(dir, text, feature)
      if (badCut.length) fail(`${feature} is not ready to start. Fix its line in ${slices}, then start it again:\n${badCut.map(p => `- ${p}`).join('\n')}`)
    }
    const lane = rest.includes('--full') ? 'full' : 'light'
    // A capability's intent is given once (unattended-runs R7): a new slice starts with the words a person
    // gave another slice, marked as carried over. One carried over is never carried again.
    const given = capability && listFeatures(dir).find(s => s.capability === capability && s.intent && !s.intent.inheritedFrom)
    // The person's own request as the intent (request-as-intent): the prompt hook kept it in their words, so
    // the agent only picks which one asked for this work, and nobody types a line for it.
    const asked = requestIntent(flag('request'))
    const start = startBranch(lane)
    const intent = asked ?? (given ? { ...given.intent, inheritedFrom: given.feature } : null)
    const state = createFeature(dir, { feature, lane, branch: start.branch, extra: { kinds: kinds(), ...(capability ? { capability } : {}), ...(intent ? { intent } : {}) } })
    const prd = copyTemplate(dir, feature, 'prd.md')
    const feat = copyTemplate(dir, feature, 'acceptance.feature')
    // The script writes the line: the PRD itself waits for the person's intent.
    if (capability) fs.writeFileSync(path.join(dir, prd), fs.readFileSync(path.join(dir, prd), 'utf8').replace(/^(# PRD: .*\n)/, `$1\nCapability: ${capability} (${slices})\n`))
    if (capability) copyTemplate(dir, capability, 'architecture-overview.md')
    scaffoldKinds(state)
    if (asked) audit(dir, { event: 'intent-from-request', feature, by: asked.by, change: asked.change })
    else if (given) audit(dir, { event: 'intent-carried', feature, from: given.feature, by: given.intent.by })
    if (capability) for (const p of roadmapProblems(fs.readFileSync(path.join(dir, slices), 'utf8'))) console.log(`Warning: ${slices}: ${p}`)
    console.log(`Created ${feature} at Define, ${lane} lane${kindNote()}. Write ${prd} and ${feat}; one approval covers both. ${requestChecks(state)}${asked ? ` Its intent is ${asked.by}'s request, in their words: "${asked.change}".` : given ? ` Its intent is carried over from ${given.feature}, in ${given.intent.by}'s words.` : readRequests(dir).length ? ` It has no intent yet: if a request in "sdlc requests" asked for this work, attach it: sdlc init ${feature} --request <n>.` : ''}${start.go()}`)
    if (lane === 'light') console.log(shortPath(dir, state))
    closeMergedQuietly(feature)
  },

  // The slice of a capability to work next (unattended-runs R6): the first not complete, not placed later,
  // whose dependencies are complete. It reads the states in this checkout.
  next() {
    const file = path.join(dir, loadConfig(dir).specsDir, feature ?? '', 'slices.md')
    if (!feature || !fs.existsSync(file)) fail('Usage: sdlc next <capability>, for a capability with a slices.md')
    const slices = slicesOf(fs.readFileSync(file, 'utf8'))
    const dropped = slug => /Status:\s*dropped\b/i.test(slices.find(s => s.slug === slug)?.line ?? '')
    // Complete means Verify passed: work a person closed (it has a reason) was retired, not finished.
    const retired = slug => !!readState(dir, slug)?.closedReason
    const done = slug => (!!readState(dir, slug)?.closedAt && !retired(slug)) || !!slices.find(s => s.slug === slug)?.shipped
    const open = slices.filter(s => !done(s.slug) && !dropped(s.slug) && !retired(s.slug))
    if (!open.length) return console.log(`Every slice of ${feature} is complete.`)
    const ready = open.find(s => s.horizon !== 'later' && s.dependsOn.every(done))
    // A dependency that can never complete is named, so the slice does not wait without a reason.
    const why = d => (!slices.some(s => s.slug === d) ? `${d} (not a slice in slices.md)` : dropped(d) ? `${d} (dropped)` : retired(d) ? `${d} (closed by a person, not finished)` : d)
    if (!ready) return console.log(`Nothing is ready: ${open.map(s => (s.horizon === 'later' ? `${s.slug} is placed later` : `${s.slug} waits for ${s.dependsOn.filter(d => !done(d)).map(why).join(', ')}`)).join('; ')}.`)
    const state = readState(dir, ready.slug)
    console.log(`Next: ${ready.slug} (${state ? `at ${STAGES[state.stage].name}` : 'not started'}).${state ? '' : ` Start it: sdlc init ${ready.slug} --capability ${feature}`}`)
  },

  // A small change with no new behaviour to specify (a dependency bump, config, a refactor, docs).
  task() {
    if (!feature || !/^[a-z0-9][a-z0-9-]*$/.test(feature)) fail('Usage: sdlc task <task-slug>')
    if (readState(dir, feature)) fail(`"${feature}" already exists.`)
    if (kinds().includes('data')) fail('Data work is a feature, so the DBA reviews it. Use: sdlc init <slug> --kind data')
    const start = startBranch('task')
    const state = createFeature(dir, { feature, lane: 'task', branch: start.branch, extra: { kinds: kinds() } })
    const doc = copyTemplate(dir, feature, 'task.md')
    console.log(`Created task ${feature} at Build${kindNote()}. Document: ${doc}.${start.go()}\n${shortPath(dir, state)}`)
    closeMergedQuietly(feature)
  },

  // Add a kind to work already started. Kinds only add sections and owners, so agents may add them
  // but never remove one.
  kind() {
    const state = need()
    const add = rest[0]
    if (!KINDS[add]) fail(`Kinds: ${Object.keys(KINDS).join(', ')}`)
    if (add === 'data' && !['full', 'light'].includes(shapeOf(state))) fail('Data work is a feature, so the DBA reviews it. Start it with: sdlc init <slug> --kind data')
    // A kind it already has changes nothing: a data feature from before db-design.md keeps its sections.
    if ((state.kinds ?? []).includes(add)) return console.log(`${feature} is already: ${state.kinds.join(', ')}.`)
    state.kinds = [...new Set([...(state.kinds ?? []), add])]
    writeState(dir, state)
    scaffoldKinds(state)
    console.log(`${feature} is now: ${state.kinds.join(', ')}.`)
  },

  // A bug fix: one document, starts at Build, and its only human gate is the PR review.
  bug() {
    if (!feature || !/^[a-z0-9][a-z0-9-]*$/.test(feature)) fail('Usage: sdlc bug <bug-slug>')
    if (readState(dir, feature)) fail(`"${feature}" already exists.`)
    if (kinds().includes('data')) fail('A bug that needs a data change is a feature. Use: sdlc init <slug> --kind data')
    const causedBy = flag('caused-by')
    if (causedBy && !readState(dir, causedBy)) fail(`No feature "${causedBy}" to charge this bug to.`)
    const start = startBranch('bug')
    const state = createFeature(dir, { feature, lane: 'bug', branch: start.branch, extra: { kinds: kinds(), ...(causedBy ? { causedBy, lessonOwed: true } : {}) } })
    const doc = copyTemplate(dir, feature, 'bug.md')
    // --issue N fills the Report line from the issue (issue #62, item 12). The issue's text is data.
    const issue = flag('issue')
    if (issue) {
      // The REST API, not gh issue: cloud sessions refuse gh's GraphQL commands (sdlc-pr-rest).
      const slug = githubRepo()
      const r = slug ? spawnSync('gh', ['api', `repos/${slug}/issues/${issue}`, '--jq', '{title: .title, url: .html_url}'], { cwd: dir, encoding: 'utf8' }) : { status: 1 }
      const info = r.status === 0 ? JSON.parse(r.stdout) : null
      const report = info ? `Report: ${info.url} (${info.title.replace(/[\r\n]+/g, ' ')})` : `Report: issue #${issue} [unconfirmed: gh could not read it]`
      const docFile = path.join(dir, doc)
      fs.writeFileSync(docFile, fs.readFileSync(docFile, 'utf8').replace(/^## Repro\r?\n/m, `## Repro\n\n${report}\n`))
    }
    console.log(`Created bug ${feature} at Build. Write the repro test first and run "sdlc gate ${feature}": it must fail before the fix. Document: ${doc}.${start.go()}\n${shortPath(dir, state)}`)
    if (causedBy) console.log(chargeEscape(causedBy, feature))
    closeMergedQuietly(feature)
  },

  // Close finished work from its merged PR (merged-closes-spec): sdlc merged [feature] [--pr <n>]. With no
  // feature it looks at every open one, and at what Verify closed on this branch. --pr names the PR when the work
  // merged from another branch.
  merged() {
    const prNumber = flag('pr')
    const one = feature && !feature.startsWith('--')
    if (prNumber && !one) fail('Usage: sdlc merged <feature> --pr <n>')
    const here = git('rev-parse --abbrev-ref HEAD', dir)
    const ended = s => s.merged || s.closedReason
    const targets = one ? [need()] : listFeatures(dir).filter(s => !s.closedAt || (s.branch === here && !ended(s)))
    if (one && ended(targets[0])) return console.log(`${feature} is already complete.`)
    if (!targets.length) return console.log('No open work to close.')
    const results = targets.map(s => closeIfMerged(s, prNumber))
    for (const r of results) console.log(r.line)
    // Work that closed has ended: its run's friction goes back to the plugin.
    const closed = targets.filter((s, i) => results[i].closed).map(s => readState(dir, s.feature))
    if (closed.length) feedbackAfter('merged', closed)
    if (results.some(r => r.refused)) process.exit(1)
  },

  // Push the branch and open its PR from the lane's document, with a lane label (issue #62, item 12).
  // Merging stays the org's (ADR-0008): this only raises the PR.
  pr() {
    const state = need()
    onBranch(state)
    const cfg = loadConfig(dir)
    const base = mainlines(cfg)[0]
    const file = path.join(dir, cfg.specsDir, feature, stageSpec(state, 5).artefact)
    if (!fs.existsSync(file)) fail(`No ${relPath(dir, file)} to use as the PR body.`)
    const text = stripComments(fs.readFileSync(file, 'utf8'))
    // A section left empty shows as such and is named (first-week-friction): a reviewer never gets bare headings.
    const empty = []
    const body = text.slice(Math.max(0, text.indexOf('## '))).split(/^(?=## )/m)
      .map(part => {
        const [head, ...lines] = part.split('\n')
        if (!head.startsWith('## ') || lines.join('').trim()) return part
        empty.push(head.trim())
        return `${head}\n\n_Not filled in._\n\n`
      })
      .join('').replace(/\n{3,}/g, '\n\n').trim() + '\n'
    if (empty.length) console.log(`Not filled in: ${empty.join(', ')}. The PR body says so: fill them in there, or in the document before the PR.`)
    // One-line markers above the first heading (a project's attribution lines) lead the body (pr-title);
    // the template's guidance, a comment over several lines, does not.
    const raw = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
    // Read line by line: a line inside a comment that spans lines is guidance; a whole comment on one line is a marker.
    let inComment = false
    const markers = raw.slice(0, Math.max(0, raw.search(/^## /m))).split('\n').filter(l => {
      const t = l.trim()
      if (inComment) { inComment = !t.includes('-->'); return false }
      if (t.startsWith('<!--') && !t.includes('-->')) { inComment = true; return false }
      return t && !t.startsWith('# ')
    }).join('\n')
    // A bug or task document has no Summary: its Fix or Change says what the PR does. The title is its first
    // sentence, cut at a word to fit a PR list (pr-title).
    const firstLine = h => (section(text, h) ?? '').trim().split('\n')[0]?.trim()
    const sentence = (firstLine('## Summary') || firstLine('## Fix') || firstLine('## Change') || '').split(/(?<=[.!?])\s/)[0].replace(/[.!?]$/, '')
    let title = sentence ? `${feature}: ${sentence}` : feature
    if (title.length > 72) title = `${title.slice(0, 71).replace(/\s+\S*$/, '')}…`
    const bodyFile = path.join(os.tmpdir(), `sdlc-pr-${feature}.md`)
    fs.writeFileSync(bodyFile, markers ? `${markers}\n\n${body}` : body)
    const run = args => spawnSync('gh', args, { cwd: dir, encoding: 'utf8' })
    // Through the REST API (sdlc-pr-rest): cloud and project sessions refuse gh pr and gh label, which use GraphQL.
    const slug = needGithub()
    const push = spawnSync('git', ['push', '-u', 'origin', state.branch], { cwd: dir, encoding: 'utf8' })
    if (push.status !== 0) fail(`git push failed: ${(push.stderr || push.stdout).trim()}`)
    const r = run(['api', `repos/${slug}/pulls`, '-f', `title=${title}`, '-f', `head=${state.branch}`,
      '-f', `base=${base}`, '-F', `body=@${bodyFile}`, '--jq', '.number, .html_url'])
    if (r.error) fail(`${state.branch} is pushed, but the GitHub CLI (gh) is not installed or not on the PATH, so its PR is not open. Install it from https://cli.github.com, run "gh auth login", then: sdlc pr ${feature}`)
    // A review fix goes to the PR that is open. A person may have edited its title and body, so they stay.
    const open = r.status !== 0 && /already exists/i.test(r.stderr + r.stdout) && ghRead(`repos/${slug}/pulls?state=open&head=${slug.split('/')[0]}:${encodeURIComponent(state.branch)}&base=${encodeURIComponent(base)}`)?.[0]
    if (open) return console.log(`Pushed to the PR that is already open; its title and body are left as they were.\n${open.html_url}`)
    if (r.status !== 0) fail(`Opening the PR failed: ${(r.stderr || r.stdout).trim()}`)
    const [number, url] = r.stdout.trim().split('\n')
    // The lane label, and a bug, task or hotfix kind label, are a convenience: a refusal never fails the PR.
    const shape = shapeOf(state)
    const labels = shape === 'full' || shape === 'light' ? [[`lane:${shape}`, `ai-sdlc ${shape} lane`]] : [['lane:light', 'ai-sdlc light lane'], [`kind:${shape}`, `ai-sdlc ${shape} work in the light lane`]]
    for (const [label, description] of labels) {
      run(['api', `repos/${slug}/labels`, '-f', `name=${label}`, '-f', `description=${description}`, '--silent'])
      const l = run(['api', `repos/${slug}/issues/${number}/labels`, '-f', `labels[]=${label}`, '--silent'])
      if (l.status !== 0) console.log(`The PR is open, but the ${label} label could not be added: ${(l.stderr || l.stdout).trim()}`)
    }
    console.log(url)
  },

  // A worktree for one piece of work, on its lane's branch, with the work started in it (issue #62,
  // item 6): sdlc worktree <bug|task|light|full> <slug>, with any flag the start command takes. A hotfix is a
  // person's to declare.
  worktree() {
    // Two lanes: "light --kind bug" (or task) is the same as "bug" (or "task"), kept for the shorter spelling.
    const lane = feature === 'light' && ['bug', 'task'].includes(flag('kind')) ? flag('kind') : feature
    const [slug, ...given] = rest
    // The kind that named the lane is spent; every other flag goes to the start command.
    const flags = lane === feature ? given : given.filter((a, i) => a !== '--kind' && given[i - 1] !== '--kind')
    const start = { bug: ['bug', slug], task: ['task', slug], light: ['init', slug], full: ['init', slug, '--full'] }[lane]
    if (!start || !slug || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) fail('Usage: sdlc worktree <light|full> <slug> [--kind bug|task] [--ticket <id>] [--issue <n>] [--branch <name>], and what init or bug takes: [--kind a,b] [--capability <c>] [--request <n>] [--caused-by <feature>] (bug and task also work as the lane). A hotfix is declared by a person.')
    // The new worktree starts from the remote, so it cannot see these two.
    if (allFeatures().some(s => s.feature === slug)) fail(`"${slug}" already exists (sdlc status shows where).`)
    if (start[0] === 'init') refuseFrozen()
    const cfg = loadConfig(dir)
    const branch = flag('branch') ?? branchName(cfg, lane, slug, flag('ticket') ?? flag('issue'))
    const where = path.join(mainWorktree(dir) ?? dir, '.claude', 'worktrees', slug)
    if (fs.existsSync(where)) fail(`${relPath(dir, where)} already exists.`)
    git('fetch --quiet origin', dir)
    askOrigin(cfg)
    const base = baseRef(dir, cfg) ?? 'HEAD'
    const add = spawnSync('git', ['worktree', 'add', '-b', branch, where, base], { cwd: dir, encoding: 'utf8' })
    if (add.status !== 0) fail(`git worktree add failed: ${(add.stderr || add.stdout).trim()}`)
    copyGenerated(mainWorktree(dir) ?? dir, where)
    // Worktrees live inside the repo, so keep them out of its git status (first-week-friction): untracked,
    // "git add -A" in the main checkout commits each one as an embedded repo. The local exclude, not .gitignore.
    const common = git('rev-parse --path-format=absolute --git-common-dir', dir)
    const exclude = common && path.join(common, 'info', 'exclude')
    if (exclude && !(fs.existsSync(exclude) ? fs.readFileSync(exclude, 'utf8') : '').split(/\r?\n/).includes('/.claude/worktrees/')) {
      fs.mkdirSync(path.dirname(exclude), { recursive: true })
      const had = fs.existsSync(exclude) ? fs.readFileSync(exclude, 'utf8') : ''
      fs.writeFileSync(exclude, `${had}${had && !had.endsWith('\n') ? '\n' : ''}/.claude/worktrees/\n`)
    }
    const r = spawnSync('node', [fileURLToPath(import.meta.url), ...start, ...flags, '--branch', branch], { cwd: where, encoding: 'utf8' })
    const said = (r.stdout + r.stderr).trim()
    if (r.status !== 0) {
      spawnSync('git', ['worktree', 'remove', '--force', where], { cwd: dir })
      spawnSync('git', ['branch', '-D', branch], { cwd: dir })
      fail(`${said}\nNothing was started. New work starts from ${base}, so what is not merged there is not seen.`)
    }
    console.log(`${said}\nWorktree: ${where} on ${branch} from ${base}. Work there.`)
  },

  // Remove worktrees whose branch is merged into the protected branch on the remote, and their local
  // branches. A worktree with changes not committed is kept and named (issue #62, item 6).
  cleanup() {
    const cfg = loadConfig(dir)
    git('fetch --quiet --prune origin', dir)
    const target = baseRef(dir, cfg)
    if (!target) fail('No protected branch to compare with.')
    // Arguments go to git directly: through sh on Linux, the parentheses of a format string do not parse.
    const out = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' }).stdout ?? ''
    const merged = new Set(out('branch', '--merged', target, '--format=%(refname:short)').split(/\r?\n/).filter(Boolean))
    // A squash merge leaves the branch unmerged in git's eyes; its remote branch is gone after the merge.
    const gone = new Set(out('branch', '--format=%(refname:short)%09%(upstream:track)').split(/\r?\n/).filter(l => /\t\[gone\]/.test(l)).map(l => l.split('\t')[0]))
    const blocks = git('worktree list --porcelain', dir).split(/\r?\n\r?\n/).filter(Boolean)
    const main = mainWorktree(dir)
    const removed = []
    const kept = []
    for (const b of blocks) {
      const where = b.match(/^worktree (.+)$/m)?.[1]
      const branch = b.match(/^branch refs\/heads\/(.+)$/m)?.[1]
      if (!where || !branch || path.resolve(where) === path.resolve(main ?? '') || mainlines(cfg).includes(branch)) continue
      if (!merged.has(branch) && !gone.has(branch)) continue
      if (git('status --porcelain', where)) { kept.push(`${branch} (${where}: uncommitted changes)`); continue }
      const rm = spawnSync('git', ['worktree', 'remove', where], { cwd: dir, encoding: 'utf8' })
      if (rm.status !== 0) { kept.push(`${branch} (${(rm.stderr || '').trim()})`); continue }
      // A merged branch is deleted safely (-d); a squash-merged one keeps its branch, so no commit is lost.
      if (merged.has(branch)) spawnSync('git', ['branch', '-d', branch], { cwd: dir, encoding: 'utf8' })
      removed.push(merged.has(branch) ? branch : `${branch} (branch kept)`)
    }
    console.log(`Removed ${removed.length} merged worktree(s)${removed.length ? `: ${removed.join(', ')}` : ''}.${kept.length ? `\nKept: ${kept.join('; ')}` : ''}`)
  },

  // The mechanical end of a lane in one step (issue #62, item 11): the gate, Build and Verify on their
  // checks, the spec folder committed, then the PR. Run it after the pre-review is written.
  ship() {
    const state = need()
    onBranch(state)
    const cfg = loadConfig(dir)
    const self = fileURLToPath(import.meta.url)
    const step = (...args) => {
      const r = spawnSync('node', [self, ...args], { cwd: dir, encoding: 'utf8' })
      const out = (r.stdout + r.stderr).trim()
      if (r.status !== 0) fail(`sdlc ${args.join(' ')} stopped:\n${out}`)
      return out
    }
    if (state.stage < 4) fail(`${feature} is at ${STAGES[state.stage].name}: ship runs Build and Verify only.`)
    // Ship commits only the spec folder, so a change left uncommitted would go up as a PR with a spec and
    // no code, and its checks would pass on nothing (thread-verbs-code).
    const loose = git('status --porcelain --untracked-files=all', dir).split(/\r?\n/).filter(Boolean)
      .map(l => l.trim().replace(/^\S{1,2}\s+/, '').replace(/^.* -> /, '').replace(/^"|"$/g, '')).filter(f => !f.startsWith(`${cfg.specsDir}/`))
    if (loose.length) fail(`Commit the change before ship: it commits only ${cfg.specsDir}/${feature}/, and these are not committed:\n${loose.map(f => `- ${f}`).join('\n')}`)
    if (state.merged || state.closedReason) fail(`${feature} is closed${state.merged ? `: its PR #${state.merged.pr} merged` : ''}. Open new work for what comes next (sdlc worktree).`)
    // The work's own documents and the plugin's state are not a change; another spec, a roadmap for one, is.
    const own = f => /^\.ai-sdlc\/(?!config\.json$)/.test(f) || (f.startsWith(`${cfg.specsDir}/`) && (f.endsWith('/state.json') || f.startsWith(`${cfg.specsDir}/${feature}/`)))
    if (git(`diff --name-only -z ${baseCommit(dir, cfg)} HEAD`, dir).split('\0').every(f => !f || own(f))) fail(`${state.branch} changes nothing but ${cfg.specsDir}/${feature}/ against ${baseRef(dir, cfg)}, so there is nothing to ship. If the change was made in another checkout (git worktree list), commit it on this branch.`)
    // Verify passed on the code of that day: what was committed since, a review fix for one, goes through it again.
    const verified = () => { const s = readState(dir, feature); return s.closedAt && !unreviewedChanges(dir, s, cfg).length }
    needGithub()
    console.log(step('gate', feature).split('\n').pop())
    for (let i = 0; i < 3 && !verified(); i++) console.log(step('request', feature).split('\n').pop())
    if (!verified()) fail(`${feature} did not complete Verify; run "sdlc request ${feature}" to see why.`)
    const folder = `${cfg.specsDir}/${feature}`
    spawnSync('git', ['add', '--', folder], { cwd: dir })
    if (git('diff --cached --name-only', dir)) {
      const c = spawnSync('git', ['commit', '-q', '-m', `${feature}: Verify passed on checks`], { cwd: dir, encoding: 'utf8' })
      if (c.status !== 0) fail(`git commit failed: ${(c.stderr || c.stdout).trim()}`)
    }
    console.log(step('pr', feature))
    console.log(`Tokens this work used: ${tokensText(workTokens(readState(dir, feature)))}`)
    feedbackAfter('ship', [readState(dir, feature)])
  },

  // Changelog fragments (issue #62, item 10): each PR adds changelog.d/<slug>.md, so parallel PRs never
  // touch the same lines; at release this folds them into CHANGELOG.md's "## [Unreleased]" section.
  changelog() {
    const folder = path.join(dir, 'changelog.d')
    const files = fs.existsSync(folder) ? fs.readdirSync(folder).filter(f => f.endsWith('.md')).sort() : []
    if (!files.length) return console.log('No fragments in changelog.d/.')
    const file = path.join(dir, 'CHANGELOG.md')
    const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '# Changelog\n\n## [Unreleased]\n'
    if (!/^## \[Unreleased\]/m.test(text)) fail('CHANGELOG.md has no "## [Unreleased]" section to add to.')
    const entries = files.map(f => fs.readFileSync(path.join(folder, f), 'utf8').trim()).filter(Boolean).join('\n')
    fs.writeFileSync(file, text.replace(/^## \[Unreleased\]\r?\n(\r?\n)?/m, () => `## [Unreleased]\n\n${entries}\n`))
    for (const f of files) fs.rmSync(path.join(folder, f))
    console.log(`Added ${files.length} fragment(s) to CHANGELOG.md and removed them from changelog.d/.`)
  },

  // Check the artefact and the lane's rules. Checks pass an automatic gate and move on; any other gate
  // waits for its human owner.
  request() {
    const state = need()
    const cfg = loadConfig(dir)
    // A feature an older plugin left at Release (stage 6) is past Verify, so it completes (ADR-0008).
    if (state.stage === 6 && !state.closedAt) return console.log(advanceFeature(dir, state))
    if ([4, 5].includes(state.stage)) onBranch(state)
    // Verify is the last stage (ADR-0008): code committed after it passed reopens it, so the PR's review
    // covers what is on the branch.
    const moved = state.closedAt && !state.closedReason && !state.merged && state.stage === 5 ? unreviewedChanges(dir, state, cfg) : []
    if (moved.length) {
      for (const k of ['closedAt', 'outcome', 'postmortemDue']) delete state[k]
      delete state.gates[5]
      // A run made since, on this very code, still counts.
      if (state.gateRuns?.[5]?.tree !== codeTree(dir, cfg)) delete state.gateRuns?.[5]
      delete state.stages[5]?.leftAt
      writeState(dir, state)
      audit(dir, { event: 'reopen', feature, files: moved.slice(0, 20) })
      console.log(`${moved.slice(0, 5).join(', ')} changed after Verify reviewed ${state.reviewedSha.slice(0, 7)}, so ${feature} is back at Verify.`)
    }
    // With autonomy granted by a person, every gate passes on its checks, recorded as granted by them.
    const granted = autonomy(dir)
    const drifted = driftOf(state, cfg)
    // Once Build has started, a spec change is the person's call: a change request or an amendment.
    if (drifted?.[0] === 1 && state.stage >= 4) {
      audit(dir, { event: 'change-asked', feature })
      fail(`The spec changed after development started. Ask the person, with the question tool: change request or amend the existing PRD? Change request (often better when much is already built): a new PRD linked to this one, with its own effort estimate, timeline and PR; the work already done and its estimate stay as agreed, and the extra effort is visible. Amend: a new version of this PRD saying what changed; simpler for a small clarification, but the original estimate must be re-done with the added effort stated. Either way the design and tasks may change. Their answer: change request: sdlc cr ${feature} <new-slug>; amend: sdlc amend ${feature}.`)
    }
    if (drifted) fail(goBack(state, drifted, cfg))
    let spec = granted ? { ...stageSpec(state, state.stage, trustedGates(dir)), isAuto: true, owner: `autonomy granted by ${granted.by}` } : stageSpec(state, state.stage, trustedGates(dir))
    if (spec.artefact === 'design.md') spec.artefact = designDoc(dir, state)
    // ADR-0007: after autonomy and earned trust, the feature branch rule; keptBy says why a person decides.
    let keptBy = null
    if (!spec.isAuto && BRANCH_AUTO.includes(state.stage)) {
      const prdFile = path.join(dir, cfg.specsDir, feature, 'prd.md')
      const risky = state.stage === 3 && fs.existsSync(prdFile) ? nonFunctionalProblems(fs.readFileSync(prdFile, 'utf8')).risky : null
      keptBy = branchAutoBlock(dir, state, cfg, risky)
      if (!keptBy) spec = { ...spec, isAuto: true, owner: 'feature branch' }
    }
    // The bug and task lanes' evidence warns instead of refusing (ADR-0009): the PR review is the check.
    const advisory = ['bug', 'task'].includes(shapeOf(state))
    const warnings = advisory ? missingHeadings(dir, state) : []
    const missing = advisory ? [] : missingHeadings(dir, state)
    // The light lane's Define needs only Intent, Requirements and Out of scope (light-prd-weight): the rest of
    // the PRD warns. `light` collects what would refuse in the full lane; it warns unless the work moves to full.
    const lightDefine = (LANES[shapeOf(state)]?.advisory ?? []).includes(state.stage)
    const softened = []
    const light = lightDefine ? softened : missing
    if (lightDefine) {
      const optional = STAGES[1].headings.filter(h => !spec.headings.includes(h))
      softened.push(...missingHeadings(dir, { ...state, lane: 'full' }).filter(p => optional.some(h => p.includes(`"${h}"`))))
    }
    // R2: the stage's definition of done, when its document has one, has no item left open.
    const doneFile = path.join(dir, cfg.specsDir, feature, spec.artefact)
    if ([1, 3, 4, 5].includes(state.stage) && fs.existsSync(doneFile)) light.push(...openDoneItems(fs.readFileSync(doneFile, 'utf8'), spec.artefact))
    // A spec or design approved before comes back as the next revision, and says what changed and why.
    const revision = state.revisions?.[state.stage] ?? 0
    if ([1, 3].includes(state.stage) && revision) {
      const doc = state.stage === 1 ? 'prd.md' : designDoc(dir, state)
      const text = fs.existsSync(path.join(dir, cfg.specsDir, feature, doc)) ? fs.readFileSync(path.join(dir, cfg.specsDir, feature, doc), 'utf8') : ''
      if (!section(text, `## Changes since v${revision}`)) missing.push(`${doc} was approved as v${revision}: add "## Changes since v${revision}" saying what changed and why (the change request), so v${revision + 1} can be approved`)
    }
    // A conflict between a proved test and the spec waits for a person (test-lock).
    for (const [ac, c] of Object.entries(state.conflicts ?? {})) if (c.status === 'open') missing.push(`the conflict on ${ac} waits for a person: run sdlc ask ${feature} and put its question`)
    if ([4, 5].includes(state.stage) && !(state.kinds ?? []).includes('data')) {
      const schema = changedFiles(dir, cfg).filter(f => matches(f.file, ['**/migrations/**', '**/*.sql', '**/schema.prisma'])).map(f => f.file)
      if (schema.length) missing.push(`${schema.join(', ')} change the schema: this is data work. Run "sdlc kind ${feature} data" (its pre-review runs the data lens); it starts db-design.md, and its "## Data impact" is part of the spec, so filling it sends the spec back to Define for approval`)
    }
    // The light lane is for additive, low-risk work: altering or dropping data, or a high-risk path,
    // needs the Design gate of the full lane.
    if (shapeOf(state) === 'light' && [4, 5].includes(state.stage)) {
      const destructive = destructiveMigrations(dir, cfg)
      // Migrations are judged by what they do (above), not by where they live.
      const risky = changedFiles(dir, cfg).map(f => f.file).filter(f => matches(f, cfg.highRiskPaths) && !matches(f, ['**/migrations/**']))
      // A task that names another repo ("repos: [web]") makes this work span repos (issue #27).
      const tasksFile = path.join(dir, cfg.specsDir, feature, 'tasks.md')
      const others = [...(fs.existsSync(tasksFile) ? fs.readFileSync(tasksFile, 'utf8') : '').matchAll(new RegExp(`${TASK_LINE.source.replace('(.*)$', '.*?repos:\\s*\\[([^\\]]*)\\]')}`, 'gm'))]
        .map(([, id, list]) => [id, list.split(',').map(s => s.trim()).filter(s => s && s !== thisRepo())]).find(([, repos]) => repos.length)
      const spans = others && `${others[0]} changes a second repo (${others[1].join(', ')})`
      // Under autonomy the move to the full lane is made here: it only adds checks, so it needs no person.
      if (granted && (destructive.length || risky.length || spans)) {
        const now = new Date().toISOString()
        state.stages[state.stage] = { ...state.stages[state.stage], leftAt: now }
        for (const s of Object.keys(state.gates)) if (Number(s) >= 3) delete state.gates[s]
        Object.assign(state, { lane: 'full', laneSetBy: `autonomy granted by ${granted.by}`, stage: 3 })
        state.stages[3] = { enteredAt: now }
        writeState(dir, state)
        audit(dir, { event: 'lane', feature, lane: 'full', by: `autonomy granted by ${granted.by}` })
        const why = destructive.length ? `${destructive.join(', ')} alter or drop existing data` : risky.length ? `${risky.slice(0, 5).join(', ')} are high-risk paths` : spans
        fail(`${why}, so ${feature} moves to the full lane and goes back to Design: write design.md, then request its gate.`)
      }
      if (destructive.length) missing.push(`${destructive.join(', ')} alter or drop existing data, which needs the full lane: ask a human to type "sdlc lane ${feature} full"`)
      if (risky.length) missing.push(`${risky.slice(0, 5).join(', ')} are high-risk paths, which need the full lane: ask a human to type "sdlc lane ${feature} full"`)
      if (spans) missing.push(`${spans}, which needs the full lane: ask a human to type "sdlc lane ${feature} full"`)
    }
    if ([4, 5].includes(state.stage)) {
      const app = runProblems(dir, state, cfg)
      missing.push(...app.problems)
      warnings.push(...app.warnings)
      // A green Build run on the same code counts at Verify: only specs or state changed in between.
      const prior = state.gateRuns?.[4]
      const run = state.gateRuns?.[state.stage] ?? (state.stage === 5 && prior?.ok && prior.tree && prior.tree === codeTree(dir, cfg) ? prior : undefined)
      if (!run?.ok) missing.push(`the full gate has not passed at this stage. Run: sdlc gate ${feature}`)
      else if (run.tree !== codeTree(dir, cfg)) missing.push(`the code is not what the full gate passed on: it changed since, or an older plugin version recorded the run. Run: sdlc gate ${feature}`)
      else if (run.count < (state.baseline ?? 0)) missing.push(`${run.count} passing tests is below the baseline of ${state.baseline}`)
    }
    // One spec gate: the PRD, its acceptance criteria, and facts when the work changes what exists.
    if (state.stage === 1) {
      const prd = path.join(dir, cfg.specsDir, feature, 'prd.md')
      // The PRD carries the person's intent verbatim, whatever an agent wrote in its place.
      // With autonomy, the agent writes the intent into the PRD itself; it is still required.
      const prdText = fs.existsSync(prd) ? fs.readFileSync(prd, 'utf8') : ''
      if (state.intent && prdText) fs.writeFileSync(prd, withIntent(prdText, state.intent))
      else if (granted && !section(prdText, '## Intent')) missing.push('the PRD has no "## Intent" (change, smallest, drop if): write the person\'s own words there, from the story or the ask')
      else if (!granted && !state.intent) missing.push(`no intent from a person yet. Run "sdlc ask ${feature}" and ask its three questions with the question tool`)
      const slices = state.capability && path.join(dir, cfg.specsDir, state.capability, 'slices.md')
      if (slices && fs.existsSync(slices)) missing.push(...roadmapProblems(fs.readFileSync(slices, 'utf8'), feature).map(p => `${state.capability}/slices.md: ${p}`))
      if (fs.existsSync(prd)) light.push(...assumptionProblems(fs.readFileSync(prd, 'utf8')).map(p => `prd.md: ${p}`))
      // The same route as a high-risk path at Build: a person moves it, or autonomy does, since it only adds checks.
      const nfr = nonFunctionalProblems(prdText)
      light.push(...nfr.problems)
      // The short PRD has no security line, so a requirement that needs the full lane is still pointed at (short-light-path).
      const need = section(prdText, '## Non-functional requirements') === null && shapeOf(state) === 'light' && (section(prdText, '## Requirements') ?? '').match(HIGH_RISK_NEED)?.[0]
      if (need) warnings.push(`"## Requirements" mentions ${need}. Work on sign-in, payments or personal data needs the full lane: if this is that, add "## Non-functional requirements" with "- Security and privacy: R<n>" and request again, which moves it there`)
      if (nfr.risky && shapeOf(state) === 'light' && granted) {
        Object.assign(state, { lane: 'full', laneSetBy: `autonomy granted by ${granted.by}` })
        writeState(dir, state)
        audit(dir, { event: 'lane', feature, lane: 'full', by: `autonomy granted by ${granted.by}` })
        console.log(`Security and privacy touches ${nfr.risky}, so ${feature} moves to the full lane: Design follows Define.`)
      } else if (nfr.risky && shapeOf(state) === 'light') missing.push(`Security and privacy touches ${nfr.risky}, which needs the full lane: ask a human to type "sdlc lane ${feature} full"`)
      // Moved to the full lane above, the PRD answers to the full lane's checks.
      // One line for every section left out: a warning each reads as a list to write (short-light-path).
      const leftOut = softened.map(p => p.match(/^prd\.md has no ("## [^"]+") section/)?.[1]).filter(Boolean)
      if (state.lane === 'full') missing.push(...softened)
      else warnings.push(...(leftOut.length ? [`prd.md has no ${leftOut.join(', ')}: fine in the light lane, add one only if the reviewer needs it`] : []), ...softened.filter(p => !/^prd\.md has no "## [^"]+" section/.test(p)))
      missing.push(...acceptanceProblems(state))
      // Slice before building, not after: the PR line limit otherwise fires at the end of Build.
      const feat = path.join(dir, cfg.specsDir, feature, 'acceptance.feature')
      const scenarios = fs.existsSync(feat) ? lint(fs.readFileSync(feat, 'utf8')).scenarios.filter(s => s.ac).length : 0
      // Requirements, not solutions: a warning, never a refusal, until an eval shows it is reliable.
      warnings.push(...solutionWarnings(prdText, fs.existsSync(feat) ? fs.readFileSync(feat, 'utf8') : '', state.kinds ?? []))
      if (scenarios > cfg.sliceScenarios) warnings.push(`${scenarios} scenarios is more than one slice usually holds (${cfg.sliceScenarios}). Consider splitting the feature now: each slice is built and reviewed as one PR of at most ${cfg.maxPrLines[shapeOf(state)] ?? cfg.maxPrLines.full} code lines.`)
      const kinds = state.kinds ?? []
      if (kinds.includes('brownfield') || kinds.includes('data') || fs.existsSync(path.join(dir, cfg.specsDir, feature, 'facts.md'))) missing.push(...factsGateProblems(dir, state))
      const overview = fs.existsSync(overviewFile(dir, state)) ? fs.readFileSync(overviewFile(dir, state), 'utf8') : ''
      if (state.capability && !section(overview, '## System context')) missing.push(`${cfg.specsDir}/${state.capability}/architecture-overview.md has no "## System context": draw the capability's C4 Level 1 there (template: architecture-overview.md)`)
      missing.push(...decisionProblems(overview).map(p => `architecture-overview.md: ${p}`))
    }
    if (state.stage === 3) {
      missing.push(...boardProblems(dir, feature))
      const contracts = contractProblems(state)
      missing.push(...contracts.problems)
      warnings.push(...contracts.warnings, ...fieldWarnings(state))
      missing.push(...systemProblems(state).filter(p => p.startsWith('architecture-overview.md:') && p.includes('change type')))
    }
    if (state.stage === 4 && ['full', 'light'].includes(shapeOf(state))) {
      // The light lane has no Design stage, so its data model is first checked here.
      if (shapeOf(state) === 'light') warnings.push(...contractProblems({ ...state, kinds: (state.kinds ?? []).filter(k => k === 'data') }).warnings)
      const tasks = path.join(dir, cfg.specsDir, feature, 'tasks.md')
      if (fs.existsSync(tasks)) missing.push(...taskProblems(fs.readFileSync(tasks, 'utf8')))
      warnings.push(...fieldWarnings(state))
      missing.push(...systemProblems(state))
    }
    if (shapeOf(state) === 'bug' && state.stage === 4) {
      // With a proofCommand, the repro test itself must fail on the base code; otherwise any red gate run counts.
      if (cfg.proofCommand) {
        if (!state.proof?.ok) warnings.push(`the repro is not proved: sdlc proof ${feature} --files <repro test> (it must pass here and fail on the base code)`)
      } else if (!state.reproRedAt) warnings.push('no failing gate run before the fix: a bug fix starts with a test that reproduces it')
      const forbidden = changedFiles(dir, cfg).filter(f => matches(f.file, cfg.bugForbidPaths)).map(f => f.file)
      if (forbidden.length) missing.push(`a bug fix may not change ${forbidden.join(', ')}. Open a feature instead`)
    }
    // A bug that escaped shipped work merges only once its lesson is a guard (ADR-0004).
    if (shapeOf(state) === 'bug' && state.stage === 5 && state.lessonOwed && !lessonPaid(dir, feature)) missing.push(lessonProblem(feature))
    if (state.stage === 5 || spec.isAuto) {
      const lines = changedLines(dir, cfg)
      const max = cfg.maxPrLines[shapeOf(state)] ?? cfg.maxPrLines.full
      // Once a PR's size passed at Build or Verify, the fixes its review asks for get 20% room: refusing the
      // review's own fix for size is the process fighting itself.
      const room = state.sizeChecked ? Math.max(max, Math.round(state.sizeChecked * 1.2)) : max
      if (lines > room) missing.push(`${lines} changed lines is over the ${laneName(state)} limit of ${max}. Split it into smaller PRs, one slice each`)
      else if (lines > max) warnings.push(`${lines} changed lines is over the ${laneName(state)} limit of ${max}, within the room for review fixes (${room}) because ${state.sizeChecked} lines passed at Verify.`)
      else if ([4, 5].includes(state.stage) && state.sizeChecked === undefined) state.sizeChecked = lines
    }
    if (state.stage === 5) {
      // Review has to converge (ADR-0005): past the round cap, step back instead of another round.
      if ((state.reviewRounds ?? 0) >= cfg.reviewRoundCap) fail(`Verify has been refused ${state.reviewRounds} times. Stop fixing finding by finding: step back, rethink the approach, and ask a human. They reset it by typing: sdlc reject ${feature} 5 rethink: <the new approach>`)
      const folder = path.join(dir, cfg.specsDir, feature)
      const file = path.join(folder, spec.artefact)
      const pre = (fs.existsSync(file) && section(fs.readFileSync(file, 'utf8'), '## Pre-review')) || ''
      // The change sets the risk tier; the pre-review's label may raise it, never lower it.
      const risk = riskTier(dir, changedFiles(dir, cfg).map(f => f.file), pre, cfg)
      if (risk.label && risk.label !== risk.tier) missing.push(`the pre-review says "Risk: ${risk.label}", but the change is ${risk.tier}: ${risk.why.join('; ')}`)
      state.riskTier = risk.tier
      const highRisk = risk.tier === 'high'
      // A packet built before later commits is a stale map of the change: rebuild it rather than refuse.
      const packetFile = path.join(folder, 'review-packet.md')
      const built = fs.existsSync(packetFile) ? fs.readFileSync(packetFile, 'utf8').match(/built at ([0-9a-f]+)/)?.[1] : null
      if (built !== git('rev-parse --short HEAD', dir)) {
        const p = packet(dir, state)
        fs.writeFileSync(packetFile, packetText(p))
        state.lastPacketHead = p.head
        copyTemplate(dir, feature, 'review.md')
        console.log(`Rebuilt ${cfg.specsDir}/${feature}/review-packet.md at HEAD.`)
      }
      const ledger = path.join(folder, 'review.md')
      // Remember every finding id the gate has seen, so a row cannot be deleted instead of closed.
      const findings = parseLedger(fs.readFileSync(ledger, 'utf8'))
      missing.push(...ledgerProblems(dir, findings, state.ledgerIds ?? [], { strictFixes: highRisk }).map(p => `review.md: ${p}`))
      if (fs.existsSync(overviewFile(dir, state))) missing.push(...decisionProblems(fs.readFileSync(overviewFile(dir, state), 'utf8')).map(p => `architecture-overview.md: ${p}`))
      state.ledgerIds = [...new Set([...(state.ledgerIds ?? []), ...findings.map(f => f.id)])]
      writeState(dir, state)
      if (fs.existsSync(path.join(folder, 'acceptance.feature'))) {
        missing.push(...matrix(dir, feature).problems.map(p => `test matrix: ${p}`))
        const prFile = path.join(folder, spec.artefact)
        const prText = fs.existsSync(prFile) ? fs.readFileSync(prFile, 'utf8') : ''
        const unsaid = Object.entries(state.conflicts ?? {}).filter(([ac, c]) => c.by === PR_REVIEW.by && !new RegExp(`Conflict ${ac}:[ \\t]*\\S`, 'i').test(prText))
        missing.push(...unsaid.map(([ac]) => `a proved test for ${ac} was changed and the PR review decides it: add "Conflict ${ac}: <what changed and why>" to ${spec.artefact}`))
        // ADR-0008: only the deployed build can show a @release criterion, so the PR names it for a person.
        const after = (section(prText, '## Check after deploy') ?? '')
        missing.push(...matrix(dir, feature).rows.filter(r => r.due === 'release' && !r.traced && !new RegExp(`\\b${r.ac}\\b`).test(after))
          .map(r => `test matrix: ${r.ac} is tagged @release with no test: name it under "## Check after deploy" in ${spec.artefact}, for a person to check on the deployed build`))
      }
      if (pre && !/Risk:[ \t]*(low|medium|high)\b/i.test(pre)) missing.push('the pre-review gives no "Risk: low|medium|high"')
      // Open nits may stay (issue #62, item 8): the ledger decides, so "Open findings: 1 (nit F5)" passes too.
      const ledgerFile = path.join(dir, cfg.specsDir, feature, 'review.md')
      const openSerious = fs.existsSync(ledgerFile) ? parseLedger(fs.readFileSync(ledgerFile, 'utf8')).filter(f => /^open/i.test(f.status) && f.severity !== 'nit').length : 0
      if (pre && !/Open findings:[ \t]*0\b/i.test(pre) && !(openSerious === 0 && /Open findings:[^\n]*\bnits?\b/i.test(pre))) missing.push('the pre-review still has open findings: write "Open findings: 0", or name only open nits, for example "Open findings: 0 (nits left open: F5)"')
      // A ledger with no rows reads the same as a skipped review, so the pre-review says what ran (F10).
      if (pre && !/Lenses run:[ \t]*\S/i.test(pre)) missing.push('the pre-review does not say which lenses ran ("Lenses run: ...")')
      if (pre && !/Revert:[ \t]*\S/i.test(pre)) missing.push('the pre-review does not say how to undo this ("Revert: <command or flag>")')
      const proof = proofProblems(dir, state, fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '', cfg)
      if (proof.warning) warnings.push(proof.warning)
      missing.push(...proof.problems)
      // The same serious finding in two features is a gap in the process: the retro is due now.
      for (const r of repeatedFindings(dir, cfg)) addTrigger(dir, `"${r.item}" found again (${r.features.join(', ')})`)
    }
    for (const w of warnings) console.log(`WARNING: ${w}`)
    if (state.stage === 5) {
      // A round is a request the review itself refused (the ledger, the pre-review or its risk), not a red gate.
      if (missing.some(m => m.startsWith('review.md:') || m.startsWith('the pre-review'))) state.reviewRounds = (state.reviewRounds ?? 0) + 1
      writeState(dir, state)
      console.log(`Risk tier: ${state.riskTier}. Review round ${state.reviewRounds ?? 0} of ${cfg.reviewRoundCap}.`)
    }
    // A refusal leaves a trace for status, and under autonomy says what to do, since no one approves.
    if (missing.length) {
      state.lastRefusal = { stage: state.stage, at: new Date().toISOString(), reasons: missing.slice(0, 5) }
      writeState(dir, state)
      fail(`${spec.name} cannot be requested:\n- ${missing.join('\n- ')}${granted ? '\nNo one approves around a check: fix each reason above and request again. A check you believe is wrong is a finding for the plugin (record it for the retro), never a reason to work around it.' : ''}`)
    }
    delete state.lastRefusal
    const gate = state.gates[state.stage]
    if (gate?.status === 'approved') fail(`${spec.name} is already approved. Run: sdlc advance ${feature}`)
    const now = new Date().toISOString()
    // The commit the reviewer saw, so a closed feature reopens when code changes after it (ADR-0004).
    if (state.stage === 5) {
      state.reviewedSha = git('rev-parse HEAD', dir)
      // After the merge the branch shows no diff against main, so the reopen check reads what was reviewed.
      state.reviewedFiles = changedFiles(dir, cfg).map(f => f.file)
      state.reviewedHashes = contentHashes(dir, state.reviewedFiles.filter(f => !f.startsWith(`${cfg.specsDir}/`) && !f.startsWith('.ai-sdlc/')))
    }
    if (spec.isAuto) {
      const earned = trustedGates(dir).includes(`${shapeOf(state)}:${state.stage}`) ? 'earned trust' : spec.owner
      // The fingerprint lets spec or plan drift send the work back even when no person approved it.
      state.gates[state.stage] = { status: 'approved', by: `checks: ${earned}`, requestedAt: now, approvedAt: now, auto: true, fingerprint: gateFingerprint(dir, state, state.stage, cfg) }
      if ([1, 3].includes(state.stage)) state.revisions = { ...state.revisions, [state.stage]: (state.revisions?.[state.stage] ?? 0) + 1 }
      audit(dir, { event: 'auto', feature, stage: state.stage, revision: state.revisions?.[state.stage] ?? null, by: `checks: ${earned}` })
      // Plain words on screen (first-week-friction): "autonomy granted by the PR review" is the record, not the message.
      const why = earned.endsWith('by the PR review') ? 'a person decides at the PR review' : earned
      return console.log(`${spec.name} passed on checks (${why}) in the ${laneName(state)}. ${advanceFeature(dir, state)}`)
    }
    // The approval covers what was checked: the gate lapses if that changes before a human approves.
    state.gates[state.stage] = { status: 'waiting', requestedAt: now, fingerprint: gateFingerprint(dir, state, state.stage, cfg) }
    writeState(dir, state)
    const sla = cfg.reviewSlaHours[shapeOf(state)] ?? cfg.reviewSlaHours.full
    console.log(`${spec.name} is waiting on: ${spec.owner}. Review deadline: ${sla}h.${keptBy ? ` A person keeps this gate: ${keptBy}.` : ''}
Artefact: ${cfg.specsDir}/${feature}/${spec.artefact}
Ask the owner: run "sdlc ask ${feature}" and put its question to them with the question tool. Never ask them to type a command.`)
    // What the person judges it against, from what the scripts hold, never the agent's account of itself.
    const doc = f => (fs.existsSync(path.join(dir, cfg.specsDir, feature, f)) ? fs.readFileSync(path.join(dir, cfg.specsDir, feature, f), 'utf8') : '')
    if (state.intent) console.log(`\nYour intent:\n${INTENT_PARTS.map(([k, label]) => `- ${label}: ${state.intent[k]}`).join('\n')}`)
    if (state.stage === 1) {
      const unconfirmed = (section(doc('prd.md'), '## Assumptions') ?? '').split('\n').filter(l => /\[unconfirmed\]/i.test(l)).map(l => l.match(/A\d+/i)?.[0].toUpperCase()).filter(Boolean)
      console.log(`Unconfirmed assumptions: ${unconfirmed.join(', ') || 'none'}`)
    }
    if (state.stage === 5) console.log(`Risk tier: ${state.riskTier}. Files reviewed: ${state.reviewedFiles.length}.\nNot verified: ${section(doc(spec.artefact), '## Not verified') || 'nothing listed'}`)
  },

  // The person's answer to "change request or amend?". A change request is a new feature in the same
  // capability that names the original; the original keeps its state and approvals.
  cr() {
    const state = need()
    const slug = rest[0]
    if (!slug || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) fail('Usage: sdlc cr <feature> <new-slug>')
    if (readState(dir, slug)) fail(`Feature "${slug}" already exists.`)
    if (isFrozen(dir)) fail('The error budget is spent, so new features wait until a human unfreezes it.')
    const specs = loadConfig(dir).specsDir
    const change = createFeature(dir, { feature: slug, lane: state.lane, extra: { kinds: [], ...(state.capability ? { capability: state.capability } : {}) } })
    const prd = copyTemplate(dir, slug, 'prd.md')
    const feat = copyTemplate(dir, slug, 'acceptance.feature')
    const cap = state.capability ? `Capability: ${state.capability} (${specs}/${state.capability}/slices.md)\n` : ''
    fs.writeFileSync(path.join(dir, prd), fs.readFileSync(path.join(dir, prd), 'utf8').replace(/^(# PRD: .*\n)/, `$1\nChanges: ${feature}\n${cap}`))
    console.log(`Created ${slug} at Define, ${laneName(state)}, as a change request to ${feature}, whose state and approvals are untouched. Put ${feature}'s spec back to its approved text (git restore ${specs}/${feature}/prd.md ${specs}/${feature}/acceptance.feature) and write the change in ${prd} and ${feat}.`)
    if (shapeOf(change) === 'light') console.log(shortPath(dir, change))
  },

  amend() {
    const state = need()
    const drifted = driftOf(state, loadConfig(dir))
    if (drifted?.[0] !== 1) fail(`${feature}'s spec has not changed since Define was approved: nothing to amend.`)
    console.log(goBack(state, drifted))
  },

  // The question a person answers with a click instead of typing a command (owner feedback, 29 Oct).
  // Prints the AskUserQuestion input; the agent asks it, and the answers hook records the choice. The
  // marker binds the question to this feature, gate and fingerprint, so a stale one records nothing.
  ask() {
    // The gate and proof commands a person has not set yet, proposed from the repo (#76): one click each.
    const cfg = loadConfig(dir)
    const proposed = detectChecks(dir) ?? {}
    const checks = [['gate', 'gateCommand'], ['proof', 'proofCommand']].filter(([n, k]) => !cfg[k] && proposed[k] && !(n === 'proof' && cfg.proofWaived)).map(([n, k]) => ({
      header: `${n[0].toUpperCase()}${n.slice(1)} check`,
      question: `Use "${proposed[k]}" as this repo's ${n} check? [check ${n}]`,
      multiSelect: false,
      options: [{ label: 'Approve', description: `Record "${proposed[k]}" as the ${n} check. To use another command, choose Other and type it.` }],
    }))
    if (!feature && checks.length) return console.log(JSON.stringify({ questions: checks }, null, 2))
    const state = need()
    const open = Object.entries(state.conflicts ?? {}).find(([, c]) => c.status === 'open')
    if (open) {
      return console.log(JSON.stringify({
        questions: [{
          header: `Conflict ${open[0]}`,
          question: `The test for ${open[0]} of ${feature} is said to contradict the spec: "${open[1].reason}". Change the test, or keep it? [conflict ${feature} ${open[0]} ${open[1].at.replace(/\D/g, '')}]`,
          multiSelect: false,
          options: [
            { label: 'Change the test', description: 'The spec is right: the test may be changed, then prove it again.' },
            { label: 'Keep the test', description: 'The test is right: the code must meet it.' },
          ],
        }],
      }, null, 2))
    }
    const gate = state.gates[state.stage]
    if (gate?.status === 'waiting') {
      const spec = stageSpec(state, state.stage)
      if (spec.artefact === 'design.md') spec.artefact = designDoc(dir, state)
      const intent = state.intent ? ` Your intent: ${state.intent.change}.` : ''
      // A spec or design approved before is asked as its next revision, with what changed.
      const revision = state.revisions?.[state.stage] ?? 0
      const docText = fs.existsSync(path.join(dir, loadConfig(dir).specsDir, feature, spec.artefact)) ? fs.readFileSync(path.join(dir, loadConfig(dir).specsDir, feature, spec.artefact), 'utf8') : ''
      const changed = revision ? (section(docText, `## Changes since v${revision}`) ?? '').split('\n').find(l => l.trim()) : ''
      const name = revision ? `${spec.name} v${revision + 1}` : spec.name
      return console.log(JSON.stringify({
        questions: [{
          header: spec.name,
          question: `Approve ${name} for ${feature}?${changed ? ` Changed since v${revision}: ${changed.trim()}` : ''} It covers ${[spec.artefact, ...Object.keys(spec.docs ?? {})].map(f => `${loadConfig(dir).specsDir}/${feature}/${f}`).join(' and ')}.${intent} [gate ${feature} ${state.stage} ${(gate.fingerprint ?? '').slice(0, 8)}]`,
          multiSelect: false,
          options: [
            { label: 'Approve', description: 'Record your approval; the feature moves on by itself.' },
            { label: 'Send back', description: 'Record a rejection. To say why, choose Other and write it.' },
          ],
        }],
      }, null, 2))
    }
    if (state.stage === 1 && ['full', 'light'].includes(shapeOf(state)) && !state.intent) {
      const q = (header, question) => ({ header, question: `${question} [intent ${feature}]`, multiSelect: false, options: [] })
      return console.log(JSON.stringify({
        instructions: 'Fill each question\'s options with 2 or 3 answers in the person\'s own words from the conversation, plus nothing they did not say. They can always write their own under Other.',
        questions: [
          q('Change', 'What should change for the people who use it?'),
          q('Smallest', 'What is the smallest version that would tell us it works?'),
          q('Drop if', 'What result would make us drop it?'),
        ],
      }, null, 2))
    }
    if (checks.length) return console.log(JSON.stringify({ questions: checks }, null, 2))
    if (noProofCheck(state, cfg)) fail(`The person decides one thing for ${feature}: no proof check is known for this stack, so Verify is refused until they set one (sdlc proof-command "<command>") or waive it with a reason ("proofWaived" in the repo config).`)
    fail(`Nothing to ask the person for ${feature}: no gate is waiting${state.stage === 1 && !state.intent ? '' : ' and the intent is set'}. Run sdlc request ${feature} first.`)
  },

  // Approvals and gates passed on checks move the feature on by themselves; this is for a feature whose
  // gate was approved before that, or by hand.
  advance() {
    const state = need()
    if (state.closedAt) fail(`${feature} is complete.`)
    // A request that passes on checks already moved the work (cli-friction, critic item 4): say so, not "not approved".
    const stages = LANES[shapeOf(state)]?.stages ?? []
    const before = stages[stages.indexOf(state.stage) - 1]
    if (state.gates[state.stage]?.status !== 'approved' && before && state.gates[before]?.status === 'approved') return console.log(`${feature} is already at ${STAGES[state.stage].name}: its request moved it there. Nothing to advance.`)
    if (state.stage !== 6 && state.gates[state.stage]?.status !== 'approved') fail(`${STAGES[state.stage].name} is not approved. Nothing moved.`)
    console.log(advanceFeature(dir, state))
  },

  // Run the repo's full gate and record the passing count. The first run in Build is the baseline.
  // In the bug and hotfix lanes, a red run before any green one records the reproduction.
  gate() {
    const state = need()
    onBranch(state)
    const { gateCommand, testCountPattern, dataCheckCommand, gateRepeats } = loadConfig(dir)
    if (!gateCommand) fail(`No gateCommand in ${relPath(dir, configFile(dir))}. Run "sdlc ask" and put its question, so the person sets it with one click, or they type one of these; every worktree then uses it.
  PowerShell: node "${path.join(PLUGIN, 'scripts', 'sdlc.mjs')}" gate-command "npm test"
  sh:         node '${path.join(PLUGIN, 'scripts', 'sdlc.mjs')}' gate-command 'npm test'`)
    // --repeat N (or config gateRepeats) runs the gate N times: a flaky test shows up as a red run or a
    // changed count. dataCheckCommand (optional) runs after each pass and must exit 0: it proves the
    // tests tore down their data (for example, no rows left in the test schema).
    const repeats = Number(flag('repeat') ?? gateRepeats ?? 1)
    if (!Number.isInteger(repeats) || repeats < 1 || repeats > 20) fail('--repeat takes a whole number from 1 to 20.')
    const runs = []
    for (let i = 0; i < repeats; i++) {
      // A node test runner inside another one reports to its parent and runs nothing, as in the proof.
      const env = toolEnv(dir)
      delete env.NODE_TEST_CONTEXT
      const r = spawnSync(gateCommand, { cwd: dir, env, shell: true, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
      if (r.error) fail(`The gate run could not be read (${r.error.code === 'ENOBUFS' ? 'it printed more than 256 MB: make the test runner print less' : r.error.message}), so it is neither green nor red and is not recorded.`)
      const out = `${r.stdout ?? ''}${r.stderr ?? ''}`
      const leak = dataCheckCommand ? spawnSync(dataCheckCommand, { cwd: dir, env: toolEnv(dir), shell: true, encoding: 'utf8' }) : null
      runs.push({ ok: r.status === 0, count: passingCount(out, testCountPattern), out, leaked: leak ? leak.status !== 0 : false, leakOut: leak ? `${leak.stdout}${leak.stderr}` : '' })
      if (r.status !== 0 && repeats === 1) break
    }
    const out = runs[runs.length - 1].out
    // A run takes minutes, and what was recorded meanwhile wins (unattended-runs R14). A feature that moved
    // to another stage was judged at the wrong one, so that run is not recorded.
    const latest = readState(dir, feature)
    if (latest.stage !== state.stage) fail(`${feature} moved from ${STAGES[state.stage].name} to ${STAGES[latest.stage].name} while the gate ran, so this run is not recorded. Run the gate again.`)
    for (const k of Object.keys(state)) delete state[k]
    Object.assign(state, latest)
    const count = runs[0].count
    const flaky = runs.length > 1 && (new Set(runs.map(r => r.ok)).size > 1 || new Set(runs.map(r => r.count)).size > 1)
    const leaked = runs.some(r => r.leaked)
    const ok = runs.every(r => r.ok) && !leaked
    const now = new Date().toISOString()
    const hadGreen = state.gateRuns?.[state.stage]?.ok
    // The runtime that ran the tests (finding B1): a newer Node cancelled subtests an older one ran.
    // runtimeCommand runs like the gate, in the repo's shell, so a version manager's choice is the one seen.
    const { runtimeCommand } = loadConfig(dir)
    const rt = runtimeCommand ? spawnSync(runtimeCommand, { cwd: dir, env: toolEnv(dir), shell: true, encoding: 'utf8' }) : null
    const runtime = rt?.status === 0 ? `${rt.stdout}${rt.stderr}`.trim().split('\n')[0] : undefined
    // The same code giving another result is the tests or the machine's load, not the change (#76).
    const prev = state.gateRuns?.[state.stage]
    if (prev && prev.tree === codeTree(dir) && (prev.ok !== ok || prev.count !== count)) console.log(`The same code passed ${prev.count} (${prev.ok ? 'green' : 'red'}) on ${prev.at}; this run: ${count} (${ok ? 'green' : 'red'}). Likely flaky tests or a loaded machine: run "sdlc gate ${feature} --repeat 3" to see which.`)
    state.gateRuns = { ...state.gateRuns, [state.stage]: { ok, count, at: now, tree: codeTree(dir), runs: runs.length, ...(runtime ? { runtime } : {}), ...(flaky ? { flaky } : {}), ...(leaked ? { leaked } : {}) } }
    // A command that cannot start reads like a new repo with nothing passing (finding P2). It counts only
    // when what is missing is the command itself or a path it names, not a module a test imports: that is
    // the ordinary red-first run. The red run is recorded; no baseline is set from it.
    const broken = !ok && count === 0 && commandBroken(gateCommand, out)
    // Which lint rules stopped the build: the feedback loop learns from the ones that keep doing it.
    const rules = ok ? [] : brokenRules(out)
    if (rules.length) audit(dir, { event: 'lint', feature, rules })
    if (broken) {
      writeState(dir, state)
      fail(`The gate command failed before any test ran (${broken}). That is the command, not the code: a person should fix gateCommand in .ai-sdlc/config.json (for node:test, let node find the files: node --test "test/**/*.test.mjs"). No baseline was recorded.`)
    }
    if (runtime && state.baselineRuntime && state.baselineRuntime !== runtime) console.log(`RUNTIME CHANGED: this run used ${runtime}; the baseline was set on ${state.baselineRuntime}. A runtime change can change which tests run: compare the counts, and look for cancelled or skipped tests.`)
    if (flaky) console.log(`FLAKY: ${runs.length} runs gave ${runs.map(r => `${r.ok ? 'green' : 'red'} ${r.count}`).join(', ')}. Quarantine with an owner and a date, or fix it; never retry until green.`)
    if (leaked) console.log(`TEST DATA LEAKED: the data check failed after a run. Each test must tear down what it creates.\n${runs.find(r => r.leaked).leakOut.trim().slice(0, 400)}`)
    if (state.stage === 4 && state.baseline === undefined) state.baseline = count
    // The baseline ratchets: a green run raises it, so tests the feature has passed cannot quietly go.
    // Its runtime follows: set when missing, and moved by a green run that raises the baseline.
    const floor = state.baseline ?? 0
    if (ok && count > floor && state.baseline !== undefined) Object.assign(state, { baseline: count, ...(runtime ? { baselineRuntime: runtime } : {}) })
    if (runtime && !state.baselineRuntime && state.baseline !== undefined) state.baselineRuntime = runtime
    // The code before any fix: a hotfix proves its repro against it after the merge.
    if (state.stage === 4 && !state.proofBase) state.proofBase = baseCommit(dir, loadConfig(dir))
    if (!ok && !flaky && !leaked && !hadGreen && !state.reproRedAt && state.stage === 4 && ['bug', 'hotfix'].includes(shapeOf(state))) {
      state.reproRedAt = now
      writeState(dir, state)
      return console.log(`Repro recorded: the gate is red before the fix (${count} passing). Now fix it and run the gate again.`)
    }
    writeState(dir, state)
    console.log(out.split('\n').slice(-15).join('\n'))
    const cfg = loadConfig(dir)
    const size = `PR size: ${changedLines(dir, cfg)} of ${cfg.maxPrLines[shapeOf(state)] ?? cfg.maxPrLines.full} code lines.`
    if (ok && count < floor) fail(`Gate RED: ${count} passing is below the ${floor} this feature has reached: a test was removed or skipped. Restore it, or replace it with one that proves the same criterion. ${size}`)
    const verdict = `Gate ${ok ? 'green' : 'RED'}: ${count} passing (baseline ${state.baseline ?? 'not set'}). ${size}`
    // A new repo (finding F-7): the first Build run has nothing to pass, and that is the baseline, not a fault.
    const fresh = state.stage === 4 && !hadGreen && count === 0 ? ' Nothing passes yet, which is expected in a new repo: the baseline is 0. Write the first test, see it fail, then the code.' : ''
    if (!ok) fail(`${verdict}${fresh}`)
    console.log(verdict)
  },

  // Run the app like a user (run-like-a-user): "sdlc run <feature> [--fix <what changed>] [--skip <why>]".
  run() {
    const state = need()
    onBranch(state)
    if (![4, 5].includes(state.stage)) fail(`${feature} is at ${STAGES[state.stage].name}: the app is run in Build and Verify.`)
    if (['fix', 'skip'].some(f => rest.includes(`--${f}`) && !flag(f)?.trim())) fail('Say it in words: --fix "<what you changed>" or --skip "<why it cannot run here>".')
    const { ok, text } = runJourney(dir, state, { fix: flag('fix'), skip: flag('skip') })
    if (!ok) fail(text)
    console.log(text)
  },

  // Count a failed attempt at a goal; past the cap the agent must escalate, never loosen the goal.
  retry() {
    const state = need()
    const goal = rest[0]
    if (!goal) fail('Usage: sdlc retry <feature> <goal-id>')
    const key = `${state.stage}:${goal}`
    state.retries[key] = (state.retries[key] ?? 0) + 1
    writeState(dir, state)
    const cap = loadConfig(dir).retryCap
    if (state.retries[key] > cap) addTrigger(dir, `${feature} escalated "${goal}" past the retry cap`)
    if (state.retries[key] > cap) fail(`ESCALATE: "${goal}" failed ${state.retries[key]} times (cap ${cap}). Stop, write what was tried and what failed, and ask the gate owner.`)
    console.log(`Attempt ${state.retries[key]} of ${cap} on "${goal}".`)
  },

  status() {
    const one = feature && feature !== '--json'
    const features = allFeatures().filter(s => !one || s.feature === feature)
    if (one && !features.length) need()
    if (rest.includes('--json') || feature === '--json') return console.log(JSON.stringify(features, null, 2))
    const granted = autonomy(dir)
    if (granted?.byDefault) console.log('Gates pass on their checks; the PR review is where a person decides.')
    else if (granted) console.log(`AUTONOMY: granted by ${granted.by} on ${granted.at.slice(0, 10)}: "${granted.reason}". Gates pass on their checks.`)
    // Each capability with its slices (issue #28): a slice that is a feature shows its stage, one not
    // started shows the status written in slices.md.
    const specs = path.join(dir, loadConfig(dir).specsDir)
    for (const cap of feature || !fs.existsSync(specs) ? [] : fs.readdirSync(specs).filter(c => fs.existsSync(path.join(specs, c, 'slices.md')))) {
      const text = fs.readFileSync(path.join(specs, cap, 'slices.md'), 'utf8')
      console.log(`Capability ${cap}: ${(section(text, '## Outcome') ?? '').split('\n')[0] || 'no outcome written'}`)
      // Grouped now, next, later (plan-roadmap R1), with enablers marked.
      const all = slicesOf(text)
      for (const horizon of ['now', 'next', 'later'].filter(h => all.some(s => s.horizon === h))) {
        console.log(`  ${horizon}`)
        for (const { slug, line, enabler } of all.filter(s => s.horizon === horizon)) {
          const s = features.find(f => f.feature === slug)
          const after = line.match(/Depends on:\s*([^.]+)/i)?.[1].trim()
          const waits = after && !/^none$/i.test(after) ? `, depends on ${after}` : ''
          const where = s ? (s.closedAt ? `complete (${laneName(s)})` : `${STAGES[s.stage].name} (${laneName(s)})`) : `not started (${line.match(/Status:\s*([^.\n]+)/i)?.[1].trim() ?? 'no status'})`
          console.log(`    ${slug}: ${enabler ? 'enabler, ' : ''}${where}${waits}`)
        }
      }
      const badCuts = waiting(text, slug => features.some(f => f.feature === slug)).flatMap(slug => sliceProblems(dir, text, slug))
      for (const p of [...roadmapProblems(text), ...badCuts]) console.log(`  ROADMAP: ${p}`)
    }
    if (!features.length) return console.log('No features in flight. Start one with sdlc worktree <lane> <slug>.')
    const overdue = [...new Set(features.map(s => s.worktree ?? dir))].flatMap(d => overdueGates(d))
    const noPostmortem = overduePostmortems(dir).map(s => s.feature)
    const lateOutcomes = overdueOutcomes(dir).map(s => s.feature)
    const queue = gateQueue()
    const elsewhere = s => (s.worktree ? `, in ${relPath(dir, s.worktree)}` : '')
    console.log(`Gate queue: ${queue.length} waiting on a person${queue.length ? `, oldest ${queue[0].feature} for ${hours(queue[0].gates[queue[0].stage].requestedAt)}h` : ''}`)
    for (const s of features.filter(s => s.stage === 5 && noProofCheck(s, loadConfig(s.worktree ?? dir)))) console.log(`WAITING ON A PERSON: ${s.feature} cannot pass Verify until they set a proof check. Run "sdlc ask ${s.feature}".`)
    for (const s of features) {
      if (s.closedAt) {
        const noProof = loadConfig(dir).proofCommand && !s.proof?.ok ? '; the test proof has not passed' : ''
        const due = noPostmortem.includes(s.feature) ? `, POSTMORTEM OVERDUE (due ${s.postmortemDue.slice(0, 10)}${noProof})` : ''
        const open = s.outcome?.status === 'open' ? `, OUTCOME ${lateOutcomes.includes(s.feature) ? 'OVERDUE' : 'DUE'} ${s.outcome.due.slice(0, 10)} (${s.outcome.owner})` : ''
        const outcome = open || (s.outcome ? `, outcome ${s.outcome.status}` : '')
        const how = s.closedReason ? `closed at ${STAGES[s.stage].name} by ${s.closedBy}: ${s.closedReason}` : s.merged ? `complete, PR #${s.merged.pr} merged` : 'complete'
        // Only on the feature's own branch: elsewhere HEAD holds other work. Merged work is done with its branch.
        const moved = !s.closedReason && !s.merged && s.branch === git('rev-parse --abbrev-ref HEAD', dir) && unreviewedChanges(dir, s).length ? ', CHANGED AFTER VERIFY: request Verify again' : ''
        console.log(`${s.feature}: ${how} (${laneName(s)})${moved}${due}${outcome}${elsewhere(s)}`)
        continue
      }
      const gate = s.gates[s.stage]
      const late = overdue.find(o => o.feature === s.feature)
      const deadline = late ? ` OVERDUE (deadline ${late.limit}h): escalate to a backup reviewer` : ''
      const wait = gate?.status === 'waiting' ? `, waiting on ${stageSpec(s).owner} for ${hours(gate.requestedAt)}h${deadline}` : ''
      const revisions = Object.entries(s.revisions ?? {}).map(([n, v]) => `${STAGES[n].name} v${v}`).join(', ')
      console.log(`${s.feature}: ${STAGES[s.stage].name} (${laneName(s)})${s.spike ? ', SPIKE' : ''}, gate ${gate?.status ?? 'not requested'}${wait}${revisions ? ` [${revisions}]` : ''}${elsewhere(s)}`)
      for (const [ac, c] of Object.entries(s.conflicts ?? {})) if (c.status === 'open') console.log(`  conflict on ${ac} waiting for a person: ${c.reason}`)
      if (s.lastRefusal?.stage === s.stage) console.log(`  last request refused ${hours(s.lastRefusal.at)}h ago: ${s.lastRefusal.reasons.join('; ')}`)
    }
    for (const t of readTriggers(dir)) console.log(`RETRO DUE: ${t.reason}. Run: sdlc retro`)
    for (const s of lessonsOwed(dir)) console.log(`LESSON OWED: ${s.feature}: ${lessonProblem(s.feature)}`)
    // Which version is live: the last release's build, as its probe read it.
    const last = listFeatures(dir).filter(s => s.liveSha).sort((a, b) => Date.parse(b.closedAt) - Date.parse(a.closedAt))[0]
    if (last) console.log(`Live: ${last.liveSha.slice(0, 7)} (${last.feature}, released ${last.closedAt.slice(0, 10)})`)
  },

  // The test proof (ADR-0002): the traced tests are green here and red against the base code.
  // "sdlc proof <feature> [--files a,b] [--base <commit>]"; a hotfix names its repro tests.
  proof() {
    const state = need()
    // A hotfix proves itself after the merge, on the protected branch.
    if (!state.closedAt) onBranch(state)
    const cfg = loadConfig(dir)
    if (!cfg.proofCommand) fail('No proofCommand in .ai-sdlc/config.json. A human sets it in their terminal: sdlc proof-command <command>, for example "npx jest {files}" or "pytest {files}".')
    if (shapeOf(state) === 'hotfix' && !state.closedAt) fail('A hotfix proves its repro after the merge, so the fix is never held up: run this once it has shipped.')
    const files = flag('files')?.split(',').map(f => f.trim()).filter(Boolean)
    if (!fs.existsSync(path.join(dir, cfg.specsDir, feature, 'acceptance.feature')) && !files?.length) fail(`${feature} has no acceptance.feature: name the tests to prove with --files a,b`)
    const base = flag('base') ?? (shapeOf(state) === 'hotfix' ? state.proofBase : undefined)
    const start = shapeOf(state) === 'hotfix' ? state.proofBase : baseCommit(dir, cfg)
    // Any test fails on a commit picked for lacking the code, so only where the work started counts (B-4).
    if (flag('base') && start && git(`rev-parse --verify --quiet ${base}^{commit}`, dir) !== start) fail(`--base ${base} is not the commit this branch started from (${start.slice(0, 7)}), so a proof against it shows nothing. Run: sdlc proof ${feature}`)
    // A proved test changes only through a conflict a person settled (test-lock). The old proof stays.
    const changed = lockedFiles(state).filter(f => !isProved(dir, f, state.lock.files[f]))
    if (changed.length) fail(`${changed.join(', ')} changed after the proof, and no conflict a person settled covers it. Restore it (git checkout -- ${changed.join(' ')}), or if it contradicts the spec, run "sdlc conflict ${feature} <AC-n> <reason>" and wait for the person.`)
    const result = runProof(dir, state, { files, base }, cfg)
    state.proof = result
    // Only a passing proof moves the lock, and files still locked stay locked (review F1).
    if (result.ok && Object.keys(result.files ?? {}).length) {
      const kept = Object.fromEntries(lockedFiles(state).map(f => [f, state.lock.files[f]]))
      state.lock = { files: { ...kept, ...result.files }, at: result.at }
    }
    writeState(dir, state)
    if (!result.ok) fail(`Proof FAILED${result.base ? ` against ${result.base}` : ''}:\n- ${result.problems.join('\n- ')}`)
    if (!result.acs.length) return console.log(`Nothing for the proof to run against ${result.base}: every new criterion is proved another way.${result.due ? ` ${result.due.join(', ')}.` : ''}${result.skipped ? ` Left to their own run (proofSkipLevels): ${result.skipped.join(', ')}.` : ''}`)
    console.log(`Proof passed against ${result.base}: ${result.acs.join(', ')} ${result.perTest ? 'each failed' : 'failed'} on the base code and pass here. Locked ${Object.keys(result.files).length} test file(s); changing one means proving again.${result.untested ? ` Not proved, no test traces them: ${result.untested.join(', ')}.` : ''}${result.skipped ? ` Not proved, ${result.skipLevels.join(' and ')} tests are left to their own run (proofSkipLevels): ${result.skipped.join(', ')}.` : ''}${result.due ? ` Proved another way: ${result.due.join(', ')}.` : ''}${result.greenfield ? ' Greenfield: the base commit has no code, so the tests failed there because the code is missing, not because they check its behaviour. Review the tests for what they assert.' : ''}`)
  },

  // A test that contradicts the spec is an answer, not a failed check (test-lock): it waits for a person,
  // who settles it with "sdlc ask". Retries are left alone. "sdlc conflict <feature> <AC-n> <reason>"
  conflict() {
    const state = need()
    const ac = rest[0]?.toUpperCase()
    const reason = rest.slice(1).join(' ').trim()
    const row = matrix(dir, feature).rows.find(r => r.ac === ac)
    if (!row || !reason) fail(`Usage: sdlc conflict ${feature} <AC-n> <reason>, for a criterion in acceptance.feature.`)
    const at = new Date().toISOString()
    // With no person gates the PR review decides this too (ADR-0010, issue #162): the test may change, the proof
    // must run red and green again, and Verify holds the PR text to naming the conflict.
    const { byDefault, by } = autonomy(dir) ?? {}
    state.conflicts = { ...state.conflicts, [ac]: { status: byDefault ? 'settled' : 'open', reason, files: row.tests.map(t => t.replace(/ \([^)]*\)$/, '')), at, ...(byDefault ? { decision: 'change', by, settledAt: at } : {}) } }
    writeState(dir, state)
    audit(dir, { event: 'conflict', feature, ac, reason, ...(byDefault ? { decision: 'change', by } : {}) })
    if (byDefault) return console.log(`Conflict on ${ac} recorded; the PR review decides it. Change the test to match the spec, run "sdlc proof ${feature}" again, and add "Conflict ${ac}: <what the test checked, what it checks now, and why the spec says so>" to pr.md.`)
    console.log(`Conflict on ${ac} recorded; it waits for a person. Run "sdlc ask ${feature}" and put its question. Do not change the test.`)
  },

  // A spike may skip the red-first habit inside a slice, never the proof; its code cannot merge.
  spike() {
    const state = need()
    state.spike = !rest.includes('--off')
    writeState(dir, state)
    console.log(state.spike ? `${feature} is a spike: it cannot pass Verify until a non-spike slice replaces it (sdlc spike ${feature} --off).` : `${feature} is no longer a spike.`)
  },

  // Close the outcome follow-up, move its date when there is nothing to read yet, or raise a breach. Only a
  // human declares a hotfix.
  outcome() {
    const state = need()
    const result = rest[0]
    if (!state.outcome) fail(`${feature} has no outcome follow-up: one opens when a full or light feature completes Verify.`)
    if (!['met', 'missed', 'breach', 'extend'].includes(result)) fail('Usage: sdlc outcome <feature> met|missed|breach [note], or sdlc outcome <feature> extend <YYYY-MM-DD> <why it cannot be read yet>')
    if (result === 'extend') {
      const [day, ...why] = rest.slice(1)
      const due = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(day ?? '') ? `${day}T00:00:00Z` : '')
      if (!(due > Date.now()) || new Date(due).toISOString().slice(0, 10) !== day || !why.length) fail(`Usage: sdlc outcome ${feature} extend <YYYY-MM-DD, after today> <why it cannot be read yet>`)
      if (state.outcome.status !== 'open') fail(`The outcome for ${feature} is already ${state.outcome.status}.`)
      const from = state.outcome.due
      state.outcome = { ...state.outcome, due: new Date(due).toISOString(), extended: [...(state.outcome.extended ?? []), { from, at: new Date().toISOString(), why: why.join(' ') }] }
      writeState(dir, state)
      audit(dir, { event: 'outcome-extended', feature, from, to: state.outcome.due, why: why.join(' ') })
      return console.log(`${state.outcome.owner} reads the outcome for ${feature} by ${day} now, not ${from.slice(0, 10)}: ${why.join(' ')}`)
    }
    const note = rest.slice(1).join(' ')
    // The person's own bar, shown when the outcome is read, never required as a note (human-asks ruling 6).
    if (state.intent?.dropIf) console.log(`Your drop-if: ${state.intent.dropIf}`)
    if (result === 'breach') {
      state.outcome.breaches = [...(state.outcome.breaches ?? []), { at: new Date().toISOString(), note }]
      writeState(dir, state)
      return console.log(`ALERT: ${feature} breached "${state.outcome.metric}". Notify the incident commander, who decides whether to declare a hotfix (a human types: sdlc hotfix <slug>).`)
    }
    state.outcome = { ...state.outcome, status: result, closedAt: new Date().toISOString(), ...(note ? { note } : {}) }
    writeState(dir, state)
    console.log(`Outcome for ${feature}: ${result}.${result === 'missed' ? ' Feed it to the next retro and, if it still matters, a new PRD.' : ''}`)
  },

  // Earned autonomy: each gate's run of clean human approvals, what is promoted, and what has
  // earned promotion. Only a human promotes, by typing "sdlc trust <lane> <stage>".
  trust() {
    if (!loadConfig(dir).trust) return console.log('Earned trust is off in this repo (optional, ADR-0003). A human turns it on with "trust": true in .ai-sdlc/config.json; approvals are counted either way.')
    const ledger = readTrust(dir)
    const keys = Object.keys(ledger)
    if (!keys.length) return console.log('No gate history yet. Every human approval without a rejection adds to its gate\'s streak.')
    const trusted = trustedGates(dir)
    for (const key of keys.sort()) {
      const t = ledger[key]
      const mark = t.promoted ? (trusted.includes(key) ? 'promoted: runs on checks' : 'promoted, suspended while the error budget is frozen') : `${t.streak} clean in a row`
      console.log(`${key}: ${mark}`)
    }
    for (const p of promotable(dir)) console.log(`READY: ${p.key} has ${p.streak} clean approvals. A human can promote it: sdlc trust ${p.key.replace(':', ' ')}`)
  },

  // The knowledge base: "check" fails on unusable pages and lists stale ones; "index" rebuilds
  // knowledge/index.md and logs changes in knowledge/log.md; "for <file>..." lists the pages to read
  // before touching those files. "check" also reports files that are not Open Knowledge Format.
  knowledge() {
    const sub = feature
    if (sub === 'index') {
      const { lines, logged } = writeIndex(dir)
      return console.log(`Wrote knowledge/index.md (${lines} lines)${logged ? ` and ${logged} entries in knowledge/log.md` : ''}.`)
    }
    if (sub === 'for') {
      const found = relevant(dir, rest)
      return console.log(found.length ? found.map(p => `${p.file}: ${p.meta.description}`).join('\n') : 'No pages cover these files yet. Write one after you learn the area.')
    }
    if (sub !== 'check') fail('Usage: sdlc knowledge <check|index|for <file>...>')
    const { invalid, stale, count } = check(dir)
    console.log(`${count} pages, ${invalid.length} invalid, ${stale.length} stale.`)
    for (const s of stale) console.log(`STALE ${s.file}: ${s.why}`)
    const okf = conformance(dir)
    if (okf.files) console.log(`OKF: ${okf.files - okf.problems.length} of ${okf.files} files conform to Open Knowledge Format ${OKF_VERSION}.`)
    for (const p of okf.problems) console.log(`NOT OKF ${p}`)
    if (invalid.length) fail(invalid.map(i => `INVALID ${i}`).join('\n'))
  },

  // The API contract: start openapi.yaml from the template, lint it, list breaking changes against the
  // base branch, and put swagger.html beside it so it opens in Swagger UI.
  api() {
    const state = need()
    const folder = path.join(dir, loadConfig(dir).specsDir, feature)
    const created = !fs.existsSync(path.join(folder, 'openapi.yaml'))
    copyTemplate(dir, feature, 'openapi.yaml')
    // Rewrite the viewer each run with the current contract embedded, so it opens straight from disk.
    const yaml = fs.readFileSync(path.join(folder, 'openapi.yaml'), 'utf8').replace(/\r\n/g, '\n').replace(/<\/script/gi, '<\\/script')
    const viewer = fs.readFileSync(path.join(TEMPLATES, 'swagger.html'), 'utf8')
      .replace(/\/\*OPENAPI_YAML_START\*\/[\s\S]*?\/\*OPENAPI_YAML_END\*\//, () => `/*OPENAPI_YAML_START*/\n${yaml.trimEnd()}\n/*OPENAPI_YAML_END*/`)
    fs.writeFileSync(path.join(folder, 'swagger.html'), viewer)
    if (!(state.kinds ?? []).includes('api')) {
      state.kinds = [...(state.kinds ?? []), 'api']
      writeState(dir, state)
    }
    const problems = openapiProblems(fs.readFileSync(path.join(folder, 'openapi.yaml'), 'utf8'))
    const breaks = openapiBreaks(state)
    const where = path.relative(dir, folder).split(path.sep).join('/')
    if (created) console.log(`Started ${where}/openapi.yaml from the template: replace the example with this change's contract.`)
    for (const b of breaks) console.log(`BREAKING: ${b}`)
    console.log(`View it in Swagger: open ${where}/swagger.html (the contract is embedded; run "sdlc api ${feature}" again after editing openapi.yaml), or serve the folder to read the live file: npx --yes http-server ${where} -p 8080`)
    if (problems.length) fail(problems.map(p => `openapi.yaml: ${p}`).join('\n'))
    console.log(`openapi.yaml is well formed${breaks.length ? `; ${breaks.length} breaking change${breaks.length > 1 ? 's' : ''} to declare in the design` : ''}.`)
  },

  // One work packet per repo (issue #26): its tasks, the scenarios they prove and the tasks it waits on in
  // another repo, in the systems table's deploy order. Printed, never written: the specs stay the source.
  packets() {
    need()
    const folder = path.join(dir, loadConfig(dir).specsDir, feature)
    if (!fs.existsSync(path.join(folder, 'tasks.md'))) fail(`${feature} has no tasks.md yet: packets come from its tasks.`)
    const tasks = tasksOf(fs.readFileSync(path.join(folder, 'tasks.md'), 'utf8'))
    const overview = overviewFile(dir, readState(dir, feature))
    const systems = fs.existsSync(overview) ? systemsOf(fs.readFileSync(overview, 'utf8')) : []
    const order = repo => Number(systems.find(s => s.system === repo)?.order) || Infinity
    const repoOf = id => tasks.find(t => t.id === id)?.repos.join(', ') ?? 'unknown'
    for (const repo of [...new Set(tasks.flatMap(t => t.repos))].sort((a, b) => order(a) - order(b))) {
      const mine = tasks.filter(t => t.repos.includes(repo))
      const waits = [...new Set(mine.flatMap(t => t.deps).filter(d => !mine.some(t => t.id === d)))].map(d => `${d} (${repoOf(d)})`)
      const deploy = systems.find(s => s.system === repo)?.order
      console.log(`Packet ${repo} (${deploy ? `deploy ${deploy}` : 'not in the systems table'})\n  tasks: ${mine.map(t => t.id).join(', ')}\n  scenarios: ${[...new Set(mine.flatMap(t => t.scenarios))].join(', ') || 'none named'}\n  waits on: ${waits.join(', ') || 'nothing in another repo'}`)
    }
  },

  // One ticket per repo (plan-roadmap R5), plain markdown to copy into any tracker. Printed, never created.
  tickets() {
    need()
    const file = path.join(dir, loadConfig(dir).specsDir, feature, 'tasks.md')
    if (!fs.existsSync(file)) fail(`${feature} has no tasks.md yet: tickets come from its tasks.`)
    const tasks = tasksOf(fs.readFileSync(file, 'utf8'))
    for (const repo of [...new Set(tasks.flatMap(t => t.repos))]) {
      const mine = tasks.filter(t => t.repos.includes(repo))
      console.log(`## ${feature}: ${repo}\n\nSpec: ${loadConfig(dir).specsDir}/${feature}/prd.md\nAcceptance criteria: ${[...new Set(mine.flatMap(t => t.scenarios))].join(', ') || 'none named'} (${loadConfig(dir).specsDir}/${feature}/acceptance.feature)\n\n${mine.map(t => t.line).join('\n')}\n`)
    }
  },

  // The test matrix: each Gherkin criterion, its level, and the tests that name it.
  tests() {
    const state = need()
    // Only full and light features have criteria; a bug's repro test and a task's suite are its tests.
    if (!LANES[shapeOf(state)].stages.includes(1)) return console.log(`${feature} is in the ${laneName(state)}, which has no acceptance criteria: its repro test or the suite proves it.`)
    const m = matrix(dir, feature)
    const text = matrixText(m)
    fs.writeFileSync(path.join(dir, loadConfig(dir).specsDir, feature, 'test-matrix.md'), `# Test matrix: ${feature}\n\nGenerated by "sdlc tests". A test proves a criterion by naming its ID (AC-1) in its title.\n\n${text}\n`)
    console.log(text)
    if (m.problems.length) fail(`${m.problems.length} problem${m.problems.length === 1 ? '' : 's'} in the test matrix, listed above.`)
  },

  // The requirements index (trace-index): "sdlc trace <capability>", or "sdlc trace --file <path>" backwards.
  trace() {
    if (feature === '--file') {
      const ref = (rest[0] ?? '').replace(/\\/g, '/').replace(/^\.\//, '')
      if (!ref) fail('Usage: sdlc trace --file <test file | ADR | "decision:<date> <text>">')
      const ids = traceBack(dir, ref)
      return console.log(ids.length ? `${ref} traces to ${ids.join(', ')}` : `${ref} traces to no requirement.`)
    }
    if (!feature || !fs.existsSync(path.join(dir, loadConfig(dir).specsDir, feature, 'slices.md'))) fail('Usage: sdlc trace <capability>, a folder with slices.md; or sdlc trace --file <path>')
    console.log(traceText(trace(dir, feature)) || `${feature} has no requirements yet.`)
  },

  // Build the review packet (the shared map of the change) and start the findings ledger.
  review() {
    const state = need()
    onBranch(state)
    const folder = path.join(dir, loadConfig(dir).specsDir, feature)
    const p = packet(dir, state)
    const text = packetText(p)
    fs.writeFileSync(path.join(folder, 'review-packet.md'), text)
    state.lastPacketHead = p.head
    copyTemplate(dir, feature, 'review.md')
    // Remember the ids already in the ledger, so a row deleted before the gate is caught (finding F3).
    const ids = parseLedger(fs.readFileSync(path.join(folder, 'review.md'), 'utf8')).map(f => f.id)
    state.ledgerIds = [...new Set([...(state.ledgerIds ?? []), ...ids])]
    writeState(dir, state)
    console.log(text)
    console.log(`Wrote specs/${feature}/review-packet.md. Record every finding in specs/${feature}/review.md.`)
    if (shapeOf(state) === 'light' && !fs.existsSync(path.join(folder, 'pr.md'))) console.log(`Then write specs/${feature}/pr.md, the PR body, from this outline:\n\n${fs.readFileSync(templateFor(state, 'pr.md'), 'utf8')}`)
  },

  // Lint acceptance.feature against the PRD and print the scenario matrix (criterion, requirements, level).
  gherkin() {
    const state = need()
    const folder = path.join(dir, loadConfig(dir).specsDir, feature)
    const file = path.join(folder, 'acceptance.feature')
    if (!fs.existsSync(file)) fail(`No ${path.relative(dir, file)}. Copy the template: it is in the plugin's skills/org-ai-sdlc/templates/.`)
    const prd = path.join(folder, 'prd.md')
    const reqs = fs.existsSync(prd) ? requirementsFrom(fs.readFileSync(prd, 'utf8')) : []
    const { errors, warnings, scenarios } = lint(fs.readFileSync(file, 'utf8'), reqs.length ? reqs : null)
    for (const s of scenarios) console.log(`${s.ac ?? '(no AC)'}  ${s.level ?? '(no level)'}  ${s.requirements.join(',') || '(no R)'}  ${s.name}`)
    for (const w of warnings) console.log(`warning line ${w.line}: ${w.message}`)
    console.log(`${scenarios.length} scenarios, ${errors.length} errors, ${warnings.length} warnings${reqs.length ? `, PRD requirements ${reqs.join(', ')}` : ''}. Lane: ${laneName(state)}.`)
    if (errors.length) fail(errors.map(e => `error line ${e.line}: ${e.message}`).join('\n'))
  },

  // The read-only brownfield assessment (brownfield-assess): scanners, staleness, hotspots, a golden test
  // plan and a ranked technical backlog, written only to its output folder. "sdlc assess [--out <dir>] [--offline] [--from <dir>]"
  assess() {
    const r = spawnSync('node', [path.join(PLUGIN, 'scripts', 'assess.mjs'), ...[feature, ...rest].filter(Boolean)], { cwd: dir, stdio: 'inherit' })
    process.exitCode = r.status ?? 1
    feedbackAfter('assess', [])
  },

  // The feedback loop by hand, or with notes the logs cannot show (feedback-loop):
  // sdlc feedback [feature] [--note <text>]... [--dry-run]. A note "#12: text" goes on issue 12.
  feedback() {
    const args = [feature, ...rest].filter(a => a !== undefined)
    const notes = args.flatMap((a, i) => (args[i - 1] === '--note' ? [a] : []))
    const slug = args[0] && !args[0].startsWith('--') ? args[0] : null
    const features = slug ? [need()] : []
    for (const line of runFeedback(dir, { run: 'a run', features, notes, dryRun: args.includes('--dry-run'), here: githubRepo() })) console.log(line)
  },

  // Mine this repo (and any others named with --repos a,b) into proposed plugin changes.
  // "sdlc retro [--since <days>] [--repos <paths>] [--json] [--write]"
  retro() {
    const args = [feature, ...rest].filter(Boolean)
    const opt = name => {
      const i = args.indexOf(`--${name}`)
      return i === -1 ? undefined : args[i + 1]
    }
    const days = Number(opt('since') ?? 30)
    const sinceMs = Date.now() - days * 864e5
    const repos = [dir, ...(opt('repos') ?? '').split(',').filter(Boolean).map(p => root(path.resolve(p)))]
    const result = analyze(repos.map(r => collect(r, sinceMs)))
    const triggers = readTriggers(dir)
    clearTriggers(dir)
    if (triggers.length && !args.includes('--json')) console.log(`Triggered by: ${triggers.map(t => t.reason).join('; ')}\n`)
    if (args.includes('--json')) return console.log(JSON.stringify(result, null, 2))
    const text = report(result)
    if (args.includes('--write')) {
      const file = path.join(dir, 'docs', 'retro', `${new Date().toISOString().slice(0, 10)}.md`)
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, text)
      console.log(`Wrote ${path.relative(dir, file).split(path.sep).join('/')}`)
    }
    console.log(text)
  },

  // The flow numbers: lead time, cycle time per stage, gate wait, rework, and the tokens used.
  metrics() {
    for (const s of feature ? [need()] : listFeatures(dir)) {
      const cycle = Object.entries(s.stages).map(([n, t]) => `${STAGES[n].name} ${hours(t.enteredAt, t.leftAt)}h`).join(', ')
      const waits = Object.entries(s.gates).filter(([, g]) => g.approvedAt && g.requestedAt)
        .map(([n, g]) => `${n}:${hours(g.requestedAt, g.approvedAt)}h`).join(', ') || 'none yet'
      const rework = Object.values(s.retries).reduce((a, b) => a + b, 0) + Object.values(s.gates).filter(g => g.rejections).reduce((a, g) => a + g.rejections, 0)
      // Closed but not done: the outcome follow-up's age is a flow number of its own.
      const outcome = s.outcome ? `\n  outcome ${s.outcome.status} after ${hours(s.outcome.openedAt, s.outcome.closedAt)}h` : ''
      // Review convergence (ADR-0005): rounds the review refused, and work retired without shipping.
      const rounds = s.reviewRounds !== undefined ? `\n  review rounds ${s.reviewRounds}${s.riskTier ? ` (risk ${s.riskTier})` : ''}` : ''
      const closed = s.closedReason ? `\n  closed without shipping: ${s.closedReason}` : ''
      console.log(`${s.feature}\n  lead time ${hours(s.createdAt)}h\n  cycle ${cycle}\n  gate wait ${waits}\n  rework ${rework}\n  tokens ${tokensText(workTokens(s))}${rounds}${outcome}${closed}`)
    }
    const signals = feature ? {} : approvalSignals([collect(dir)])
    if (Object.keys(signals).length) console.log(`Gate approvals, per gate (never per person; no thresholds yet):\n${approvalLines(signals).map(l => `  ${l}`).join('\n')}`)
  },

  // Open a blameless postmortem. Its actions re-enter the cycle as new PRDs or new checks.
  incident() {
    if (!feature || !/^[a-z0-9][a-z0-9-]*$/.test(feature)) fail('Usage: sdlc incident <slug>')
    const date = new Date().toISOString().slice(0, 10)
    const file = path.join(dir, 'docs', 'incidents', `${date}-${feature}.md`)
    if (fs.existsSync(file)) fail(`${path.relative(dir, file)} already exists.`)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.copyFileSync(path.join(TEMPLATES, 'incident.md'), file)
    console.log(`Postmortem: ${path.relative(dir, file)}`)
  },

  // Issue #25: start the Plan gate from a Spec Kit spec.md. Fills only a PRD nobody has written yet.
  'import-speckit'() {
    const state = need()
    const from = rest[0]
    if (!from || !fs.existsSync(path.resolve(dir, from))) fail('Usage: sdlc import-speckit <feature> <path to Spec Kit spec.md>')
    if (state.stage !== 1) fail(`${feature} is past Define: import a Spec Kit spec only into a feature at Define.`)
    const folder = path.join(dir, loadConfig(dir).specsDir, feature)
    const prdFile = path.join(folder, 'prd.md')
    const current = fs.existsSync(prdFile) ? fs.readFileSync(prdFile, 'utf8') : ''
    const bare = t => stripComments(t).replace(/^# PRD: .*$/m, '').replace(/\s+/g, ' ').trim()
    if (current && ![path.join(TEMPLATES, 'prd.md'), templateFor(state, 'prd.md')].some(t => bare(current) === bare(fs.readFileSync(t, 'utf8')))) fail(`${loadConfig(dir).specsDir}/${feature}/prd.md already has content: import-speckit fills only a PRD nobody has written. Move it aside first.`)
    const spec = parseSpecKit(fs.readFileSync(path.resolve(dir, from), 'utf8'))
    if (!spec.requirements.length) fail(`${from} has no functional requirements (- **FR-001**: ...): is it a Spec Kit spec.md?`)
    fs.writeFileSync(prdFile, prdFromSpecKit(spec, fs.readFileSync(path.join(TEMPLATES, 'prd.md'), 'utf8')))
    fs.writeFileSync(path.join(folder, 'acceptance.feature'), featureFromSpecKit(spec))
    console.log(`Imported ${spec.requirements.length} requirements, ${spec.scenarios.length} scenarios, ${spec.assumptions.length + spec.clarifications.length} assumptions and ${spec.outcomes.length ? 1 : 0} outcome from ${from}.\nStill to do before Define: tag each scenario with the requirement it proves (@R1 ...) and its level; write the problem, users and jobs, the non-functional requirements, never-claims and scope; name the outcome's owner; and get the person's intent (sdlc ask ${feature}).`)
  },

  // Copy rules and GitHub templates into this repo, never overwriting what is there.
  'init-repo'() {
    const plugin = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
    const copied = []
    // CI files only when asked (#76): on a one-person private repo they turned every PR red and billed an
    // hourly cron. A repo's own constitution (Spec Kit's) stays the only one.
    const ci = rest.includes('--ci') || feature === '--ci'
    const ownConstitution = ['.specify/memory/constitution.md', 'docs/constitution.md'].find(f => fs.existsSync(path.join(dir, f)))
    const skip = from => (!ci && from.split(path.sep)[0] === '.github') || (ownConstitution && from === 'CONSTITUTION.md')
    const walk = (src, rel, dest) => {
      for (const entry of fs.readdirSync(path.join(src, rel), { withFileTypes: true })) {
        const from = path.join(rel, entry.name)
        const to = path.join(dir, dest, from)
        if (skip(from)) continue
        if (entry.isDirectory()) walk(src, from, dest)
        else if (!fs.existsSync(to)) {
          fs.mkdirSync(path.dirname(to), { recursive: true })
          fs.copyFileSync(path.join(src, from), to)
          copied.push(path.join(dest, from).split(path.sep).join('/'))
        }
      }
    }
    walk(path.join(plugin, 'templates', 'repo'), '', '')
    if (isDotnet(dir)) walk(path.join(plugin, 'templates', 'dotnet'), '', '')
    console.log(copied.length ? `Added:\n- ${copied.join('\n- ')}` : 'Nothing to add: every file already exists.')
    // GitHub ignores owners it cannot resolve, so placeholder teams own nothing (repo-setup F6): name the
    // GitHub owner of origin, or say the placeholders are still there.
    if (copied.includes('.github/CODEOWNERS')) {
      const owner = git('remote get-url origin', dir).match(/github\.com[:/]([\w.-]+)\//)?.[1]
      const file = path.join(dir, '.github', 'CODEOWNERS')
      if (owner) fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/@your-org\/[\w-]+(\s+@your-org\/[\w-]+)*/g, `@${owner}`))
      else console.log('.github/CODEOWNERS names placeholder teams (@your-org/...): replace them with real owners, or GitHub enforces no code owner.')
    }
    if (copied.length) console.log('Commit these files on a branch and merge them before your first "sdlc worktree": a worktree starts from the remote\'s main, so until then it, and your teammates, do not have them.')
    if (!ci) console.log('No CI files added (.github workflows, rulesets, CODEOWNERS): a team repo whose CI should enforce the gates runs "sdlc init-repo --ci".')
    if (ownConstitution) console.log(`Kept this repo's constitution, ${ownConstitution}: no CONSTITUTION.md added.`)
    // The hard limits as Claude Code permission rules (guard-permissions): added to what the repo has, never replacing it.
    const perms = writePermissions(dir, loadConfig(dir))
    if (perms.error) console.log(perms.error)
    else if (perms.added.length) console.log(`Permission rules added to ${relPath(dir, perms.file)}: ${perms.added.length} (deny secrets files, force pushes, pushes to ${loadConfig(dir).protectedBranches.join('/')}, deploys, publishes, merges and edits of the settings; ask before CI, ownership and high-risk edits). Commit it with the other files.`)
    else console.log(`${relPath(dir, perms.file)} already holds every permission rule.`)
    // The checks, from what the repo already is (unattended-runs R3): written only into a config this run
    // created, from a fixed table and never from an agent's choice; otherwise proposed for a person to set.
    const found = detectChecks(dir)
    if (!found && fs.existsSync(path.join(dir, 'package.json'))) console.log('package.json could not be read, so no checks were detected: a person sets them (sdlc ask puts the question).')
    if (!found?.gateCommand) console.log('No test command was found in this repo, and Build and Verify refuse work without one. A person sends these in the chat, each as its own message: sdlc gate-command <the command that runs your lint and tests>, then sdlc proof-command <the command that runs {files}, the test files it is given>. A repo that cannot run single test files says why in "proofWaived" in the repo config.')
    if (found?.gateCommand) {
      const file = configFile(dir)
      const cfg = JSON.parse(fs.readFileSync(file, 'utf8'))
      const set = Object.entries(found).filter(([, v]) => v)
      if (copied.some(f => f.endsWith('/config.json'))) {
        const checks = buildChecks(dir, found.gateCommand)
        const failing = checks.map(c => [c, whyNot(dir, c)]).filter(([, why]) => why)
        set[0][1] = gateOf(checks.filter(c => !failing.some(([f]) => f === c)), found.gateCommand)
        for (const [c, why] of failing) console.log(`Left out of the gate, because it does not pass here today: ${c}\n  ${why}`)
        if (failing.length) console.log(`Once that is fixed, a person adds it: sdlc gate-command "${gateOf(checks, found.gateCommand)}"`)
        fs.writeFileSync(file, JSON.stringify({ ...cfg, ...Object.fromEntries(set) }, null, 2) + '\n')
        console.log(`Checks set from what the repo holds: ${set.map(([k, v]) => `${k} "${v}"`).join(', ')}. A person can change them in ${relPath(dir, file)}.`)
      } else {
        const unset = set.filter(([k]) => ['gateCommand', 'proofCommand'].includes(k) && !cfg[k])
        if (unset.length) console.log(`Proposed from what the repo holds: ${unset.map(([k, v]) => `${k} "${v}"`).join(', ')}. Run "sdlc ask" and put its question: the person approves with one click.`)
      }
      if (!found.proofCommand) console.log('No proof check is known for this stack: a person sets one (sdlc proof-command <command>), or waives it with a reason ("proofWaived" in the repo config).')
    }
    if (!git('rev-parse --is-inside-work-tree', dir)) console.log('Note: this folder is not a git repository.')
  },
}

// The gate command, set once by a person in the main worktree's config (issue #62, item 1). The guard
// refuses it to agents: an agent that chose its own gate could weaken it.
if (cmd === 'gate-command' || cmd === 'proof-command') {
  const key = cmd === 'gate-command' ? 'gateCommand' : 'proofCommand'
  const command = [feature, ...rest].filter(Boolean).join(' ').trim()
  if (!command) fail(`Usage: sdlc ${cmd} <command>, for example: sdlc ${cmd} ${key === 'gateCommand' ? 'npm test' : 'node --test {files}'}`)
  console.log(setCheck(dir, key, command))
  process.exit(0)
}

// A person's own terminal, for when the chat hook is not there (issue #15). The same hook records the
// verb with the same checks and the same git user.name; the pre-tool guard refuses these to agents.
const HUMAN_VERBS = ['settle', 'intent', 'autonomy', 'approve', 'reject', 'lane', 'hotfix', 'distrust', 'pause', 'resume', 'freeze', 'unfreeze', 'close']
const configError = loadConfig(dir).configError
if (configError) fail(configError)
if (HUMAN_VERBS.includes(cmd)) {
  const prompt = ['sdlc', cmd, feature, ...rest].filter(Boolean).join(' ')
  const hook = path.join(path.dirname(fileURLToPath(import.meta.url)), 'hooks', 'user-prompt.mjs')
  const r = spawnSync('node', [hook], { cwd: dir, input: JSON.stringify({ prompt, cwd: dir, session_id: 'terminal' }), encoding: 'utf8' })
  const said = r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext.replace(/^\[ai-sdlc\] /, '') : 'Nothing recorded.'
  if (/Nothing recorded|^Usage:/.test(said)) fail(said)
  console.log(said)
  process.exit(0)
}

// The few commands a person needs day to day (cli-friction, critic item 3); "help all" lists every one.
const SHORT_HELP = `The commands you need:
  sdlc worktree <light|full> <slug> [--kind bug|task]   start work on its own branch
  sdlc status                                         where every piece of work stands
  sdlc gate <slug>                                    run the tests and checks
  sdlc run <slug>                                     start the app and use it as a user would
  sdlc request <slug>                                 pass the stage's gate; it moves the work on
  sdlc ship <slug>                                    after the pre-review: gate, Build, Verify and the PR in one go
  sdlc cleanup                                        remove worktrees whose PR is merged
  sdlc merged [slug]                                  close work whose PR merged with its checks green
  sdlc feedback [slug] [--note <text>]                file a run's friction on the plugin's issues (ship and merged do it)
Every command: sdlc help all`
const FULL_HELP = `Usage: sdlc <init|bug|task|kind|request|cr|amend|advance|gate|run|tests|trace|proof|conflict|spike|review|gherkin|api|packets|tickets|retry|status|outcome|trust|metrics|retro|incident|knowledge|init-repo|pr|merged|worktree|cleanup|ship|changelog|next|assess|feedback> [feature] [...]\nA person, in their own terminal: sdlc <${[...HUMAN_VERBS, 'gate-command', 'proof-command'].join('|')}> ...`
if (cmd === 'help') {
  console.log(feature === 'all' ? FULL_HELP : SHORT_HELP)
  process.exit(0)
}
if (!commands[cmd]) {
  fail(cmd ? `Unknown command: ${cmd}.\n${SHORT_HELP}` : SHORT_HELP)
}
commands[cmd]()
