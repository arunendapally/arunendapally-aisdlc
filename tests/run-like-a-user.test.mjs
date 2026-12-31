// run-like-a-user: "sdlc run" starts the app, takes the user's steps, reads its errors, and stops it again.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { hasApp } from '../scripts/lib.mjs'
import { makeRepo, plugin, READY_FEATURE } from './helpers.mjs'

const freePort = () => new Promise(done => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)) }) })

const PRD = '## Intent\n\nSave an item.\n\n## Requirements\n\n- R1. (must) Save an item.\n\n## Out of scope\n\n- Sharing a list.\n'
const server = (body = '<h1>Cart</h1>') => `require('node:http').createServer((q, s) => {
  if (q.url === '/broken') { s.statusCode = 500; return s.end('no') }
  s.setHeader('content-type', 'text/html'); s.end(${JSON.stringify(`<!doctype html><link rel="icon" href="data:,">${body}`)})
}).listen(process.env.PORT, '127.0.0.1')\n`

async function atBuild({ steps = "await step('open', () => api('/'))", body, allow = '[]' } = {}) {
  const r = makeRepo()
  const port = await freePort()
  r.config({ gateOwners: {}, gateCommand: 'node -e "console.log(\'# pass 1\')"' })
  r.put('package.json', '{ "scripts": { "start": "node app.cjs" } }')
  r.git('add', '-A')
  r.git('commit', '-qm', 'the shop')
  r.git('branch', '-f', 'main')
  r.sdlc('init', 'demo')
  r.put('specs/demo/prd.md', PRD)
  r.put('specs/demo/acceptance.feature', READY_FEATURE)
  r.sdlc('request', 'demo')
  r.put('specs/demo/tasks.md', '## Approach\n\nOne list beside the cart.\n')
  r.put('app.cjs', server(body))
  const journey = s => r.put('specs/demo/journey.mjs', `export const app = { start: 'npm start', url: 'http://127.0.0.1:${port}', wait: 20, env: { PORT: '${port}' }, browser: false, allow: ${allow} }
export default async ({ page, step, api, url }) => { ${s} }\n`)
  journey(steps)
  return { ...r, port, packet: () => fs.readFileSync(path.join(r.repo, 'specs/demo/review-packet.md'), 'utf8'), journey, log: () => fs.readFileSync(path.join(r.repo, 'specs/demo/run-log.md'), 'utf8') }
}
const isUp = port => fetch(`http://127.0.0.1:${port}`).then(() => true, () => false)

test('AC-1: the app is started, used and stopped again', async () => {
  const r = await atBuild({ steps: "await step('open the cart', async () => { if (!(await (await api('/')).text()).includes('Cart')) throw new Error('no cart') })" })
  const { status, out } = r.sdlc('run', 'demo')
  assert.equal(status, 0, out)
  assert.match(out, /Run green on try 1: 1 steps/)
  assert.match(out, /done: open the cart/)
  assert.equal(await isUp(r.port), false)
})

test('AC-2: an error makes the run red, and one the steps expect does not', async () => {
  const steps = "await step('break it', () => api('/broken'))"
  assert.match((await atBuild({ steps })).sdlc('run', 'demo').out, /Run RED, try 1 of 5:[^]*ERROR answered 500: GET/)
  const r = await atBuild({ steps, allow: "[{ match: 'answered 500: GET', why: 'the shop is closed' }]" })
  const { status, out } = r.sdlc('run', 'demo')
  assert.equal(status, 0, out)
  assert.match(out, /allowed answered 500: .*the shop is closed/)
  r.sdlc('review', 'demo')
  assert.match(r.packet(), /- Allowed: answered 500: .*the shop is closed/, 'the reviewer judges what was allowed')
})

test('AC-3: the log holds each run, what went wrong and what was changed after it', async () => {
  const r = await atBuild({ steps: "await step('open', () => api('/broken'))" })
  r.sdlc('run', 'demo')
  r.journey("await step('open', () => api('/'))")
  assert.match(r.sdlc('run', 'demo').out, /Say what you changed/)
  assert.equal(r.sdlc('run', 'demo', '--fix', 'open the right page').status, 0)
  assert.match(r.log(), /Run RED, try 1 of 5[^]*answered 500[^]*Run green, try 2 of 5[^]*Changed since the last run: open the right page/)
})

