// One run of the app, as a user would use it (run-like-a-user). A process of its own, started by journey.mjs, so
// the app and the browser are stopped whatever happens. It writes what it saw as JSON and judges nothing else.
// node journey-runner.mjs <repo> <journey file> <screenshot> <result file>
import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import { createRequire } from 'node:module'
import { spawn, spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const [dir, file, shot, resultFile] = process.argv.slice(2)
const LIMIT = 5 * 60000
const LOCAL = ['localhost', '127.0.0.1', '[::1]']
const pause = ms => new Promise(r => setTimeout(r, ms))
const result = { steps: [], found: [], allowed: [], requests: 0 }
let app, browser, url, ended, written
let allow = []
let output = ''

const see = text => {
  const line = text.replace(/\u001b\[\d+m/g, '').replace(/\s+/g, ' ')
  const ok = allow.find(a => line.includes(a.match))
  const list = ok ? result.allowed : result.found
  const entry = ok ? `${line} (expected: ${ok.why})` : line
  if (!list.includes(entry)) list.push(entry)
}
// Whether anything holds the app's port, however slowly it answers.
const isListening = () => new Promise(done => {
  const s = net.connect({ port: Number(url.port) || (url.protocol === 'https:' ? 443 : 80), host: url.hostname.replace(/[[\]]/g, '') })
  s.once('connect', () => { s.destroy(); done(true) }).once('error', () => done(false))
})
const isRunning = () => app && app.exitCode === null && app.signalCode === null
// npm start is a shell that starts the app, so the whole group is stopped, not only its first process.
const signal = name => {
  if (process.platform === 'win32') return spawnSync('taskkill', ['/pid', String(app.pid), '/T', '/F'])
  try { process.kill(-app.pid, name) } catch { /* already gone */ }
}
const report = () => {
  written = true
  fs.writeFileSync(resultFile, JSON.stringify({ ...result, output: output.trim().split('\n').slice(-20).join('\n') }))
}
const finish = async blocked => {
  if (ended) return
  ended = true
  await Promise.race([browser?.close().catch(() => {}), pause(5000)])
  if (app) {
    signal('SIGTERM')
    for (let i = 0; i < 30 && await isListening(); i++) await pause(100)
    signal('SIGKILL')
    await pause(100)
    if (await isListening()) see(`the app still runs on ${url.origin} after it was stopped: start it in the foreground, and stop this one`)
  }
  result.blocked = blocked
  report()
  process.exit(0)
}
// The steps run in this process, so whatever they do to it ends as a red run with the app stopped, never as no run.
process.on('exit', () => {
  if (written) return
  see('the steps ended the run themselves')
  if (app) signal('SIGKILL')
  report()
})
for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, err => { see(`step failed: a promise nobody awaited: ${err?.message ?? err}`); finish() })
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { see(`the run was stopped (${s})`); finish() })
setTimeout(() => { see(`the run took over ${LIMIT / 60000} minutes and was stopped`); finish() }, LIMIT).unref()

class Blocked extends Error {}
// The product's own Playwright first, then the machine's. The plugin ships none. A product can pin a version whose
// browser is not here, so each one is tried, then the Chrome or Edge a developer's machine has.
const openBrowser = async cwd => {
  let why = 'Playwright is not installed in the product or on this machine'
  const globalRoot = spawnSync('npm', ['root', '-g'], { encoding: 'utf8', shell: process.platform === 'win32' }).stdout?.trim() || dir
  for (const from of [cwd, dir, globalRoot]) for (const name of ['playwright', '@playwright/test', 'playwright-core']) {
    let chromium
    try { chromium = createRequire(path.join(from, 'x.js'))(name).chromium } catch { continue }
    for (const options of [{}, { channel: 'chrome' }, { channel: 'msedge' }]) {
      try { return await chromium.launch(options) } catch (e) { why = `no browser starts: ${e.message.split('\n')[0]}` }
    }
  }
  throw new Blocked(`${why}. Add it to the product (npm i -D playwright, npx playwright install chromium), or set browser: false for a service with no page`)
}

const answered = (method, where, status) => { result.requests++; if (status >= 400) see(`answered ${status}: ${method} ${where}`) }
const isHere = where => LOCAL.includes(new URL(where, url).hostname)
// Never a deployed app: the steps sign in, write and delete as a user would. A plain fetch in a step is held to it too.
const send = globalThis.fetch
globalThis.fetch = async (where, init) => {
  const to = where.url ?? where
  if (!isHere(to)) throw new Error(`refused: ${to} is not on this machine`)
  return send(where.url ? where : new URL(where, url), { ...init, redirect: 'manual' })
}
// Reading a font, a script or a frame (a map, a video) from elsewhere is fine. Going there or sending something is not.
const leaves = r => {
  if (isHere(r.url())) return false
  if (!['GET', 'HEAD', 'OPTIONS'].includes(r.method())) return true
  try { return r.isNavigationRequest() && !r.frame().parentFrame() } catch { return r.isNavigationRequest() }
}

