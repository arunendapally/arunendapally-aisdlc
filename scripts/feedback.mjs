// The feedback loop (feedback-loop): a run that ends a piece of work (ship, merged, assess) files the friction
// it met on the issues of feedbackRepo, deduped: a finding already open is a comment, never a second issue.
// It never fails the run. Off until a person sets feedbackRepo, except in the plugin's own repo. Filed to
// another repo, it sends guard names, public lint rule names, stages and counts only: never command text, goals, rejection words,
// paths, MCP server names, the repo or the feature. Notes go as the agent wrote them.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { loadConfig, audit, shapeOf, STAGES } from './lib.mjs'
import { readAudit } from './retro.mjs'

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
export const DEFAULT_FEEDBACK_REPO = 'arunendapally/arunendapally-aisdlc'
const TYPED = ['approve', 'settle', 'lane', 'intent', 'close', 'trust', 'distrust', 'autonomy-on', 'hotfix']
const STOP = new Set(['about', 'after', 'again', 'also', 'before', 'being', 'does', 'from', 'have', 'into', 'just', 'more', 'only', 'other', 'should',
  'some', 'that', 'their', 'there', 'these', 'this', 'when', 'where', 'which', 'with', 'without', 'would', 'still', 'what', 'were', 'will', 'been', 'than', 'then', 'they', 'them', 'your', 'work'])

