// Developers work on git branches, not only Claude worktrees (bug branch-convention): new work takes the
// branch you are on when it is yours, follows the repo's naming convention otherwise, and switches to it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'

test('on main, "sdlc bug" creates the conventional branch and switches to it', () => {
  const r = makeRepo()
  r.git('checkout', '-q', 'main')
  const out = r.sdlc('bug', 'fix-total')
  assert.equal(out.status, 0, out.out)
  assert.equal(r.state('fix-total').branch, 'bugfix/fix-total')
  assert.equal(r.git('rev-parse', '--abbrev-ref', 'HEAD'), 'bugfix/fix-total')
  assert.match(out.out, /On branch bugfix\/fix-total, new from main/)
})

test('the default convention is feature/, bugfix/, chore/ and hotfix/, with a ticket id when given', () => {
  const r = makeRepo()
  r.git('checkout', '-q', 'main')
  r.sdlc('task', 'bump-express', '--ticket', 'ABC-123')
  assert.equal(r.state('bump-express').branch, 'chore/ABC-123-bump-express')
  r.git('checkout', '-q', 'main')
  r.sdlc('init', 'saved-items')
  assert.equal(r.state('saved-items').branch, 'feature/saved-items')
})

test('a branch the developer already made is the one the work lives on', () => {
  const r = makeRepo('feature/JIRA-42-saved-items')
  r.sdlc('init', 'saved-items')
  assert.equal(r.state('saved-items').branch, 'feature/JIRA-42-saved-items')
  assert.equal(r.git('rev-parse', '--abbrev-ref', 'HEAD'), 'feature/JIRA-42-saved-items')
})

test('a branch another piece of work already lives on is not taken twice', () => {
  const r = makeRepo('feature/demo')
  r.sdlc('init', 'demo')
  r.sdlc('bug', 'other')
  assert.equal(r.state('other').branch, 'bugfix/other')
  assert.equal(r.git('rev-parse', '--abbrev-ref', 'HEAD'), 'bugfix/other')
})

test('a repo sets its own convention in branchNames', () => {
  const r = makeRepo()
  r.git('checkout', '-q', 'main')
  r.config({ branchNames: { bug: 'fix/{slug}-{ticket}' } })
  r.sdlc('bug', 'mug', '--ticket', 'PROJ-7')
  assert.equal(r.state('mug').branch, 'fix/mug-PROJ-7')
  r.git('checkout', '-q', 'main')
  r.sdlc('task', 'tidy')
  assert.equal(r.state('tidy').branch, 'chore/tidy', 'lanes it does not name keep the default')
})

test('sdlc worktree uses the same convention', () => {
  const r = makeRepo()
  r.git('checkout', '-q', 'main')
  assert.equal(r.sdlc('worktree', 'light', 'saved', '--ticket', 'ABC-9').status, 0)
  assert.match(r.git('worktree', 'list'), /\[feature\/ABC-9-saved\]/)
})
