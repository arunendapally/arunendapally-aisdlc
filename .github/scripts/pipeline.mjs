// The pipeline (ADR-0012): merges PRs whose checks are all green, oldest first, and publishes a new version.
//   node .github/scripts/pipeline.mjs merge | publish
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { agentRegressions } from '../../evals/agents.mjs'

// Every one of these must have run and passed; any other check on the commit must not have failed.
export const EXPECTED = ['tests-and-golden-evals', 'pr-body', 'pr-size', 'secrets', 'dependencies']
// What decides how agents and this pipeline are checked, and the code it runs: a person merges a change to these.
const HELD = /^(\.github\/|\.ai-sdlc\/|\.claude\/|evals\/[^/]+$|package\.json$)/

// Whether to merge one open PR. tell is a comment for whoever owns the branch.
export function decide({ pr, repo, runs, files, behindBy }) {
  if (pr.draft || pr.head.repo?.full_name !== repo) return { why: 'a draft or a fork' }
  // The PR body check runs again on every edit: only the newest run of a name counts. A review skips some
  // checks on the same commit, and a skipped run never stands in for a real one.
  const latest = new Map(runs.filter(r => r.conclusion !== 'skipped').sort((a, b) => a.id - b.id).map(r => [r.name, r.conclusion]))
  const open = [...new Set([...EXPECTED, ...latest.keys()])].filter(n => !['success', 'neutral'].includes(latest.get(n)))
  if (open.length) return { why: `not green: ${open.join(', ')}` }
  const held = files.find(f => HELD.test(f))
  if (held) return { why: `changes ${held}`, tell: `This PR is green, but it changes ${held}, part of how agents and the pipeline are checked. A person merges it.` }
  // GitHub starts no checks for a push made with its own token, so the branch's owner brings it up to date.
  if (behindBy > 0) return { why: 'behind main', tell: 'This PR is green and next in line, but main has moved. Merge main into the branch and push: it merges by itself once the checks pass again.' }
  return { merge: true, why: 'all checks green' }
}

// The issues a PR's text says it closes, by GitHub's own keywords. Comments and quoted code do not count.
export const closes = body => [...new Set([...(body ?? '').replace(/<!--[^]*?-->|```[^]*?```|`[^`]*`/g, '').matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):? +#(\d+)\b/gi)].map(m => m[1]))]

// Why a version may not be published, or null. evals is the agent eval run recorded for it.
export function releaseProblem({ tag, notes, evals, baseline }) {
  if (!notes) return `docs/releases/${tag}.md is missing`
  if (!evals) return `evals/agent-runs/${tag}.json is missing: in a Claude Code session run "node evals/agents.mjs --json" and save its output there`
  const missing = baseline.filter(b => b.passed && !evals.some(r => r.name === b.name))
  const lost = [...agentRegressions(evals, baseline), ...missing].map(r => r.name)
  return lost.length ? `agent evals that passed before now fail or did not run: ${lost.join(', ')}` : null
}

const { GITHUB_TOKEN, GITHUB_REPOSITORY: REPO, GITHUB_API_URL } = process.env
async function api(route, { method = 'GET', body, allow = [] } = {}) {
  const res = await fetch(`${GITHUB_API_URL}/repos/${REPO}/${route}`, { method, body: body && JSON.stringify(body),
    headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json' } })
  const json = res.status === 204 ? {} : await res.json()
  if (!res.ok && !allow.includes(res.status)) throw new Error(`${method} ${route}: ${res.status} ${json.message}`)
  return { status: res.status, json }
}
async function all(route, pick = j => j) {
  const items = []
  for (let page = 1; ; page++) {
    const batch = pick((await api(`${route}?per_page=100&page=${page}`)).json)
    items.push(...batch)
    if (batch.length < 100) return items
  }
}

// Only if no commit came after the one that merged.
async function deleteBranch(ref, sha) {
  if ((await api(`git/ref/heads/${ref}`)).json.object.sha === sha) await api(`git/refs/heads/${ref}`, { method: 'DELETE' })
}

async function merge() {
  let next = true
  const prs = await all('pulls')
  for (const { number, base } of prs.sort((a, b) => a.number - b.number)) {
    if (base.ref !== 'main') continue
    const pr = (await api(`pulls/${number}`)).json
    const { sha, ref } = pr.head
    const { merge, why, tell } = decide({ pr, repo: REPO,
      runs: await all(`commits/${sha}/check-runs`, j => j.check_runs),
      files: (await all(`pulls/${number}/files`)).flatMap(f => [f.filename, f.previous_filename ?? '']),
      behindBy: (await api(`compare/main...${sha}`, { allow: [404] })).json.behind_by })
    console.log(`#${number}: ${merge ? 'merge' : 'leave'}, ${why}`)
    if (merge) {
      // The commit that was judged is the only one that merges, and GitHub's own rules have the last word.
      const r = await api(`pulls/${number}/merge`, { method: 'PUT', body: { sha, merge_method: 'squash' }, allow: [405, 409] })
      if (r.status !== 200) { console.log(`#${number}: GitHub refused: ${r.json.message}`); continue }
      // GitHub does neither of these after a merge made with this token. A failure never holds up the next merge.
      for (const n of closes(pr.body).filter(n => !prs.some(p => p.number === Number(n)))) await api(`issues/${n}`, { method: 'PATCH', body: { state: 'closed' } }).catch(e => console.log(`#${number}: issue ${n} not closed: ${e.message}`))
      // A branch another open PR builds on stays.
      if (!prs.some(p => p.base.ref === ref)) await deleteBranch(ref, sha).catch(e => console.log(`#${number}: branch kept: ${e.message}`))
    } else if (tell && (next || why !== 'behind main')) {
      const mark = `<!-- pipeline ${sha} -->`
      const said = (await all(`issues/${number}/comments`)).find(c => c.body.includes(mark))
      // Only the first in line catches up, as each merge puts the others behind again. After an hour with no
      // push it loses its place.
      if (why === 'behind main') next = !!said && Date.now() - Date.parse(said.created_at) > 36e5
      if (!said) await api(`issues/${number}/comments`, { method: 'POST', body: { body: `${tell}\n\n${mark}` } })
    }
  }
}

async function publish() {
  const read = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : '')
  const tag = `v${JSON.parse(read('.claude-plugin/plugin.json')).version}`
  if ((await api(`releases/tags/${tag}`, { allow: [404] })).status === 200) return console.log(`${tag} is already published.`)
  const notes = read(`docs/releases/${tag}.md`)
  const problem = releaseProblem({ tag, notes, evals: JSON.parse(read(`evals/agent-runs/${tag}.json`) || 'null'), baseline: JSON.parse(read('evals/agents-baseline.json')) })
  if (problem) throw new Error(`${tag} is not published: ${problem}`)
  const [title, ...body] = notes.split('\n')
  await api('releases', { method: 'POST', body: { tag_name: tag, target_commitish: 'main', name: title.replace(/^# /, ''), body: body.join('\n').trim() } })
  console.log(`Published ${tag}.`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await { merge, publish }[process.argv[2]]()
