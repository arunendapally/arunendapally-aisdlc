// Run the app like a user (run-like-a-user): the agent writes the user's steps in specs/<feature>/journey.mjs, and
// "sdlc run" starts the app, takes them, reads console and network errors, and keeps every run in run-log.md.
// Five red runs in a row end the loop: the agent reports what it tried, and goes on once a person has replied.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { SECRET, audit, changedFiles, codeTree, git, hasApp, loadConfig, matches, runtimePath, shapeOf, toolEnv, writeState } from './lib.mjs'
import { addTrigger, sha256 } from './loop.mjs'

const fileOf = (dir, state, cfg, name) => path.join(dir, cfg.specsDir, state.feature, name)
const journeyOf = (dir, state, cfg) => fileOf(dir, state, cfg, 'journey.mjs')
// The log is committed, and an app prints what it likes: keys, passwords in an address, bearer tokens.
const hidden = text => text.replace(/-----BEGIN[^]*?(-----END[^-]*-----|$)/g, '[secret hidden]').replace(new RegExp(SECRET, 'g'), '[secret hidden]')
  .replace(/(:\/\/[^\s:/@]*:)[^\s@/]+@/g, '$1[secret hidden]@').replace(/\b(bearer|basic)\s+[\w.~+/=-]{8,}/gi, '$1 [secret hidden]')
  .replace(/((?:password|passwd|secret|token|api[_-]?key)["']?\s*[=:]\s*["']?)[^\s"'&,]+/gi, '$1[secret hidden]')
const line = text => { const t = hidden(text); return t.length > 400 ? `${t.slice(0, 400)}...` : t }

// The code and the steps a run was made on. The steps live in specs/, which the code's own hash leaves out.
const madeOn = (dir, state, cfg) => sha256(codeTree(dir, cfg) + fs.readFileSync(journeyOf(dir, state, cfg), 'utf8'))

const repliedSince = (dir, at) => {
  const file = runtimePath(dir, 'person-replied')
  return fs.existsSync(file) && Date.parse(fs.readFileSync(file, 'utf8')) > Date.parse(at)
}

const TEMPLATE = `// The steps a user takes to see this change work. "sdlc run <feature>" starts the app, takes them and stops it.
export const app = {
  start: 'npm start',
  url: 'http://localhost:3000',
  // env: { PORT: '3000' }, cwd: 'web', wait: 60 (seconds), browser: false (a service with no page: use api, not page)
  // allow: [{ match: 'answered 422: POST', why: 'the step sends an empty form on purpose' }]
}

// page is Playwright's, api(path, init) is fetch on the app and follows no redirect. Throw when something is not right. Await every step.
export default async ({ page, step, api, url }) => {
  await step('open the page', () => page.goto(url))
  await step('see the heading', () => page.getByRole('heading', { name: 'Cart' }).waitFor())
}
`

// What git sees uncommitted, outside the specs.
const loose = (dir, cfg) => git('status --porcelain --untracked-files=all', dir).split('\n').map(l => l.trim().replace(/^\S+\s+/, '')).filter(f => f && !f.startsWith(`${cfg.specsDir}/`))

// What the review packet says of it, there also when a run came after the packet was built.
export const runSection = run => (run ? ['## Run like a user', '',
  run.skip ? `- NOT RUN: ${run.skip}` : `- ${run.ok ? `Green on try ${run.took}, ${run.steps} steps` : `RED, ${run.tries.length} in a row`}: run-log.md. Judge whether journey.mjs does what a user would.`,
  ...(run.allowed ?? []).map(a => `- Allowed: ${a}`), ''].join('\n') : '')
const save = (dir, state, cfg) => {
  writeState(dir, state)
  const packet = fileOf(dir, state, cfg, 'review-packet.md')
  if (fs.existsSync(packet)) fs.writeFileSync(packet, fs.readFileSync(packet, 'utf8').replace(/(## Run like a user\n[^]*?)?(?=## Look here first)/, () => `${runSection(state.run)}\n`))
}

// Run it once. Returns { ok, text }; writes the log and the state.
export function runJourney(dir, state, said = {}, cfg = loadConfig(dir)) {
  const [fix, skip] = [said.fix, said.skip].map(t => t && hidden(t))
  // A repo can lower it, never raise it.
  const cap = Math.min(cfg.runCap, 5)
  const run = state.run ?? { tries: [] }
  const log = fileOf(dir, state, cfg, 'run-log.md')
  const keep = text => fs.appendFileSync(log, `${fs.existsSync(log) ? '' : `# Runs: ${state.feature}\n\nEach run of the app as a user, written by "sdlc run".\n`}\n${hidden(text)}\n`)
  const now = new Date().toISOString()
  if (skip) {
    // An app that has answered here can run here. One that never did (no database, no key) can still be skipped.
    if (run.up) return { ok: false, text: 'The app has run here, so it can: fix what the last run found, and run again.' }
    keep(`## Not run, ${now}\n\n${skip}`)
    state.run = { tries: [], skip }
    save(dir, state, cfg)
    return { ok: true, text: `Recorded: not run like a user, because ${skip}. Say so under "## Not verified" too.` }
  }
  if (run.tries.length && repliedSince(dir, run.tries.at(-1).at)) run.tries = []
  const tried = () => run.tries.map((t, i) => `${i + 1}. ${t.fix ? `after "${t.fix}": ` : ''}${t.found.join('; ')}`).join('\n')
  const stop = () => `STOP: ${run.tries.length} red runs in a row (cap ${cap}). Report to the person what was tried and what is still wrong, and wait for their reply:\n${tried()}`
  if (run.tries.length >= cap) return { ok: false, text: stop() }
  if (!fs.existsSync(journeyOf(dir, state, cfg))) {
    fs.writeFileSync(journeyOf(dir, state, cfg), TEMPLATE)
    return { ok: false, text: `Started ${cfg.specsDir}/${state.feature}/journey.mjs: write how the app starts and the steps a user takes to see this change work, then run this again. An app that cannot run here: sdlc run ${state.feature} --skip "<why>".` }
  }
  if (run.tries.length && !fix) return { ok: false, text: `The last run was red. Say what you changed since: sdlc run ${state.feature} --fix "<what you changed>"` }

  const before = loose(dir, cfg)
  // Counted before it starts: a run someone stops half way is a try too.
  state.run = { ...run, ok: false, at: now, tries: [...run.tries, { at: now, found: ['the run was stopped before it ended'], ...(fix ? { fix } : {}) }] }
  writeState(dir, state)
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sdlc-run-'))
  const out = path.join(temp, 'result.json')
  const env = toolEnv(dir)
  delete env.NODE_TEST_CONTEXT
  const runner = path.join(path.dirname(fileURLToPath(import.meta.url)), 'journey-runner.mjs')
  const r = spawnSync('node', [runner, dir, journeyOf(dir, state, cfg), path.join(temp, 'last-page.png'), out], { cwd: dir, env, encoding: 'utf8', timeout: 6 * 60000, killSignal: 'SIGKILL' })
  // A step that never yields keeps the runner from ending itself, and from stopping the app.
  const stuck = { steps: [], allowed: [], requests: 0, found: ['a step never ended, so the run was stopped after 6 minutes. The app may still be running: stop it'] }
  const saw = r.error?.code === 'ETIMEDOUT' ? stuck : fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : { blocked: `the runner stopped: ${(r.stderr || r.error?.message || '').trim().slice(-400)}` }
  // Nothing was learned about the app, so it is no try.
  if (saw.blocked) {
    if (run.at || run.skip) state.run = run
    else delete state.run
    writeState(dir, state)
    return { ok: false, text: `Not run: ${line(saw.blocked)}.` }
  }

  const ok = !saw.found.length
  const found = saw.found.map(line)
  const allowed = saw.allowed.map(line)
  // What the app wrote while it ran is part of the code the gate sees next.
  const wrote = loose(dir, cfg).filter(f => !before.includes(f))
  const n = run.tries.length + 1
  const lines = [
    ...saw.steps.map(s => `- ${s.ok ? 'done' : 'FAILED'}: ${s.name}`),
    ...found.map(f => `- ERROR ${f}`),
    ...allowed.map(f => `- allowed ${f}`),
    ...(wrote.length ? [`- the run changed ${wrote.join(', ')} in the repo: ignore it in git, or point the app's data elsewhere`] : []),
    `- ${saw.requests} requests answered`,
    ...(!ok && saw.output ? ['', 'The app printed:', '', ...saw.output.split('\n').map(l => `    ${l}`)] : []),
  ].join('\n')
  keep(`## Run ${ok ? 'green' : 'RED'}, try ${n} of ${cap}, ${now}\n\n${fix ? `Changed since the last run: ${fix}\n\n` : ''}${lines}`)
  run.tries.push({ at: now, found, ...(fix ? { fix } : {}) })
  state.run = { ok, up: Boolean(run.up || saw.up), at: now, on: madeOn(dir, state, cfg), took: n, steps: saw.steps.length, allowed, tries: ok ? [] : run.tries }
  save(dir, state, cfg)
  audit(dir, { event: 'run', feature: state.feature, ok, try: n })
  const shot = saw.shot ? `\nThe page at the end: ${saw.shot}` : ''
  if (ok) return { ok, text: `Run green on try ${n}: ${saw.steps.length} steps, no errors. Kept in ${cfg.specsDir}/${state.feature}/run-log.md.${shot}\n${hidden(lines)}` }
  if (n >= cap) addTrigger(dir, `${state.feature} had ${n} red runs of the app in a row`)
  const next = n >= cap ? stop() : `Fix it, then: sdlc run ${state.feature} --fix "<what you changed>"`
  return { ok, text: `Run RED, try ${n} of ${cap}:\n${hidden(lines)}${shot}\n${next}` }
}

// What Build and Verify ask of it: a green run on this very code, or the reason there is none.
export function runProblems(dir, state, cfg = loadConfig(dir)) {
  const run = state.run
  const none = { problems: [], warnings: [] }
  if (run?.skip) return { problems: [], warnings: [`the app was not run like a user: ${run.skip}`] }
  if (!fs.existsSync(journeyOf(dir, state, cfg))) {
    const isFeature = ['light', 'full'].includes(shapeOf(state))
    const isCode = changedFiles(dir, cfg).some(f => !matches(f.file, cfg.prLineExcludes))
    // Steps that were run and then deleted still count as missing, whatever the lane.
    if (!run && !(isFeature && isCode && hasApp(dir))) return none
    return { problems: [`nobody has run the app like a user yet. Run: sdlc run ${state.feature} (or, when it cannot run here, add --skip "<why>")`], warnings: [] }
  }
  if (run?.ok && run.on === madeOn(dir, state, cfg)) return none
  const why = !run ? 'the steps in journey.mjs were never run' : run.ok ? 'the code or the steps changed since the app was last run' : `the last run of the app was red (${run.tries.length} in a row)`
  return { problems: [`${why}. Run: sdlc run ${state.feature}`], warnings: [] }
}
