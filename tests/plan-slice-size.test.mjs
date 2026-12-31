// plan-slice-size (issue #182): a slice of a roadmap is one agent's work. One with no done-check, or
// more files than fit in about half a context, is sent back when someone starts it, before anything is created.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo } from './helpers.mjs'

const line = (slug, { files = '`src/save.mjs`', done = `\`node --test tests/${slug}.test.mjs\` passes`, live = 'compatible', horizon = 'now', status = 'planned' } = {}) =>
  `- ${slug}: a shopper keeps items. Horizon: ${horizon}. Kind: slice.${files ? ` Files: ${files}.` : ''}${done ? ` Done when: ${done}.` : ''}${live ? ` Goes live: ${live}.` : ''} Depends on: none. Status: ${status}`

function roadmap(...lines) {
  const r = makeRepo()
  r.put('src/save.mjs', 'export const save = 1\n')
  r.put('specs/lists/slices.md', `# Slices: lists\n\n## Outcome\n\nShoppers buy what they saved.\n\n## Slices\n\n${lines.join('\n')}\n`)
  return { ...r, start: slug => r.sdlc('init', slug, '--capability', 'lists'), created: slug => fs.existsSync(path.join(r.repo, 'specs', slug)) }
}
const refused = (r, slug) => {
  const out = r.start(slug)
  assert.equal(out.status, 1, out.out)
  assert.equal(r.created(slug), false, 'nothing is created')
  return out.out
}

test('plan-slice-size AC-1: a slice with no done-check is sent back', () => {
  assert.match(refused(roadmap(line('save-list', { done: '' })), 'save-list'), /save-list has no done-check: add "Done when: `<command>` passes"/)
  // Words nobody can run are not a check.
  assert.match(refused(roadmap(line('save-list', { done: 'the list works' })), 'save-list'), /save-list has no done-check/)
})

test('plan-slice-size AC-2: an oversized slice is sent back with the estimate, the limit and the biggest files', () => {
  const r = roadmap(line('save-list', { files: '`src/`' }))
  for (let i = 0; i < 12; i++) r.put(`src/big${i}.mjs`, '// a line of code\n'.repeat(700))
  const out = refused(r, 'save-list')
  assert.match(out, /save-list needs about \d+k tokens.*limit is 100k.*src\/big\d+\.mjs/s)
  // The same files, cut in two, fit.
  r.put('specs/lists/slices.md', fs.readFileSync(path.join(r.repo, 'specs/lists/slices.md'), 'utf8').replace('`src/`', '`src/big1*.mjs`, `src/save.mjs`'))
  assert.equal(r.start('save-list').status, 0)
})

test('plan-slice-size AC-2: many files that do not exist yet are oversized too, and a repo sets its own limit', () => {
  const files = Array.from({ length: 20 }, (_, i) => `\`src/new${i}.mjs\``).join(', ')
  const r = roadmap(line('save-list', { files }))
  assert.match(refused(r, 'save-list'), /save-list needs about 120k tokens/)
  r.config({ sliceTokens: 150000 })
  assert.equal(r.start('save-list').status, 0)
})

test('plan-slice-size AC-3: a slice with no files or no way to go live is sent back', () => {
  const out = refused(roadmap(line('save-list', { files: '', live: '' })), 'save-list')
  assert.match(out, /save-list names no files/)
  assert.match(out, /save-list does not say how it goes live/)
})

test('plan-slice-size AC-4: a slice the roadmap does not list is sent back', () => {
  assert.match(refused(roadmap(line('save-list')), 'save-other'), /save-other is not a slice in specs\/lists\/slices\.md: add its line there first/)
})

test('plan-slice-size AC-5: a well-cut slice starts, and work already started is not stopped', () => {
  const r = roadmap(line('save-list'), line('old-list'))
  const out = r.start('save-list')
  assert.equal(out.status, 0, out.out)
  assert.ok(r.created('save-list'))

  assert.equal(r.start('old-list').status, 0)
  r.put('specs/lists/slices.md', '## Slices\n\n- old-list: written before this. Depends on: none. Status: started\n')
  assert.doesNotMatch(r.sdlc('request', 'old-list').out, /done-check|names no files|goes live/)
})

