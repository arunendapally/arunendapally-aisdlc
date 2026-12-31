// app-runner: one run of an app as a user would use it. The runner starts the app, takes the steps, writes what it
// saw as JSON, and leaves nothing running, whatever the steps do.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { plugin } from './helpers.mjs'

const listen = (server, port = 0) => new Promise(done => server.listen(port, '127.0.0.1', () => done(server.address().port)))
const freePort = async () => { const s = net.createServer(); const port = await listen(s); await new Promise(done => s.close(done)); return port }
const isUp = port => new Promise(done => { const s = net.connect(port, '127.0.0.1').once('connect', () => { s.destroy(); done(true) }).once('error', () => done(false)) })
// CI's image may hold no browser: what needs none is tested over HTTP.
const noBrowser = (() => { try { return !fs.existsSync(createRequire(import.meta.url)('playwright').chromium.executablePath()) } catch { return true } })() && 'no browser on this machine'

const APP = body => `require('node:http').createServer((q, s) => {
  if (q.url === '/broken') { s.statusCode = 500; return s.end('no') }
  if (q.url === '/moved') { s.writeHead(307, { location: 'http://shop.example.com/' }); return s.end() }
  if (q.url === '/away') { s.writeHead(302, { location: 'http://shop.example.com/' }); return s.end() }
  s.setHeader('content-type', 'text/html'); s.end(${JSON.stringify(`<!doctype html><link rel="icon" href="data:,">${body}`)})
}).listen(process.env.PORT, '127.0.0.1')\n`