test('AC-3: what an app prints is kept without its secrets', async () => {
  const r = await atBuild()
  const secret = ['hunter2', 'and-more'].join('-')
  r.put('app.cjs', `console.log('db postgres://shop:${secret}@db/shop'); console.log('Authorization: Bearer ${secret}'); console.log('password=${secret}'); process.exit(1)\n`)
  const { out } = r.sdlc('run', 'demo')
  assert.match(r.log(), /postgres:\/\/shop:\[secret hidden\]@db/)
  assert.ok(![r.log(), out, JSON.stringify(r.state('demo'))].join().includes(secret))
})

test('AC-4: a run stopped half way is a try too', async () => {
  const r = await atBuild({ steps: "await step('wait', () => new Promise(done => setTimeout(done, 5000)))" })
  const p = spawn('node', [path.join(plugin, 'scripts/sdlc.mjs'), 'run', 'demo'], { cwd: r.repo, stdio: 'ignore' })
  while (!await isUp(r.port)) await new Promise(done => setTimeout(done, 100))
  p.kill('SIGKILL')
  assert.match(r.state('demo').run.tries[0].found[0], /stopped before it ended/)
  while (await isUp(r.port)) await new Promise(done => setTimeout(done, 200))
})

test('AC-4: five red runs in a row end the loop until a person replies', async () => {
  const r = await atBuild({ steps: "await step('open', () => api('/broken'))" })
  r.sdlc('run', 'demo')
  for (const n of [2, 3, 4]) assert.match(r.sdlc('run', 'demo', '--fix', `idea ${n}`).out, new RegExp(`try ${n} of 5`))
  assert.match(r.sdlc('run', 'demo', '--fix', 'idea 5').out, /STOP: 5 red runs/)
  const { status, out } = r.sdlc('run', 'demo', '--fix', 'idea 6')
  assert.equal(status, 1)
  assert.match(out, /STOP: 5 red runs in a row[^]*1\. answered 500[^]*5\. after "idea 5"/)
  assert.doesNotMatch(r.log(), /idea 6/, 'the app was not started again')
  r.say('<relay from="coordinator"><note>carry on</note></relay>')
  r.say('<task-notification>a build ended</task-notification>')
  assert.match(r.sdlc('run', 'demo', '--fix', 'idea 6').out, /STOP/)
  r.say('try the other port')
  assert.match(r.sdlc('run', 'demo').out, /try 1 of 5/)
})

