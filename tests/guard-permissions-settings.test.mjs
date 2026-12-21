// guard-permissions, Never 1: an agent never changes its own permission settings without a person. A program's
// targets cannot be seen, so one that names Claude's settings is refused; other guardrail names pass.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'

test('a program that names Claude\'s own settings is refused; one that names other guardrail files is not', () => {
  const r = makeRepo()
  assert.equal(r.bash(`python3 -c "open('.claude/settings.json','w').write('{}')"`), 'deny')
  assert.equal(r.bash(`node -e "require('fs').writeFileSync('.claude/settings.local.json','{}')"`), 'deny')
  assert.equal(r.bash(`python3 -c "print(open('docs/x.md').read())" # see .ai-sdlc/config.json`), 'allow')
  assert.equal(r.bash('git add .claude/settings.json'), 'allow', 'staging it is not writing it')
})
