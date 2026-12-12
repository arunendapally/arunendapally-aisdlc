// Run GitHub's CodeQL code-scanning queries locally, before a push, so an alert is fixed before CI finds it.
// The CLI is CODEQL_CLI or codeql on PATH; with neither, the scan is skipped with a line saying so (CI still runs).
// Exit 1 when any result is found. Usage: node scripts/codeql-scan.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SUITE = 'codeql/javascript-queries:codeql-suites/javascript-code-scanning.qls'

// One line per result: rule, file:line and message. Given the files a branch changes, only results in them,
// as CI's CodeQL check fails a PR only on alerts it adds.
export function findings(sarif, changed) {
  return (sarif.runs ?? []).flatMap(run => (run.results ?? []).map(r => {
    const at = r.locations?.[0]?.physicalLocation
    return { file: at?.artifactLocation?.uri ?? '?', line: `${r.ruleId} ${at?.artifactLocation?.uri ?? '?'}:${at?.region?.startLine ?? '?'} ${r.message?.text ?? ''}`.trim() }
  })).filter(f => !changed || changed.includes(f.file)).map(f => f.line)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const cli = process.env.CODEQL_CLI || 'codeql'
  const run = args => spawnSync(cli, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  if (run(['version']).status !== 0) {
    console.log(`CodeQL CLI not found (${cli}): set CODEQL_CLI or put codeql on PATH. Local scan skipped; CI still runs CodeQL.`)
    process.exit(0)
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'codeql-'))
  const db = path.join(work, 'db')
  const sarif = path.join(work, 'results.sarif')
  for (const args of [
    ['database', 'create', db, '--language=javascript-typescript', `--source-root=${root}`, '--overwrite'],
    ['database', 'analyze', db, SUITE, '--format=sarif-latest', `--output=${sarif}`],
  ]) {
    const r = run(args)
    if (r.status !== 0) {
      console.error(`codeql ${args.slice(0, 2).join(' ')} failed:\n${r.stderr.slice(-2000)}`)
      process.exit(1)
    }
  }
  const results = JSON.parse(fs.readFileSync(sarif, 'utf8'))
  fs.rmSync(work, { recursive: true, force: true })
  const diff = spawnSync('git', ['diff', '--name-only', 'origin/main...HEAD'], { cwd: root, encoding: 'utf8' })
  const changed = diff.status === 0 ? diff.stdout.split('\n').filter(Boolean) : undefined
  const found = findings(results, changed)
  const onMain = findings(results).length - found.length
  if (found.length) {
    console.error(`CodeQL found ${found.length} result(s) in files this branch changes:\n- ${found.join('\n- ')}`)
    process.exit(1)
  }
  console.log(`CodeQL: no results in files this branch changes${onMain ? ` (${onMain} already on main)` : ''}.`)
}