async function run(steps, { browser = false, body = '<h1>Cart</h1>', app = APP(body), start = 'node app.cjs', allow = '[]', url, busy } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'app-runner-'))
  const port = busy ?? await freePort()
  fs.writeFileSync(path.join(dir, 'app.cjs'), app)
  fs.writeFileSync(path.join(dir, 'journey.mjs'), `export const app = { start: ${JSON.stringify(start)}, url: '${url ?? `http://127.0.0.1:${port}`}', wait: 20, env: { PORT: '${port}' }, browser: ${browser}, allow: ${allow} }
export default async ({ page, step, api, url }) => { ${steps} }\n`)
  const out = path.join(dir, 'result.json')
  await new Promise(done => { spawn('node', [path.join(plugin, 'scripts/journey-runner.mjs'), dir, path.join(dir, 'journey.mjs'), path.join(dir, 'page.png'), out], { stdio: 'inherit' }).on('close', done) })
  const saw = JSON.parse(fs.readFileSync(out, 'utf8'))
  if (!busy) assert.equal(await isUp(port), false, 'the app was left running')
  return { ...saw, said: saw.found.join('\n') }
}
const OPEN = "await step('open', () => page.goto(url));"
const GET = "await step('open', () => api('/'));"

test('AC-1: the app is started, used and stopped again', async () => {
  const saw = await run("await step('open the cart', async () => { if (!(await (await api('/')).text()).includes('Cart')) throw new Error('no cart') })", { start: 'npm --version && node app.cjs' })
  assert.deepEqual([saw.steps, saw.found, saw.requests], [[{ name: 'open the cart', ok: true }], [], 1])
})

for (const [what, wanted, steps, options] of [
  ['a console error', /^console error: cart is broken/, OPEN, { body: '<script>console.error("cart is broken")</script>' }],
  ['an uncaught error', /^uncaught error: .*items/, OPEN, { body: '<script>null.items</script>' }],
  ['a request answered with 500, said once', /^answered 500: GET \S+\/broken$/, OPEN, { body: '<script>fetch("/broken")</script>' }],
  ['a step that finds nothing', /^step failed: save: /, `${OPEN} await step('save', () => page.getByText('Save').click({ timeout: 500 }))`],
  ['an error in a second tab', /^answered 500: GET \S+\/broken$/, `${OPEN} await step('tab', async () => (await page.context().newPage()).goto(url + 'broken'))`],
  ['an error in a second user\'s window', /^answered 500/, `${OPEN} await step('other', async () => (await (await page.context().browser().newContext()).newPage()).goto(url + 'broken'))`],
  ['a page that sends something to another machine', /^refused: POST http:\/\/shop\.example\.com/, OPEN, { body: '<script>fetch("http://shop.example.com/", { method: "POST", mode: "no-cors" }).catch(() => {})</script>' }],
  ['a page whose sending is redirected to another machine', /left this machine: POST http:\/\/shop\.example\.com/, OPEN, { body: '<script>fetch("/moved", { method: "POST" }).catch(() => {})</script>' }],
  ['a redirect to another machine', /left this machine: GET http:\/\/shop\.example\.com/, "await step('go', () => page.goto(url + 'away').catch(() => {}))"],
]) {
  test(`AC-2: in a browser, ${what} is found`, { skip: noBrowser }, async () => assert.match((await run(steps, { browser: true, ...options })).said, wanted))
}

test('AC-2: a frame from another machine is read, not refused', { skip: noBrowser }, async () => {
  const { said } = await run(OPEN, { browser: true, body: '<iframe src="http://shop.example.com/map"></iframe>' })
  assert.doesNotMatch(said, /refused|left this machine/)
})

test('AC-2: a page with no error finds nothing, and its last state is kept', { skip: noBrowser }, async () => {
  const saw = await run(`${OPEN} await step('see it', () => page.getByRole('heading', { name: 'Cart' }).waitFor())`, { browser: true })
  assert.deepEqual(saw.found, [])
  assert.ok(fs.existsSync(saw.shot))
})

for (const [what, wanted, steps, options] of [
  ['an app that stops at start', /^the app stopped at start \(exit 1\)/, GET, { app: "throw new Error('no DATA_FILE')\n" }],
  ['an error answer', /^answered 500: GET/, "await step('break it', () => api('/broken'))"],
  ['steps that do nothing', /took no step/, ''],
  ['a step whose error is caught', /^step failed: save: /, `${GET} await step('save', () => { throw new Error('no') }).catch(() => {})`],
  ['a step nobody awaited', /^step failed: a promise nobody awaited: no/, `${GET} step('save', async () => { await api('/'); throw new Error('no') }); await new Promise(r => setTimeout(r, 3000))`],
  ['steps that end the run', /the steps ended the run themselves/, `${GET} process.exit(0)`],
  ['steps that end the run while it closes', /a promise nobody awaited: no/, `${GET} Promise.reject(new Error('no')); await new Promise(r => setTimeout(r, 20)); process.exit(0)`],
  ['an error that is no Error', /^step failed: outside a step: bad/, `${GET} throw 'bad'`],
  ['a plain fetch to another machine', /refused: http:\/\/shop\.example\.com/, "await step('open', () => fetch('http://shop.example.com/', { method: 'DELETE' }))"],
  ['steps sent to another machine', /^step failed: open: refused: http:\/\/shop\.example\.com/, "await step('open', () => api('http://shop.example.com/', { method: 'DELETE' }))"],
]) {
  test(`AC-2: ${what} is found`, async () => assert.match((await run(steps, options)).said, wanted))
}

test('AC-2: what the app printed is kept, for an app that stops at start', async () => {
  assert.match((await run(GET, { app: "throw new Error('no DATA_FILE')\n" })).output, /no DATA_FILE/)
})

test('AC-2: an error the steps expect is kept apart with its reason', async () => {
  const saw = await run("await step('break it', () => api('/broken'))", { allow: "[{ match: 'answered 500: GET', why: 'the shop is closed' }]" })
  assert.deepEqual(saw.found, [])
  assert.match(saw.allowed[0], /answered 500: .*the shop is closed/)
})

test('AC-3: a deployed app, or a port already taken, is refused before anything starts', async () => {
  assert.match((await run(GET, { url: 'https://shop.example.com' })).blocked, /shop\.example\.com is not this machine/)
  // An old app that is slow to answer still holds the port.
  const old = net.createServer(s => s.on('error', () => {}))
  const busy = await listen(old)
  const saw = await run(GET, { busy })
  old.close()
  assert.match(saw.blocked, /something already answers/)
  assert.deepEqual(saw.steps, [])
})