test('AC-5: Build waits for a green run on this code, or a written reason', async () => {
  const r = await atBuild()
  r.git('add', '-A')
  r.git('commit', '-qm', 'the page')
  r.sdlc('gate', 'demo')
  const refused = why => { const { status, out } = r.sdlc('request', 'demo'); assert.equal(status, 1, out); assert.match(out, why) }
  const steps = fs.readFileSync(path.join(r.repo, 'specs/demo/journey.mjs'), 'utf8')
  fs.rmSync(path.join(r.repo, 'specs/demo/journey.mjs'))
  refused(/nobody has run the app like a user/)
  r.put('specs/demo/journey.mjs', steps.replace("'/'", "'/broken'"))
  refused(/never run/)
  r.sdlc('run', 'demo')
  refused(/last run of the app was red \(1 in a row\)/)
  assert.match(r.sdlc('run', 'demo', '--skip', 'too hard').out, /The app has run here/)
  r.put('specs/demo/journey.mjs', steps)
  r.sdlc('run', 'demo', '--fix', 'the right page')
  r.put('app.cjs', server('<h1>Basket</h1>'))
  r.git('commit', '-qam', 'rename')
  r.sdlc('gate', 'demo')
  refused(/changed since the app was last run/)
  assert.equal(r.sdlc('run', 'demo').status, 0)
  assert.match(r.sdlc('run', 'demo', '--skip', 'too slow').out, /The app has run here/, 'a green run is no way to skip the next')
  assert.match(r.sdlc('request', 'demo').out, /now at Verify/)
  r.sdlc('review', 'demo')
  assert.match(r.packet(), /## Run like a user\n\n- Green on try 1, 1 steps/)
})

test('AC-5: a written reason lets Build pass, and the reviewer sees it', async () => {
  const r = await atBuild()
  r.put('app.cjs', "throw new Error('no bank')\n")
  r.git('add', '-A')
  r.git('commit', '-qm', 'the page')
  r.sdlc('gate', 'demo')
  assert.match(r.sdlc('run', 'demo', '--skip').out, /Say it in words/)
  assert.match(r.sdlc('run', 'demo').out, /stopped at start/)
  assert.equal(r.sdlc('run', 'demo', '--skip', 'it needs the bank test service').status, 0, 'an app that never answered here can be skipped')
  assert.match(r.sdlc('request', 'demo').out, /WARNING: the app was not run like a user: it needs the bank[^]*now at Verify/)
  r.sdlc('review', 'demo')
  assert.match(r.packet(), /NOT RUN: it needs the bank test service/)
  r.put('app.cjs', server())
  r.sdlc('run', 'demo')
  assert.match(r.packet(), /Green on try 1/, 'the packet follows a run made after it')
  assert.doesNotMatch(r.packet(), /NOT RUN/)
})

test('AC-5: an app that writes a file in the repo as it starts can still pass, and the file is named', async () => {
  const r = await atBuild()
  r.put('app.cjs', `require('node:fs').writeFileSync('data.json', String(Date.now()))\n${server()}`)
  assert.match(r.sdlc('run', 'demo').out, /the run changed data\.json in the repo/, 'and not the plugin\'s own state')
  r.git('add', '-A')
  r.git('commit', '-qm', 'the page')
  r.sdlc('gate', 'demo')
  assert.match(r.sdlc('request', 'demo').out, /now at Verify/)
})

test('AC-5: which repos hold an app that starts', () => {
  const has = (file, text) => { const r = makeRepo(); r.put(file, text); return hasApp(r.repo) }
  assert.equal(has('apps/web/package.json', '{ "scripts": { "dev": "next dev" } }'), true)
  assert.equal(has('manage.py', ''), true)
  assert.equal(has('requirements.txt', 'fastapi==0.115\n'), true)
  assert.equal(has('src/Shop/Shop.csproj', '<Project Sdk="Microsoft.NET.Sdk.Web">'), true)
  assert.equal(has('package.json', '{ "scripts": { "dev": "tsc --watch", "test": "node --test" } }'), false)
  assert.equal(has('examples/demo/package.json', '{ "scripts": { "start": "node ." } }'), false)
})

test('AC-5: the steps to the PR name the run only where an app starts', () => {
  const r = makeRepo()
  assert.doesNotMatch(r.sdlc('init', 'demo').out, /sdlc run/)
  r.put('package.json', '{ "scripts": { "start": "node app.cjs" } }')
  assert.match(r.sdlc('init', 'more').out, /sdlc run more/)
})

test('AC-6: a deployed app or one already running is refused, and is no try', async () => {
  const r = await atBuild()
  const busy = net.createServer(s => s.on('error', () => {}).end('HTTP/1.1 200 OK\r\ncontent-length: 0\r\n\r\n')).listen(r.port, '127.0.0.1')
  await new Promise(done => busy.once('listening', done))
  // The CLI is run in the background: this process has to answer it.
  const out = await new Promise(done => { let t = ''; const p = spawn('node', [path.join(plugin, 'scripts/sdlc.mjs'), 'run', 'demo'], { cwd: r.repo }); p.stderr.on('data', d => { t += d }); p.on('close', () => done(t)) })
  busy.close()
  assert.match(out, /Not run: something already answers/)
  const file = 'specs/demo/journey.mjs'
  r.put(file, fs.readFileSync(path.join(r.repo, file), 'utf8').replace(/http:\/\/127[^']*/, 'https://shop.example.com'))
  assert.match(r.sdlc('run', 'demo').out, /Not run: shop\.example\.com is not this machine/)
  assert.equal(r.state('demo').run, undefined)
})
