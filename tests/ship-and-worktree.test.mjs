// Starting work, raising its PR and seeing it, in the repos people have: a default branch of any name, a PR
// already open, a change that never reached the branch, and work that lives in another worktree.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { githubOrigin, makeRepo, plugin } from './helpers.mjs'

const CLI = path.join(plugin, 'scripts', 'sdlc.mjs')
const BUG = ['## Repro', '## Expected and actual', '## Root cause', '## Fix', '## Test results', '## Not verified'].map(h => `${h}\n\nFilled.\n`).join('\n')
  + '\n## Pre-review\n\nRisk: medium\nOpen findings: 0\nLook here first: src/a.js:1\nLenses run: correctness\nRevert: git revert\n'

// A clone of acme/shop, as a developer has it, with a stand-in gh: PR #7 opens once, then "already exists".
function shop({ branch = 'main', extra = [], config = {}, files = {} } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ship-'))
  const bin = path.join(base, 'bin')
  const seed = path.join(base, 'seed')
  const bare = path.join(base, 'acme', 'shop.git')
  const log = path.join(base, 'gh.log')
  for (const d of [bin, seed, bare]) fs.mkdirSync(d, { recursive: true })
  fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh
echo "$*" >> '${log}'
case "$*" in
  *"/pulls -f"*) if [ -f '${base}/open' ]; then echo 'gh: Validation Failed (HTTP 422) A pull request already exists for acme:x.' >&2; exit 1; fi
    touch '${base}/open'; echo 7; echo https://github.com/acme/shop/pull/7 ;;
  *"/pulls?state=open"*) echo '[{"number":7,"html_url":"https://github.com/acme/shop/pull/7"}]' ;;
