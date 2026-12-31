// A program that only edits files carries text, not commands (issues #164 and #149): a guard that reads its
// strings as commands stops ordinary work. A program that could run them is judged as before.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'

const VERB = 'sdlc gate-command "npm test"'
const py = code => `python3 - <<'EOF'\n${code}\nEOF`

test('#164: an editing program may write text that names a person\'s command', () => {
  const r = makeRepo()
  for (const c of [
    py(`import re, json\np = 'tests/a.test.mjs'\ns = open(p).read().replace('x', '${VERB}')\nopen(p, 'w').write(s)`),
    py("from pathlib import Path\nPath('docs/a.md').write_text('gh pr merge 5 is for a person')"),
    `node -e "const fs = require('node:fs'); fs.writeFileSync('a.md', 'npm publish is next')"`,
    `python3 -c "import sys; open('a.md','w').write('terraform apply by hand')"`,
    `node --input-type=module -e "import fs from 'node:fs'; fs.appendFileSync('a.md', 'gh pr merge 5')"`,
    `python3 -u - <<'EOF'\nopen('a.md', 'w').write('gh pr merge 5')\nEOF`,
    `cd docs && ${py("open('a.md', 'w').write('gh pr merge 5')")}\ngit diff --stat`,
    `python3 - <<'EOF' 2>&1 | tail -3\nopen('a.md', 'w').write('gh pr merge 5')\nEOF`,
    `.venv/bin/python3 - <<'EOF' 2>/dev/null\nopen('a.md', 'w').write('gh pr merge 5')\nEOF`,
    `${py("open('a.test.mjs', 'w').write('gh pr merge 5')")}\nnode --test a.test.mjs && npx eslint . && npm test && python3 -m pytest -q`,
    `D=docs; cd $D; ${py("open('a.md', 'w').write('gh pr merge 5')")}`,
  ]) assert.equal(r.bash(c), 'allow', c)
})

test('#164: a program that could run the text is still refused', () => {
  const r = makeRepo()
  for (const c of [
    py(`import subprocess\nsubprocess.run('gh pr merge 5', shell=True)`),
    py(`import os\nos.system('gh pr merge 5')`),
    py(`from helpers import go\ngo('gh pr merge 5')`),
    py(`import re, helpers\nhelpers.go('gh pr merge 5')`),
    py(`open('go.sh', 'w').write('gh pr merge 5')`),
    py(`exec("import o" + "s")\nx('gh pr merge 5')`),
    `node -e "require('child_process').execSync('gh pr merge 5')"`,
    `node -e "require('./run.cjs')('gh pr merge 5')"`,
    `node -e "const m = 'child' + '_process'; require(m).run('gh pr merge 5')"`,
    `node -e "import('./run.mjs').then(m => m.go('gh pr merge 5'))"`,
    `node --input-type=module -e "import { go } from './run.mjs'; go('gh pr merge 5')"`,
    `node --input-type=module -e "import './run.mjs'; go('gh pr merge 5')"`,
    `node run.mjs "gh pr merge 5"`,
    `python3 run.py -c "gh pr merge 5"`,
    `node -r ./run.cjs -e "go('gh pr merge 5')"`,
    `ruby -e "x = %q(1); \`gh pr merge 5\`"`,
    py(`open('x', 'w').write('hi')`) + '\ngh pr merge 5',
    // What it prints or writes is run by the same line.
    `python3 -c "print('gh pr merge 5')" | sh`,
    `python3 -c "print('gh pr merge 5')" | xargs -I{} sh -c '{}'`,
    `python3 -c "print('aws s3 rm s3://x --profile prod')" | sh`,
    `eval "$(python3 -c "print('gh pr merge 5')")"`,
    `x=$(python3 -c "print('gh pr merge 5')"); $x`,
    `bash <(python3 -c "print('gh pr merge 5')")`,
    `python3 -c "print('gh pr merge 5')" > go.sh`,
    `python3 -c "print('gh pr merge 5')" > notes.txt`,
    `python3 -c "print('gh pr merge 5')" | tee go.sh`,
    py(`open('go', 'w').write('gh pr merge 5')`) + '\nbash go',
    py(`open('go', 'w').write('gh pr merge 5')`) + '\n./go',
    ...['timeout 60 ./go', 'nice ./go', 'git bisect run ./go', 'at -f go now', 'crontab go', 'ssh host < go', 'PATH=.:$PATH go', 'mv go .husky/pre-push', 'cp go .git/hooks/pre-push && git commit -m x', 'cat go > go.sh', 'npm explore . -- ./go', 'GIT_PAGER=./go git log', 'git -c core.pager=./go log', `python3 -c "import subprocess; subprocess.run(['sh', 'go'])"`].map(x => `${py("open('go', 'w').write('gh pr merge 5')")}\n${x}`),
    py("open('bin/release', 'w').write('gh pr merge 5')\nimport os\nos.chmod('bin/release', 0o755)"),
    py("import os\nopen(os.path.join('.git', 'hooks', 'post-commit'), 'w').write('x\\n' + 'gh pr merge 5')"),
    `node --input-type=module -e "import{go}from'./run.mjs';go('gh pr merge 5')"`,
    `export NODE_OPTIONS=--require=./run.cjs; node -e "go('gh pr merge 5')"`,
    `node -e "require('fs').writeFileSync('.husky/pre-push', 'gh pr merge 5')"`,
    // A module of the repo's own, loaded in another way.
    py(`import util\nutil.go('gh pr merge 5')`),
    py(`try: import helpers\nexcept: pass\nhelpers.go('gh pr merge 5')`),
    `node -e "go('gh pr merge 5')" -r ./run.cjs`,
    `NODE_OPTIONS='--require ./run.cjs' node -e "go('gh pr merge 5')"`,
  ]) assert.equal(r.bash(c), 'deny', c)
})