// Every page of the browser is read, also a second tab, a popup or a second user's window.
const watch = async context => {
  context.setDefaultTimeout(10000)
  // The browser logs each failed request too: the listeners below already say it, with its method and address.
  context.on('console', m => m.type() === 'error' && !m.text().startsWith('Failed to load resource:') && see(`console error: ${m.text()} (${m.location().url})`))
  context.on('weberror', e => see(`uncaught error: ${e.error().message}`))
  context.on('response', r => answered(r.request().method(), r.url(), r.status()))
  // A request the page itself gives up when it moves on is not a failure.
  context.on('requestfailed', r => r.failure()?.errorText !== 'net::ERR_ABORTED' && see(`request failed: ${r.method()} ${r.url()} (${r.failure()?.errorText})`))
  // A redirect reaches no route below: it cannot be stopped, so it makes the run red.
  context.on('request', r => /^http/.test(r.url()) && r.redirectedFrom() && leaves(r) && see(`left this machine: ${r.method()} ${r.url()}`))
  await context.route(u => !isHere(u), r => {
    const q = r.request()
    if (!leaves(q)) return r.continue()
    see(`refused: ${q.method()} ${q.url()} is not on this machine`)
    return r.abort('aborted')
  })
  // Its answers reach none of the listeners above.
  context.request.fetch = () => { throw new Error('use api(path, init) in place of page.request') }
  return context
}

const main = async () => {
  const journey = await import(pathToFileURL(file)).catch(e => { throw new Blocked(`the journey could not be read: ${e.message}`) })
  const { start, wait = 60, cwd = '.', env = {} } = journey.app ?? {}
  allow = journey.app?.allow ?? []
  if (!start || !journey.app.url || typeof journey.default !== 'function') throw new Blocked('the journey needs "export const app = { start, url }" and a default function that takes the steps')
  if (allow.some(a => !a.match || !a.why)) throw new Blocked('each entry in app.allow needs "match", a part of the error, and "why"')
  url = new URL(journey.app.url)
  if (!LOCAL.includes(url.hostname)) throw new Blocked(`${url.hostname} is not this machine: only an app started here is run`)
  // An app left running holds older code, so what it shows proves nothing about this one.
  if (await isListening()) throw new Blocked(`something already answers on ${url.origin}: stop it, or give the app another port in app.env and app.url`)

  const at = path.resolve(dir, cwd)
  let page
  if (journey.app.browser !== false) {
    browser = await openBrowser(at)
    const open = browser.newContext.bind(browser)
    browser.newContext = async options => watch(await open(options))
    page = await (await browser.newContext()).newPage()
  }
  app = spawn(start, { cwd: at, env: { ...process.env, ...env }, shell: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] })
  for (const s of [app.stdout, app.stderr]) s.on('data', d => { output = (output + d).slice(-20000) })
  const until = Date.now() + wait * 1000
  while (!result.up && isRunning() && Date.now() < until) result.up = await isListening() || await pause(200)
  if (!result.up || !isRunning()) return see(isRunning() ? `the app did not answer on ${url.origin} in ${wait} seconds` : `the app stopped at start (exit ${app.exitCode ?? app.signalCode})`)
  // A development server builds on its first request: that wait is not the first step's.
  await fetch(url, { signal: AbortSignal.timeout(60000) }).catch(() => {})

  const api = async (where, init = {}) => {
    const r = await fetch(where, init)
    answered(init.method ?? 'GET', r.url, r.status)
    return r
  }
  const step = async (name, act) => {
    const entry = { name, ok: false }
    result.steps.push(entry)
    await act()
    entry.ok = true
  }
  const error = await Promise.resolve({ page, step, api, url: url.href }).then(journey.default).then(() => undefined, e => `${e?.message ?? e}`)
  // What the last click set off still counts.
  await page?.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
  await pause(1000)
  const failed = result.steps.find(s => !s.ok)?.name
  if (error || failed) see(`step failed: ${failed ?? 'outside a step'}: ${error ?? 'it did not finish, or its error was caught'}`)
  if (!isRunning()) see(`the app stopped during the run (exit ${app.exitCode ?? app.signalCode})`)
  if (!result.steps.length || !result.requests) see('the journey took no step in the app, so it shows nothing')
  if (page) result.shot = await page.screenshot({ path: shot }).then(() => shot, () => undefined)
}

main().then(() => finish(), e => finish(e instanceof Blocked ? e.message : `the run broke: ${e?.message ?? e}`))