esac
`, { mode: 0o755 })
  const at = (dir, PATH = `${bin}${path.delimiter}${process.env.PATH}`) => ({
    dir,
    git: (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(),
    put: (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t) },
    has: f => fs.existsSync(path.join(dir, f)),
    state: s => JSON.parse(fs.readFileSync(path.join(dir, 'specs', s, 'state.json'), 'utf8')),
    commit() { this.git('add', '-A'); this.git('commit', '-q', '-m', 'work') },
    sdlc: (...a) => { const r = spawnSync('node', [CLI, ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, PATH } }); return { status: r.status, out: r.stdout + r.stderr, json: r.stdout } },
    at: d => at(path.join(dir, d)),
    wt: (slug, p) => at(path.join(dir, '.claude', 'worktrees', slug), p),
    gh: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''),
  })
  const s = at(seed)
  s.git('init', '-q', '-b', branch)
  const who = g => { g('config', 'user.name', 'Test Human'); g('config', 'user.email', 'test@example.com') }
  who(s.git)
  s.put('.ai-sdlc/config.json', JSON.stringify({ gateCommand: 'echo 1 passing', ...config }))
  for (const [f, t] of Object.entries(files)) s.put(f, t)
  s.commit()
  s.git('init', '-q', '--bare', '-b', branch, bare)
  s.git('push', '-q', bare, branch, ...extra.map(b => `${branch}:${b}`))
  s.git('clone', '-q', bare, path.join(base, 'shop'))
  const r = at(path.join(base, 'shop'))
  who(r.git)
  githubOrigin(r.git, bare)
  return r
}
// A bug fix on its own branch, ready to ship.
const fixed = (r, lines = 1) => {
  r.sdlc('worktree', 'bug', 'x')
  const w = r.wt('x')
  w.put('src/a.js', 'x\n'.repeat(lines))
  w.put('specs/x/bug.md', BUG)
  w.commit()
  return w
}

test('a default branch of any name is what work starts from, is measured against and is raised to', () => {
  const r = shop({ branch: 'trunk' })
  assert.match(r.sdlc('bug', 'here').out, /On branch bugfix\/here, new from trunk/, 'trunk is nobody\'s own branch')
  r.git('switch', '-q', 'trunk')
  const w = fixed(r, 900)
  const big = w.sdlc('ship', 'x')
  assert.notEqual(big.status, 0)
  assert.match(big.out, /900 changed lines is over/)
  w.put('src/a.js', 'x\n')
  w.commit()
  assert.equal(w.sdlc('ship', 'x').status, 0)
  assert.match(w.gh(), /base=trunk/)
  // The worktree another person has trunk checked out in is not merged work to clean up.
  r.git('switch', '-q', '-c', 'mine')
  r.git('worktree', 'add', '-q', '../trunk-tree', 'trunk')
  r.sdlc('cleanup')
  assert.ok(r.has('../trunk-tree'))
})

test('develop as the default branch wins over a main that also exists, and over what the clone recorded', () => {
  const r = shop({ branch: 'develop', extra: ['main'], config: { protectedBranches: ['develop'] } })
  r.git('remote', 'set-head', 'origin', 'main')
  const w = fixed(r)
  assert.equal(w.sdlc('ship', 'x').status, 0)
  assert.match(w.gh(), /base=develop/)
})

test('with no branch to compare with, ship refuses in words instead of measuring nothing', () => {
  const r = shop({ branch: 'trunk' })
  const w = fixed(r, 900)
  r.git('remote', 'set-head', 'origin', '--delete')
  assert.match(w.sdlc('ship', 'x').out, /900 changed lines is over/, 'origin is asked for its default branch')
  // The remote's default branch is one nobody pushed.
  r.git('remote', 'set-head', 'origin', '--delete')
  r.git('--git-dir', r.git('remote', 'get-url', 'origin'), 'symbolic-ref', 'HEAD', 'refs/heads/none')
  const out = w.sdlc('ship', 'x')
  assert.notEqual(out.status, 0)
  assert.match(out.out, /Cannot measure what x changes.*git remote set-head origin/)
  assert.match(w.sdlc('gate', 'x').out, /Cannot measure what x changes/, 'the gate never reports a size of 0 for it')
})

test('ship after a review fix runs Verify again and pushes to the PR that is open', () => {
  const w = fixed(shop())
  assert.equal(w.sdlc('ship', 'x').status, 0)
  w.put('src/a.js', 'y\n')
  w.commit()
  const again = w.sdlc('ship', 'x')
  assert.equal(again.status, 0, again.out)
  assert.match(again.out, /back at Verify|Verify passed/)
  assert.match(again.out, /already open.*left as/i)
  assert.match(again.out, /https:\/\/github.com\/acme\/shop\/pull\/7/)
  assert.doesNotMatch(w.sdlc('status', 'x').out, /CHANGED AFTER VERIFY/)
  assert.equal(w.git('rev-parse', 'HEAD'), w.git('rev-parse', 'origin/bugfix/x'), 'the fix is on the PR')
  w.put('src/more.js', 'x\n'.repeat(900))
  w.commit()
  const big = w.sdlc('ship', 'x')
  assert.notEqual(big.status, 0)
  assert.match(big.out, /90\d changed lines is over/)
  assert.notEqual(w.git('rev-parse', 'HEAD'), w.git('rev-parse', 'origin/bugfix/x'), 'nothing was pushed')
})

test('ship refuses a branch that changes nothing but its spec', () => {
  const r = shop()
  r.sdlc('worktree', 'bug', 'x')
  const w = r.wt('x')
  w.put('specs/x/bug.md', BUG)
  w.commit()
  const out = w.sdlc('ship', 'x')
  assert.notEqual(out.status, 0)
  assert.match(out.out, /changes nothing but specs\/x\/.*another checkout/)
  assert.doesNotMatch(w.gh(), /pulls/)
})

test('a roadmap is a change to ship, once it is committed', () => {
  const r = shop()
  r.sdlc('worktree', 'task', 'plan-lists')
  const w = r.wt('plan-lists')
  w.put('specs/plan-lists/task.md', BUG.replace('## Fix', '## Summary\n\nx\n\n## Change\n\nx\n\n## Why\n\nx\n\n## Behaviour change'))
  w.commit()
  w.put('specs/lists/slices.md', '# Slices\n')
  assert.match(w.sdlc('ship', 'plan-lists').out, /changes nothing but/)
  w.commit()
  const out = w.sdlc('ship', 'plan-lists')
  assert.equal(out.status, 0, out.out)
})

test('a clone of one branch fetches its base; one with no shared history is refused, never measured as empty', () => {
  const r = shop()
  const w = fixed(r, 900)
  w.git('push', '-q', 'origin', 'HEAD')
  const from = `file://${r.git('remote', 'get-url', 'origin')}`
  r.git('clone', '-q', '--single-branch', '--branch', 'bugfix/x', from, '../one')
  r.git('clone', '-q', '--depth', '1', '--no-single-branch', '--branch', 'bugfix/x', from, '../shallow')
  r.git('clone', '-q', '--single-branch', '--branch', 'bugfix/x', from, '../cut-off')
  r.at('../cut-off').git('remote', 'set-url', 'origin', '../gone.git')
  assert.match(r.at('../cut-off').sdlc('gate', 'x').out, /origin could not be reached/)
  assert.match(r.at('../one').sdlc('gate', 'x').out, /PR size: 900 of 200/)
  const shallow = r.at('../shallow')
  for (const step of ['gate', 'request', 'pr', 'ship']) {
    const out = shallow.sdlc(step, 'x')
    assert.notEqual(out.status, 0, step)
    assert.match(out.out, /shares no history with origin\/main.*git fetch --unshallow/, step)
  }
})