test('plan-slice-size AC-6: status names badly cut slices placed now and not started', () => {
  const bad = { done: '' }
  const out = roadmap(line('save-list', bad), line('save-share', { ...bad, horizon: 'later' }), line('save-api', { ...bad, status: 'shipped' }), line('save-tags')).sdlc('status').out
  assert.match(out, /ROADMAP: save-list has no done-check/)
  assert.doesNotMatch(out, /ROADMAP: save-(share|api|tags)/)
})

// From the pre-review: what let an oversized slice through, or stopped a good one.
const BIG = '// a line of code\n'.repeat(700)
const withBig = (...lines) => {
  const r = roadmap(...lines)
  for (let i = 0; i < 12; i++) r.put(`src/big${i}.mjs`, BIG)
  return r
}

test('plan-slice-size: a folder or pattern that matches nothing is named, and one is read however it is written', () => {
  for (const files of ['`scr/`', '`/src/`', '`src/{big0,big1}.mjs`']) assert.match(refused(withBig(line('save-list', { files })), 'save-list'), /which matches nothing here/, files)
  const all = Array.from({ length: 12 }, (_, i) => `src/big${i}.mjs`).join(', ')
  for (const files of ['`src\\\\`', '`src/**/*.mjs`', `\`${all}\``]) assert.match(refused(withBig(line('save-list', { files })), 'save-list'), /needs about/, files)
})

test('plan-slice-size: a label inside the description is not the field, and a placeholder is not a value', () => {
  const say = (r, words) => r.put('specs/lists/slices.md', fs.readFileSync(path.join(r.repo, 'specs/lists/slices.md'), 'utf8').replace('a shopper keeps items', words))
  const big = withBig(line('save-list', { files: '`src/`' }))
  say(big, 'a shopper uploads files: `pdf` only')
  assert.match(refused(big, 'save-list'), /needs about/)
  const good = roadmap(line('save-list'))
  say(good, 'edit user profiles: name and photo')
  assert.equal(good.start('save-list').status, 0)

  const out = refused(roadmap(line('save-list', { files: '`<path>`', done: '`<command>` passes', live: 'flag <NAME>' })), 'save-list')
  for (const gap of [/no done-check/, /names no files/, /how it goes live/]) assert.match(out, gap)
  assert.match(refused(roadmap(line('save-list', { done: 'the list in `src/save.mjs` works' })), 'save-list'), /no done-check/)
})

test('plan-slice-size: a slice of a roadmap cannot skip the check by leaving out its capability', () => {
  const r = roadmap(line('save-list', { done: '' }))
  assert.match(r.sdlc('init', 'save-list').out, /save-list is a slice of lists: start it with sdlc init save-list --capability lists/)
  assert.equal(r.created('save-list'), false)
  assert.equal(r.sdlc('init', 'something-else').status, 0)
})

test('plan-slice-size: the estimate at its edges', () => {
  // A huge file is read in parts and counts 10k; four of them make exactly the limit, which still fits.
  const r = roadmap(line('save-list', { files: '`huge/`' }))
  for (let i = 0; i < 4; i++) r.put(`huge/${i}.mjs`, BIG.repeat(20))
  // An image is not read as text.
  fs.writeFileSync(path.join(r.repo, 'huge/photo.png'), Buffer.alloc(200000))
  assert.equal(r.start('save-list').status, 0)

  // A limit that is not a number does not switch the check off.
  const typo = withBig(line('save-list', { files: '`src/`' }))
  typo.config({ sliceTokens: '100k' })
  assert.match(refused(typo, 'save-list'), /limit is 100k/)
})

test('plan-slice-size: status leaves out a slice already started or dropped', () => {
  const r = roadmap(line('save-list'), line('save-api', { done: '', status: 'started' }), line('save-tags', { done: '', status: 'dropped' }))
  assert.equal(r.start('save-list').status, 0)
  r.put('specs/lists/slices.md', fs.readFileSync(path.join(r.repo, 'specs/lists/slices.md'), 'utf8').replace(' Done when: `node --test tests/save-list.test.mjs` passes.', ''))
  assert.doesNotMatch(r.sdlc('status').out, /ROADMAP/)
})