export const mark = key => `<!-- ai-sdlc-feedback: ${key} -->`
export const markOf = body => (body ?? '').match(/<!-- ai-sdlc-feedback: ([\w:.#-]+) -->/)?.[1] ?? null

// Words that carry meaning, roughly stemmed so "recorded" and "recording" meet.
const words = text => new Set((text.toLowerCase().match(/[a-z][a-z-]{3,}/g) ?? []).filter(w => !STOP.has(w))
  .map(w => (w.length > 5 ? w.replace(/(ing|ed|es|s)$/, '').replace(/([^aeiou])\1$/, '$1') : w.replace(/s$/, ''))))
// Two titles say the same thing when they share at least two meaningful words, making half the words of both.
export function similar(a, b) {
  const [x, y] = [words(a), words(b)]
  const shared = [...x].filter(w => y.has(w)).length
  return shared >= 2 && shared / new Set([...x, ...y]).size >= 0.5
}
const PUBLIC_RULE = /^(CA|IDE|MA|MSTEST|NUnit|RCS|SA|VSTHRD|xUnit)\d{4}$|^@typescript-eslint\//
// The rules that failed in a red gate's output: .NET analyzers, ESLint and Ruff. Compiler and package errors (CS, NU) are
// left out: a test written before its code fails with those by design.
export function brokenRules(out) {
  const found = [...out.matchAll(/: error (?!(?:CS|FS|BC|MSB|NU|NETSDK)\d)([A-Za-z]{2,8}\d{3,5}):|^\s+\d+:\d+\s+error\s.*\s{2}([@\w/-]+)$|^(?:\S+:\d+:\d+: )?([A-Z]{1,4}\d{3,4}) (?:\[\*\] )?\S/gm)]
  return [...new Set(found.map(m => m[1] ?? m[2] ?? m[3]))]
}
const slug = (text, n = 48) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, n)
const times = n => `${n} time${n === 1 ? '' : 's'}`
const stageName = stage => STAGES[stage]?.name ?? `Stage ${stage}`

// Where this run's friction starts: the last feedback run, else when the work started, else 30 days back.
export function sinceOf(dir, features = []) {
  return readAudit(dir).filter(e => e.event === 'feedback' && !e.failed).pop()?.at
    ?? features.map(s => s.createdAt).filter(Boolean).sort()[0] ?? new Date(Date.now() - 30 * 864e5).toISOString()
}

// The findings, each with a stable key to dedupe on, a title and its evidence lines. detail is true only
// when filing to this repo's own issues, so text never leaves the repo it came from.
export function collectFriction(dir, { since, features = [], notes = [], detail = false }) {
  const cfg = loadConfig(dir)
  const all = readAudit(dir)
  const events = all.filter(e => e.at && e.at >= since)
  // Escalations and gate waits live in state, not the log: each feature's are reported once.
  const reported = new Set(all.filter(e => e.event === 'feedback' && !e.failed).flatMap(e => e.features ?? []))
  const findings = []
  const group = (list, by) => list.reduce((m, e) => m.set(by(e), [...(m.get(by(e)) ?? []), e]), new Map())

  for (const [rule, list] of group(events.filter(e => e.event === 'pre-tool' && e.decision !== 'allow'), e => e.rule ?? 'unknown')) {
    const reasons = detail ? [...new Set(list.map(e => (e.reason ?? '').replace(/^\[ai-sdlc\]\s*/, '').replace(/"[^"]*"/g, '"..."').slice(0, 140)))] : []
    findings.push({ key: `guard:${rule}`, title: `Guard ${rule} stopped agent work`, lines: [
      `The ${rule} guard answered ${[...new Set(list.map(e => e.decision))].join('/')} ${times(list.length)}, on ${[...new Set(list.map(e => (detail || !/^mcp__/.test(e.tool ?? '') ? e.tool : 'an MCP tool')))].join(', ')}.`,
      ...reasons.slice(0, 3).map(r => `Reason: ${r}`)] })
  }
  for (const [stage, list] of group(events.filter(e => e.event === 'reject'), e => e.stage)) {
    findings.push({ key: `reject:${stage}`, title: `${stageName(stage)} gate rejected work`, lines: [
      `A person rejected ${stageName(stage)} ${times(list.length)}.`, ...(detail ? list.map(e => e.reason).filter(Boolean).slice(0, 3).map(r => `Reason: ${r}`) : [])] })
  }
  for (const [verb, list] of group(events.filter(e => TYPED.includes(e.event)), e => e.event)) {
    findings.push({ key: `typed:${verb}`, title: `A person had to type the "${verb}" line`, lines: [
      `A person typed "${verb}" ${times(list.length)}. Could evidence decide it instead? A gate uses evidence, and asks a person only when none exists.`] })
  }
  // Lint rules that stopped the build in two gate runs or more: once is the rule doing its job, again is a lesson.
  // A team's own rule can name the company, so only the public analyzers' names leave the repo.
  const hits = [...group(events.filter(e => e.event === 'lint').flatMap(e => e.rules), r => r)].filter(([r, l]) => l.length > 1 && (detail || PUBLIC_RULE.test(r))).sort((a, b) => b[1].length - a[1].length)
  if (hits.length) {
    findings.push({ key: 'lint', title: 'Lint rules keep stopping the build', lines: [
      ...hits.slice(0, 10).map(([r, l]) => `${r} stopped the build in ${l.length} gate runs.`),
      'Tell agents about the mistake before they write code, or drop the rule if it is a false alarm.'] })
  }
  for (const s of features.filter(s => !reported.has(s.feature))) {
    for (const [key, n] of Object.entries(s.retries ?? {}).filter(([, n]) => n > cfg.retryCap)) {
      // The goal is the agent's own words: it leaves the repo only for the repo's own issues.
      const [stage, goal = ''] = key.split(':')
      const named = detail ? { key: `escalation:${stage}:${slug(goal)}`, title: `${stageName(stage)} goal "${goal}" escalated past the retry cap` } : { key: `escalation:${stage}`, title: `A ${stageName(stage)} goal escalated past the retry cap` }
      findings.push({ ...named, lines: [`${n} failed checks against a cap of ${cfg.retryCap}.`] })
    }
    const lane = shapeOf(s)
    const sla = cfg.reviewSlaHours[lane] ?? cfg.reviewSlaHours.full
    for (const [stage, g] of Object.entries(s.gates ?? {})) {
      const hours = g.requestedAt && g.approvedAt ? (Date.parse(g.approvedAt) - Date.parse(g.requestedAt)) / 36e5 : 0
      if (g.auto || hours <= sla) continue
      findings.push({ key: `gate-wait:${lane}:${stage}`, title: `${stageName(stage)} gate (${lane} lane) waited past its deadline`, lines: [`It waited ${hours.toFixed(1)}h for a person against a ${sla}h deadline.`] })
    }
  }
  // Notes: what the agent saw that no log records. "#12: text" names the issue it belongs to.
  for (const note of notes.map(n => n.trim()).filter(Boolean)) {
    const ref = note.match(/^#(\d+)\s*:?\s*/)
    const text = ref ? note.slice(ref[0].length) : note
    findings.push({ key: `note:${slug(text, 120)}`, title: text.split(/(?<=[.!?])\s/)[0].slice(0, 100), lines: [text], ref: ref ? Number(ref[1]) : null })
  }
  return [...new Map(findings.map(f => [f.key, f])).values()]
}

// For each finding: comment on the open issue that has it, else open one. Every finding matches by its marker;
// a note also by the issue it names, then by a title that says the same thing. Structured findings share
// title templates ("Guard x ..."), so only their marker tells two of them apart.
export function planFiling(findings, open) {
  return findings.map(f => {
    const note = f.key.startsWith('note:')
    const issue = open.find(i => markOf(i.body) === f.key) ?? (!note ? null : f.ref ? open.find(i => i.number === f.ref) : open.find(i => similar(i.title, f.title)))
    return issue ? { finding: f, action: 'comment', issue } : { finding: f, action: 'open', seenIn: f.ref ?? null }
  })
}

const version = () => {
  try { return JSON.parse(fs.readFileSync(path.join(PLUGIN, '.claude-plugin', 'plugin.json'), 'utf8')).version } catch { return 'unknown' }
}

// Run the loop and return the lines to print; it never throws on a GitHub failure and never exits.
// here is this checkout's owner/repo (or null): text goes out only when it is also the target.
export function runFeedback(dir, { features = [], notes = [], run = 'a run', dryRun = false, here = null } = {}) {
  const cfg = loadConfig(dir)
  // Sending a repo's friction elsewhere is a person's choice: off until feedbackRepo names a repo, except in
  // the plugin's own repo, which files to itself.
  const target = cfg.feedbackRepo ?? (here === DEFAULT_FEEDBACK_REPO ? here : '')
  if (process.env.AI_SDLC_FEEDBACK === 'off' || !target) return ['Feedback is off: a person sets "feedbackRepo" in the repo config to file this repo\'s friction (AI_SDLC_FEEDBACK=off also turns it off).']
  const own = here === target
  const since = sinceOf(dir, features)
  const findings = collectFriction(dir, { since, features, notes, detail: own })
  if (!findings.length) {
    if (!dryRun) audit(dir, { event: 'feedback', run, filed: 0, commented: 0, features: features.map(s => s.feature) })
    return [`No friction to report since ${since.slice(0, 16).replace('T', ' ')}.`]
  }
  // A stalled gh is a failed call, never a stalled run.
  const gh = args => spawnSync('gh', args, { cwd: dir, encoding: 'utf8', timeout: 30000 })
  const open = []
  for (let page = 1; page <= 5; page++) {
    const r = gh(['api', `repos/${target}/issues?state=open&per_page=100&page=${page}`])
    let list = null
    try { list = r.status === 0 ? JSON.parse(r.stdout) : null } catch { /* unreadable is the same as a failed read */ }
    // Filing without the open issues would duplicate them, so a failed read files nothing.
    if (!list && page === 1) return [`Feedback: could not read the open issues of ${target}, so nothing was filed (${(r.stderr || '').trim().split('\n')[0]}). Found: ${findings.map(f => f.title).join('; ')}.`]
    open.push(...(list ?? []).filter(i => !i.pull_request))
    if (!list || list.length < 100) break
  }
  const plan = planFiling(findings, open)
  if (dryRun) return plan.map(p => (p.action === 'comment' ? `Would comment on #${p.issue.number}: ${p.finding.title}` : `Would open: ${p.finding.title}`))

  const where = own ? `${run} of ${features.map(s => s.feature).join(', ') || 'this repo'}` : run
  const footer = `_Found by the ai-sdlc feedback loop at the end of ${where} on ${new Date().toISOString().slice(0, 10)}, ai-sdlc ${version()}._`
  const out = []
  const failed = []
  const count = { comment: 0, open: 0 }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sdlc-feedback-'))
  const file = path.join(tmp, 'body.md')
  for (const p of plan) {
    const evidence = p.finding.lines.map(l => `- ${l}`).join('\n')
    let r
    if (p.action === 'comment') {
      fs.writeFileSync(file, `Seen again:\n\n${evidence}\n\n${footer}\n`)
      r = gh(['api', `repos/${target}/issues/${p.issue.number}/comments`, '-F', `body=@${file}`, '--jq', '.html_url'])
    } else {
      fs.writeFileSync(file, `${mark(p.finding.key)}\n**What happened.**\n\n${evidence}\n${p.seenIn ? `\nSeen before in #${p.seenIn}.\n` : ''}\n${footer}\n`)
      const args = ['api', `repos/${target}/issues`, '-f', `title=${p.finding.title}`, '-F', `body=@${file}`]
      // The label is a convenience: a repo that refuses it still gets the issue.
      r = gh([...args, '-f', 'labels[]=feedback', '--jq', '.html_url'])
      if (r.status !== 0) r = gh([...args, '--jq', '.html_url'])
    }
    if (r.status !== 0) { failed.push(p.finding.title); continue }
    count[p.action]++
    out.push(p.action === 'comment' ? `Commented on #${p.issue.number}: ${p.finding.title}` : `Opened ${r.stdout.trim()}: ${p.finding.title}`)
  }
  fs.rmSync(tmp, { recursive: true, force: true })
  if (failed.length) out.push(`Feedback: could not file ${failed.length} finding${failed.length === 1 ? '' : 's'} on ${target}: ${failed.join('; ')}.`)
  // A run with a failed write does not move the window (sinceOf skips it), so the next run files it again.
  audit(dir, { event: 'feedback', run, filed: count.open, commented: count.comment, failed: failed.length, features: features.map(s => s.feature) })
  return out
}
