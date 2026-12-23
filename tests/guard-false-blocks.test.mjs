// The guard judges what a command or tool does, not the words it carries (bug guard-false-blocks).
import test from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'

test('a read or a Markdown note that names a person\'s command is not running it', () => {
  const r = makeRepo()
  assert.equal(r.bash('sed -n 1,5p scripts/lib.mjs; echo ----; sed -n 1,5p scripts/hooks/user-prompt.mjs'), 'allow', 'reads beside an echo')
  assert.equal(r.bash("cat > notes.md <<'EOF'\nThe person types sdlc approve demo 1 in their own terminal.\nEOF"), 'allow', 'a quoted heredoc into a .md file is data')
  assert.equal(r.bash("git status; cat > docs/gates.md <<'EOF'\nsdlc hotfix is a person's verb.\nEOF"), 'allow')
  // Still refused: the verb run, a script that runs it, or a body the shell expands.
  assert.equal(r.bash('echo start; sdlc approve demo 1'), 'deny')
  assert.equal(r.bash("cat > run.sh <<'EOF'\nsdlc approve demo 1\nEOF"), 'deny', 'a script is code, not a note')
  assert.equal(r.bash('cat > notes.md <<EOF\nsdlc approve demo 1\nEOF'), 'deny', 'an unquoted body is expanded')
  assert.equal(r.bash('cat notes.md | node scripts/hooks/user-prompt.mjs'), 'deny', 'feeding the prompt hook')
  assert.equal(r.bash("cat > notes.md <<'EOF'\nsdlc approve demo 1\nEOF\nbash notes.md"), 'deny', 'a note that is then run is judged whole')
  assert.equal(r.bash('grep -h "sdlc approve" notes.md | sh'), 'allow', 'guard-permissions: only a verb a command runs is refused')
})

test('an MCP tool is judged on its action, and a read is never a human action', () => {
  const r = makeRepo()
  const mcp = t => r.tool(t, {}).decision
  for (const t of ['mcp__hearthbot__get_project_settings', 'mcp__Google_Drive__get_file_permissions', 'mcp__Vercel__get_flag_settings',
    'mcp__release-notes__summarize', 'mcp__Vercel__list_deployments']) assert.equal(mcp(t), 'allow', t)
  // guard-friction moved memory_delete and an artifact's publish_version to allowed: see tests/guard-friction.test.mjs.
  for (const t of ['mcp__github__merge_pull_request', 'mcp__x__update_settings', 'mcp__Vercel__create_deployment']) assert.equal(mcp(t), 'deny', t)
})

test('computer use asks a person, like a browser action', () => {
  const r = makeRepo()
  for (const t of ['mcp__remote-devices__computer_left_click', 'mcp__remote-devices__computer_type', 'mcp__computer-use__computer_batch']) {
    assert.equal(r.tool(t, {}).decision, 'ask', t)
  }
})

test('gh api writes are caught however the method is spelled, and raising a PR is allowed', () => {
  const r = makeRepo()
  for (const c of ['gh api repos/o/r/releases -f tag_name=v1', 'gh api --method POST repos/o/r/rulesets --input r.json',
    'gh api repos/o/r/pulls/3/merge -X PUT', "gh api graphql -f query='mutation { deleteRef(input: {}) { clientMutationId } }'",
    'gh api repos/o/r/pulls -X PATCH -f state=closed']) assert.equal(r.bash(c), 'deny', c)
  for (const c of ['gh api repos/o/r/pulls -f title=x -f head=b -f base=main -F body=@pr.md', 'gh api -X POST repos/o/r/pulls --input pr.json',
    "gh api repos/o/r/issues/3/assignees -f 'assignees[]=me'", 'gh api repos/o/r/pulls/3/requested_reviewers -f reviewers[]=me',
    'gh api repos/o/r/pulls/3', "gh api graphql -f query='{ viewer { login } }'"]) assert.equal(r.bash(c), 'allow', c)
})
