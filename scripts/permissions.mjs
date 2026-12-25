// Claude Code permission rules for a repo that runs the plugin (guard-permissions). Hard limits live where
// Claude Code keeps every other limit: deny what a PR cannot undo (a leaked secret, rewritten history, a
// deploy, a publish, a merge, an agent loosening its own limits), ask before an edit of CI, ownership, agent
// config and high-risk paths. Plugins cannot ship permission rules, so sdlc init-repo writes them into the
// repo's .claude/settings.json; the pre-tool hook keeps only what a rule cannot say, such as secret scanning.
import fs from 'node:fs'
import path from 'node:path'

// A deny rule takes no exception, so the env files are named: a wildcard would also refuse .env.example.
const ENV_FILES = ['local', '*.local', 'dev', 'development', 'test', 'staging', 'prod', 'production'].map(e => `**/.env.${e}`)
const SECRET_FILES = ['**/.env', ...ENV_FILES, '**/*.pem', '**/*.key', '**/id_rsa*']

// The rules for a repo, from its merged config: its protected branches and its high-risk paths.
export function permissionRules(cfg) {
  const deny = [
    ...SECRET_FILES.map(p => `Read(${p})`), 'Read(~/.ssh/**)', 'Read(~/.aws/**)',
    ...SECRET_FILES.map(p => `Edit(${p})`),
    // An agent never changes its own limits: the change would take effect before any review.
    'Edit(.claude/settings.json)', 'Edit(.claude/settings.local.json)',
    'Bash(git push --force:*)', 'Bash(git push -f:*)', 'Bash(git push --force-with-lease:*)',
    // Exact forms, so a branch whose name only starts with "main" is never refused.
    ...cfg.protectedBranches.flatMap(b => [`Bash(git push origin ${b})`, `Bash(git push -u origin ${b})`, `Bash(git push origin HEAD:${b})`]),
    'Bash(gh pr merge:*)', 'Bash(gh release create:*)', ...['npm publish', 'pnpm publish', 'yarn publish', 'yarn npm publish', 'cargo publish', 'poetry publish', 'uv publish', 'hatch publish', 'flit publish', 'twine upload', 'gem push', 'dotnet nuget push'].map(c => `Bash(${c}:*)`), 'Bash(terraform apply:*)',
    'Bash(kubectl apply:*)', 'Bash(kubectl delete:*)', 'Bash(helm install:*)', 'Bash(helm upgrade:*)',
  ]
  const ask = [...new Set([
    'Edit(.github/workflows/**)', 'Edit(.github/CODEOWNERS)', 'Edit(CODEOWNERS)', 'Edit(.claude/agents/**)', 'Edit(.claude/hooks/**)', 'Edit(.mcp.json)',
    ...(cfg.highRiskPaths ?? []).map(p => `Edit(${p})`),
  ])]
  return { deny, ask }
}

// Adds the missing rules to .claude/settings.json and keeps everything already there (R7). Returns the
// rules it added; a file that is not JSON is left alone and reported, never overwritten.
export function writePermissions(dir, cfg) {
  const file = path.join(dir, '.claude', 'settings.json')
  let settings = {}
  if (fs.existsSync(file)) {
    try {
      settings = JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch (e) {
      return { file, error: `${path.relative(dir, file)} is not valid JSON (${e.message.split('\n')[0]}), so no permission rules were added. Fix it and run sdlc init-repo again.` }
    }
  }
  const rules = permissionRules(cfg)
  const permissions = { ...(settings.permissions ?? {}) }
  const added = []
  for (const kind of ['deny', 'ask']) {
    const have = Array.isArray(permissions[kind]) ? permissions[kind] : []
    const missing = rules[kind].filter(r => !have.includes(r))
    if (missing.length) permissions[kind] = [...have, ...missing]
    added.push(...missing.map(r => `${kind} ${r}`))
  }
  if (added.length) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify({ ...settings, permissions }, null, 2) + '\n')
  }
  return { file, added }
}
