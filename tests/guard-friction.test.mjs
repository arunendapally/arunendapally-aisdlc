// The guard stops real harm, not normal work (bug guard-friction): each case here was refused in a real session.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { makeRepo } from './helpers.mjs'

const PNG = () => {
  const b = Buffer.alloc(150000)
  b.write('\x89PNG\r\n\x1a\n', 'binary')
  return b
}

test('an image, a PDF or another binary file is read whole: the Read tool cannot slice it', () => {
  const r = makeRepo()
  fs.writeFileSync(path.join(r.repo, 'shot.png'), PNG())
  // Project uploads carry no extension: the bytes say what the file is.
  fs.writeFileSync(path.join(r.repo, 'upload'), PNG())
  fs.writeFileSync(path.join(r.repo, 'report.pdf'), Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(150000, 'a')]))
  const read = (file, extra = {}) => r.tool('Read', { file_path: path.join(r.repo, file), ...extra }).decision
  assert.equal(read('shot.png'), 'allow', 'an image')
  assert.equal(read('upload'), 'allow', 'an image with no extension')
  assert.equal(read('report.pdf', { pages: '1-5' }), 'allow', 'a PDF read by pages')
  assert.equal(read('report.pdf'), 'allow', 'a PDF')
  // A large text file is still read in slices.
  r.put('big.txt', 'line\n'.repeat(3000))
  assert.equal(read('big.txt'), 'deny', 'large text')
  assert.equal(r.bash('cat big.txt'), 'deny', 'large text dumped')
})

test('a command that only names a guardrail file in its text, and writes elsewhere, is not a write to it', () => {
  const r = makeRepo()
  r.put('docs/x.md', 'old\n')
  assert.equal(r.bash("sed -i 's/old/each feature keeps a state.json/' docs/x.md"), 'allow', 'sed -i on a doc')
  assert.equal(r.bash('echo "never edit .ai-sdlc by hand" >> docs/x.md'), 'allow', 'an echo into a doc')
  // Still refused: a write whose target is a guardrail file.
  assert.equal(r.bash("sed -i 's/a/b/' specs/demo/state.json"), 'deny')
  assert.equal(r.bash('echo {} > specs/demo/state.json'), 'deny')
  assert.equal(r.bash('cp /tmp/x .ai-sdlc/config.json'), 'deny')
  assert.equal(r.bash('mv specs/demo/state.json old.json'), 'deny')
  assert.equal(r.bash('find . -name state.json -delete > found.txt'), 'allow', 'guard-permissions: a delete inside the repo is undone by git')
  assert.equal(r.bash("python3 -c \"open('specs/demo/state.json','w')\" > log.txt"), 'allow', 'guard-permissions: a program is no longer judged on its text; the PR shows the change')
})

test('a quoted heredoc written to a source or test file is text, like the Write tool', () => {
  const r = makeRepo()
  assert.equal(r.bash("cat > tests/x.test.mjs <<'EOF'\n// sdlc approve is typed by a person\nEOF"), 'allow')
  assert.equal(r.bash("mkdir -p /tmp/p && cat > /tmp/p/probe.mjs <<'EOF'\nconst verb = 'sdlc approve'\nEOF"), 'allow')
  // A script runs what it holds, so it is still judged.
  assert.equal(r.bash("cat > run.sh <<'EOF'\nsdlc approve demo 1\nEOF"), 'deny')
  assert.equal(r.bash("cat > package.json <<'EOF'\n{\"scripts\":{\"x\":\"sdlc approve demo 1\"}}\nEOF"), 'allow')
})

test('an agent may open an issue, comment on one and assign a PR it raised through xargs', () => {
  const r = makeRepo()
  assert.equal(r.bash('gh api repos/o/r/issues -f title=x -F body=@b.md -f "assignees[]=me"'), 'allow', 'open an issue')
  assert.equal(r.bash('gh api repos/o/r/issues/3/comments -F body=@c.md'), 'allow', 'comment')
  assert.equal(r.bash('gh api repos/o/r/pulls -f title=x -f head=f -f base=main --jq .number | xargs -I{} gh api repos/o/r/issues/{}/assignees -f "assignees[]=me"'), 'allow')
  // Still refused: closing, editing or merging.
  assert.equal(r.bash('gh api repos/o/r/issues/3 -X PATCH -f state=closed'), 'deny')
  assert.equal(r.bash('gh api repos/o/r/pulls/3/merge -X PUT'), 'deny')
  assert.equal(r.bash('gh api repos/o/r/issues/3/comments/9 -X DELETE'), 'deny')
})

test('a scratch folder in the temp directory may be deleted, a checkout there may not', () => {
  const r = makeRepo()
  // Test repos live in the system temp directory, so the hook is given a temp directory of its own.
  const before = process.env.TMPDIR
  process.env.TMPDIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hook-tmp-'))
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scratch-'))
  fs.mkdirSync(path.join(tmp, 'build'))
  assert.equal(r.bash(`rm -rf ${tmp}/build`), 'allow')
  assert.equal(r.bash(`cd ${tmp} && rm -rf build`), 'allow', 'after a leading cd')
  assert.equal(r.bash(`rm -rf ${tmp}`), 'allow', 'the scratch folder itself')
  // Still refused: the temp directory itself, another checkout, and anything outside it.
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'checkout-'))
  execFileSync('git', ['init', '-q'], { cwd: other })
  assert.equal(r.bash(`rm -rf ${other}`), 'deny', 'a checkout')
  assert.equal(r.bash(`rm -rf ${other}/src`), 'deny', 'inside a checkout')
  assert.equal(r.bash(`rm -rf ${os.tmpdir()}`), 'deny', 'the temp directory')
  assert.equal(r.bash('rm -rf /usr/local/x'), 'deny', 'outside the temp directory')
  if (before === undefined) delete process.env.TMPDIR
  else process.env.TMPDIR = before
})

test('publishing a private artifact or deleting an own memory note is not a human action', () => {
  const r = makeRepo()
  const mcp = t => r.tool(t, {}).decision
  for (const t of ['mcp__claude-artifacts__publish_version', 'mcp__claude-artifacts__publish_files', 'mcp__memory__memory_delete']) assert.equal(mcp(t), 'allow', t)
  for (const t of ['mcp__github__merge_pull_request', 'mcp__npm__publish_package', 'mcp__Vercel__delete_project']) assert.equal(mcp(t), 'deny', t)
})

test('deleted lines do not count toward the PR size limit', async () => {
  const r = makeRepo()
  const { changedLines } = await import('../scripts/lib.mjs')
  r.git('checkout', '-q', 'main')
  r.put('src/old.js', 'x\n'.repeat(300))
  r.git('add', '-A')
  r.git('commit', '-q', '-m', 'old code')
  r.git('checkout', '-q', 'feature/demo')
  r.git('merge', '-q', 'main')
  fs.rmSync(path.join(r.repo, 'src', 'old.js'))
  r.put('src/new.js', 'y\n'.repeat(10))
  assert.equal(changedLines(r.repo), 11, 'only the added lines of new.js count')
})