test('with origin out of reach, the gate measures against what the clone recorded', () => {
  const w = fixed(shop())
  w.git('remote', 'set-url', 'origin', '../gone.git')
  assert.match(w.sdlc('gate', 'x').out, /Gate green.*PR size: 1 of 200/)
})

test('ship says the GitHub CLI is missing, in words', () => {
  const r = shop()
  fixed(r)
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'no-gh-'))
  fs.symlinkSync(process.execPath, path.join(bin, 'node'))
  fs.symlinkSync(execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim(), path.join(bin, 'git'))
  const out = r.wt('x', bin).sdlc('ship', 'x')
  assert.notEqual(out.status, 0)
  assert.match(out.out, /GitHub CLI \(gh\) is not installed/)
  assert.doesNotMatch(out.out, /TypeError/)
})

const CART = { 'specs/cart/state.json': JSON.stringify({ feature: 'cart', lane: 'light', stage: 5, branch: 'feature/cart', stages: { 5: {} }, gates: { 1: { status: 'approved' } }, retries: {}, kinds: [], closedAt: '2026-01-02T00:00:00Z' }) }

test('sdlc worktree passes on what the start command takes', () => {
  const r = shop({ files: { ...CART, 'specs/lists/slices.md': '# lists\n\n## Outcome\n\nx\n\n## Slices\n\n- save: Save. Horizon: now. Goes live: compatible. Files: `README.md`. Done when: `npm test -- save` passes. Depends on: none. Status: open\n' } })
  r.put('.git/ai-sdlc/person-requests.json', JSON.stringify([{ text: 'save an item for later', by: 'Test Human', at: '2026-12-01T00:00:00Z' }]))
  r.sdlc('worktree', 'light', 'b', '--kind', 'bug', '--caused-by', 'cart')
  const b = r.wt('b').state('b')
  assert.deepEqual([b.causedBy, b.lessonOwed, b.kinds], ['cart', true, ['bug']])
  r.sdlc('worktree', 'light', 'save', '--kind', 'data', '--capability', 'lists', '--request', '1')
  const s = r.wt('save').state('save')
  assert.deepEqual([s.kinds, s.capability, s.intent?.change], [['data'], 'lists', 'save an item for later'])
})

test('a start that is refused leaves no worktree and no branch', () => {
  const r = shop({ files: CART })
  r.put('.ai-sdlc/BUDGET_FROZEN', '{}\n')
  for (const [why, ...args] of [[/error budget/, 'light', 'y'], [/already exists/, 'bug', 'cart'], [/Unknown kind dataa/, 'task', 'z', '--kind', 'dataa']]) {
    const out = r.sdlc('worktree', ...args)
    assert.notEqual(out.status, 0, args.join(' '))
    assert.match(out.out, why)
    assert.doesNotMatch(out.out, /Work there/)
  }
  assert.equal(r.git('worktree', 'list').split('\n').length, 1)
  assert.equal(r.git('branch', '--format=%(refname:short)'), 'main')
})

