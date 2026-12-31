// The checks that find code problems before a test runs (lint-in-gates). Setup tries each one once and puts the
// ones that pass in the gate: a repo with old findings keeps a gate it can pass.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { toolEnv } from './lib.mjs'

// Fails on every compiler and analyzer warning. A project already built prints none of its warnings, so each run
// builds everything. A newly published package advisory (NU190x) still shows but does not fail: it is not in the
// change under test.
export const STRICT_BUILD = 'dotnet build --no-incremental -warnaserror -warnnotaserror:NU1901,NU1902,NU1903,NU1904'

// The checks for a repo whose tests run with this command: its own lint and type scripts ("npm test" may run them
// already, and one that rewrites files is not a check), Ruff where it is configured, go vet, Clippy, the .NET
// analyzers.
export function buildChecks(dir, tests) {
  const read = f => { try { return fs.readFileSync(path.join(dir, f), 'utf8') } catch { return null } }
  if (tests === 'npm test') {
    const { scripts } = JSON.parse(read('package.json'))
    return ['lint', 'typecheck', 'type-check'].filter(n => scripts[n] && !/--(fix|write)\b/.test(scripts[n]) && !new RegExp(`\\b${n}\\b`).test(`${scripts.pretest} ${scripts.test}`)).map(n => `npm run ${n}`)
  }
  if (tests === 'pytest') return read('ruff.toml') !== null || read('.ruff.toml') !== null || /^\[tool\.ruff\b/m.test(read('pyproject.toml') ?? '') ? ['ruff check --no-fix .'] : []
  return /^go test /.test(tests) ? ['go vet ./...'] : /^cargo test /.test(tests) ? ['cargo clippy --workspace -- -D warnings'] : tests === 'dotnet test' ? [STRICT_BUILD] : []
}

export const gateOf = (checks, tests) => [...checks, checks.includes(STRICT_BUILD) ? `${tests} --no-build` : tests].join(' && ')

// Why this check does not pass here today, in the line that says so, or null when it passes.
export function whyNot(dir, check) {
  if (check === STRICT_BUILD && !fs.readdirSync(dir, { recursive: true }).some(f => /\.(cs|fs|vb)$/.test(f))) return null
  const r = spawnSync(check, { cwd: dir, env: { ...toolEnv(dir), DOTNET_CLI_UI_LANGUAGE: 'en' }, shell: true, encoding: 'utf8', timeout: 300000, maxBuffer: 256 * 1024 * 1024 })
  if (r.status === 0) return null
  const lines = `${r.stdout ?? ''}\n${r.stderr ?? ''}`.split('\n').map(l => l.trim()).filter(Boolean)
  return (lines.find(l => /\berror\b/i.test(l)) ?? lines.pop() ?? 'no output').slice(0, 300)
}
