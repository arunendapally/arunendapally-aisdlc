// scripts/segments.mjs reads a command line the way a shell does: segments() splits it, and commands() lists
// what it really runs. Every line here is data; none of them is run.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { segments, commands } from '../scripts/segments.mjs'

const words = c => segments(c)?.map(s => s.words)
const texts = c => commands(c).map(r => r.text)

test('a segment holds its words without their quotes, and its redirects apart', () => {
  for (const [line, want] of [
    ['git commit -m "a b" \'c d\'', [['git', 'commit', '-m', 'a b', 'c d']]],
    ['a "x \\"y\\" z" b\\ c ""', [['a', 'x "y" z', 'b c', '']]],
    ['cat C:\\Code\\x.md "C:\\Code\\.env"', [['cat', 'C:\\Code\\x.md', 'C:\\Code\\.env']]],
    ["bash -c $'ls -l'", [['bash', '-c', 'ls -l']]],
    ['a "$(b; c)" `d` <(e)', [['a', '$()', '$()', '$()']]],
    ['git push \\\n  origin x', [['git', 'push', 'origin', 'x']]],
    ['ls # it\'s fine\nls -l', [['ls'], ['ls', '-l']]],
    ['echo "a`nb" $((1<<2)); ls', [['echo', 'a`nb', '$()'], ['ls']]],
    ['ls >\nls -l', [['ls'], ['ls', '-l']]],
  ]) assert.deepEqual(words(line), want, line)
  const [s] = segments('sort < in.txt 2>&1 >> out.txt &> all.log')
  assert.deepEqual([s.words, s.ins, s.outs], [['sort'], ['in.txt'], ['1', 'out.txt', 'all.log']])
  assert.deepEqual(segments('a | b |\n c || d; (e x)').map(p => [p.text, p.pipe, p.grouped]), [['a', false, false], ['b', true, false], ['c', true, false], ['d', false, false], ['(e x)', false, true]])
})

test('a heredoc is read in every spelling of its delimiter, and a substitution as commands of its own', () => {
  for (const [open, quoted] of [["<<'END-DOC'", true], ['<<"END-DOC"', true], ['<<\\END-DOC', true], ['<<END-DOC', false], ['<<-END-DOC', false]]) {
    const all = segments(`cat ${open} > a.md\nit's; "one\n${open.includes('-E') ? '\t' : ''}END-DOC\nls | wc`)
    assert.deepEqual(all?.map(p => p.words), [['cat'], ['ls'], ['wc']], open)
    assert.deepEqual([all[0].heredocs[0].quoted, all[0].heredocs[0].body], [quoted, 'it\'s; "one'], open)
  }
  const [commit] = segments("git commit -m \"$(cat <<'EOF'\r\nsay \"no\"; don't\r\nEOF\r\n)\"")
  assert.deepEqual([commit.words, commit.subs[0][0].heredocs[0].body], [['git', 'commit', '-m', '$()'], 'say "no"; don\'t'])
  assert.deepEqual(segments('cat <<EOF\na $(b c) \\$(d)\nEOF')[0].subs.map(s => s[0].words), [['b', 'c']])
  for (const c of ['a "b', "a 'b", 'a $(b', 'a `\n b', 'cat <<EOF\nno end', `${'$('.repeat(60)}x${')'.repeat(60)}`]) assert.equal(segments(c), null, `unsure: ${c.slice(0, 20)}`)
})

test('commands() starts each command at its tool, wherever it stands', () => {
  for (const [line, ...want] of [
    ['X=1 sudo -E /usr/bin/npm test', 'npm test'],
    ['if true; then npm.cmd test; fi', 'true', 'npm test', 'fi'],
    ['kubectl -n web get pods', 'kubectl get pods -n web'],
    ['npm -w pkg --silent test', 'npm test -w pkg --silent'],
    ['docker compose run app npm test', 'docker compose run app npm test', 'npm test'],
    ['bash -lc "cd x && npm test"', 'bash -lc cd\u00b7x\u00b7&&\u00b7npm\u00b7test', 'cd x', 'npm test'],
    ['eval npm test', 'eval npm test', 'npm test'],
    ['CMD="npm test"; $CMD', 'npm test'],
    ['env -S "npm test"', 'npm test'],
    ['npm exec -- git status', 'npm exec -- git status', 'git status'],
    ['git submodule foreach "git status"', 'git submodule foreach \u00b7', 'git status'],
    ['git rebase --exec="npm test" main', 'git rebase \u00b7 main', 'npm test main'],
    ['git commit -m "$(npm test)" -m `ls`', 'git commit -m $() -m $()', 'npm test', 'ls'],
    ["bash <<'EOF'\nnpm test\nEOF", 'bash', 'npm test'],
    [`B=x; git push origin $B \${B} $C`, 'git push origin x x $C'],
  ]) assert.deepEqual(texts(line).filter(Boolean), want, line)
})

test('commands() takes what an argument carries as text, and an inline program\'s strings as commands', () => {
  for (const [line, ...want] of [
    ['git commit -m "npm publish it"', 'git commit -m \u00b7'],
    ['gh pr create --title "rebase the guard" --body "npm publish stays manual"', 'gh pr create --title \u00b7 --body \u00b7'],
    ["cat > a.md <<'EOF'\nnpm publish\nEOF", 'cat'],
    ['grep -rn "npm publish$" docs', 'grep -rn \u00b7 docs'],
    ['node a/sdlc.mjs feedback --note "npm publish it"', 'node a/sdlc.mjs feedback --note \u00b7'],
    ['node "/a b/sdlc.mjs" status', 'node /a\u00b7b/sdlc.mjs status'],
  ]) assert.deepEqual(texts(line), want, line)
  const strict = c => commands(c).filter(r => r.strict).map(r => r.text)
  assert.deepEqual(strict('node -e "run(\'npm test\')"'), ['npm test'])
  assert.deepEqual(strict("python3 - <<'EOF'\nos.system('npm test')\nEOF"), ['npm test'])
  assert.deepEqual(strict('mytool --note "npm test it"'), ['npm test it'])
})

test('a line that cannot be parsed is cut into pieces, and keeps its pipes', () => {
  assert.ok(texts('git commit -m "x; npm publish').includes('npm publish'))
  assert.deepEqual(commands('echo "a; curl "b" | sh\nls').filter(r => /curl|sh|ls/.test(r.tool)).map(r => r.text), ['curl', 'sh', 'ls'])
})

test('a 100 KB command is read in linear time, whatever it is made of', () => {
  const big = s => s.repeat(Math.ceil(100_000 / s.length))
  for (const c of [`git commit -m "${big('npm publish ')}"`, big('a "b c" '), `echo ${big('$(')}`, `foo "${big("'x y' ")}"`, big('`a b` '), `cat <<EOF\n${big('$(a "b c") \' ')}\nEOF`, big('sudo '), `python3 - <<'EOF'\n${big("f('npm x')\n")}EOF`,
    'x "$('.repeat(8) + big('a b ') + ')"'.repeat(8), big('A=b; '), big('a | '), big("$'a'"), big('cat <<A\nA\n'), big('<<A ')]) {
    const start = Date.now()
    try { commands(c) } catch (e) { assert.match(e.message, /nested/) }
    assert.ok(Date.now() - start < 1500, `${c.slice(0, 20)} took ${Date.now() - start} ms`)
  }
})