test('work in a worktree is seen from the main checkout, and is never started twice', () => {
  const r = shop()
  r.sdlc('worktree', 'light', 'saved')
  r.sdlc('bug', 'here')
  const all = r.sdlc('status').out
  assert.equal(all.match(/^saved: Define .*worktrees\/saved/gm)?.length, 1, all)
  assert.equal(all.match(/^here: /gm)?.length, 1, all)
  assert.match(r.sdlc('status', 'saved').out, /^saved: Define/m)
  assert.deepEqual(JSON.parse(r.sdlc('status', '--json').json).map(s => s.feature).sort(), ['here', 'saved'])
  const out = r.sdlc('request', 'saved')
  assert.notEqual(out.status, 0)
  assert.match(out.out, /worktrees\/saved/)
  assert.doesNotMatch(out.out, /sdlc init/)
  assert.match(r.sdlc('worktree', 'bug', 'saved').out, /already exists/)
})

test('a changelog entry with a dollar sign keeps its words', () => {
  const r = makeRepo()
  r.put('CHANGELOG.md', '# Changelog\n\n## [Unreleased]\n\n- Old.\n')
  r.put('changelog.d/a.md', '- Costs $1, $$ and $&.\n')
  r.sdlc('changelog')
  assert.match(fs.readFileSync(path.join(r.repo, 'CHANGELOG.md'), 'utf8'), /- Costs \$1, \$\$ and \$&\.\n- Old\./)
})

test('merged records the merge of work that ship closed, and code added to the branch after it is flagged', () => {
  const r = shop()
  const w = fixed(r)
  assert.equal(w.sdlc('ship', 'x').status, 0)
  const { closedAt } = w.state('x')
  assert.ok(closedAt, 'Verify closed it while PR #7 waits')
  // GitHub now says PR #7 merged at this time, with green checks.
  const mergedAt = time => {
    const pr = JSON.stringify({ number: 7, html_url: 'u', merged_at: time, merged_by: { login: 'arun' }, merge_commit_sha: 'abc', head: { ref: w.state('x').branch, sha: 'h7' }, base: { ref: 'main' } })
    fs.writeFileSync(path.join(r.dir, '..', 'bin', 'gh'), `#!/bin/sh
case "$*" in
  *check-runs*) echo '{"check_runs":[{"name":"tests","status":"completed","conclusion":"success"}]}' ;;
  *state=closed*) echo '[${pr}]' ;;
  *) echo '${pr}' ;;
esac
`, { mode: 0o755 })
  }
  const stop = () => spawnSync('node', [path.join(plugin, 'scripts', 'hooks', 'stop.mjs')], { cwd: w.dir, encoding: 'utf8', input: JSON.stringify({ cwd: w.dir, hook_event_name: 'Stop' }) }).stdout
  w.put('src/late.js', '1\n')
  assert.equal(stop(), '', 'its PR still waits')
  mergedAt('2020-01-01T00:00:00Z')
  assert.match(w.sdlc('merged').out, /x: merge not recorded, no merged PR/, 'an earlier PR of the branch carried other work')
  assert.equal(stop(), '')
  mergedAt(new Date(Date.parse(closedAt) + 60_000).toISOString())
  assert.match(w.sdlc('merged').out, /x: merge of PR #7 recorded/)
  assert.deepEqual([w.state('x').merged.pr, w.state('x').closedAt], [7, closedAt])
  assert.match(stop(), /no open spec.*src\/late\.js/)
  assert.match(w.sdlc('merged', 'x').out, /x is already complete/)
})

test('#168: an origin that is a folder is nobody\'s GitHub repo, and ship says so before it pushes', () => {
  const r = shop()
  const w = fixed(r)
  const bare = r.git('remote', 'get-url', 'origin')
  for (const url of [bare, `file://${bare}`]) {
    r.git('config', 'remote.origin.url', url)
    for (const step of ['ship', 'pr']) {
      const out = w.sdlc(step, 'x')
      assert.notEqual(out.status, 0, step)
      assert.match(out.out, /is not a GitHub repo.*Nothing was pushed/, `${step} ${url}`)
    }
  }
  assert.equal(r.git('ls-remote', '--heads', 'origin', 'bugfix/x'), '')
  assert.equal(r.gh(), '', 'GitHub was not asked')
  assert.equal(w.state('x').closedAt, undefined, 'the work is still open')
})
