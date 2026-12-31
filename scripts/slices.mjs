// Is a roadmap slice the right size for one agent, with a done-check of its own (plan-slice-size, issue #182)?
// It runs before a slice starts: the PR line limit finds an oversized slice only once the code is written.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { loadConfig, slicesOf } from './lib.mjs'

// An estimate, from what was measured in December 2026. A session starts at about 25k tokens, and a small feature
// built with this plugin added 40k to 78k to it, mostly its spec, tests and gate output.
const WORK = 60000
// Tool output measured 2.3 characters a token.
const CHARS_PER_TOKEN = 2.3
// A big file is searched and read in parts, so it never counts for more than this.
const FILE_CAP = 10000
// A file that does not exist yet still has to be written.
const NEW_FILE = 3000

// The `quoted` parts of one field: paths and commands hold full stops, which end a field anywhere else.
const quoted = (line, field) => [...(line.match(new RegExp(`${field}:((?:[^.\`]|\`[^\`]*\`)*)`, 'i'))?.[1] ?? '').matchAll(/`([^`]+)`/g)].map(m => m[1].trim()).filter(Boolean)

// Every file a slice names, a folder or a pattern as the files in it, with the tokens each one takes.
function filesOf(dir, names) {
  const sizes = new Map()
  for (const name of names) {
    const r = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', name], { cwd: dir, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
    const found = (r.status === 0 ? r.stdout : '').split('\0').filter(f => f && fs.existsSync(path.join(dir, f)))
    if (!found.length) sizes.set(name, NEW_FILE)
    for (const f of found) sizes.set(f, Math.min(FILE_CAP, Math.ceil(fs.statSync(path.join(dir, f)).size / CHARS_PER_TOKEN)))
  }
  return [...sizes].sort((a, b) => b[1] - a[1])
}

// Why this slice cannot be handed to an agent yet; empty when it can.
export function sliceProblems(dir, text, slug) {
  const slices = slicesOf(text)
  const slice = slices.find(s => s.slug === slug)
  const k = n => `${Math.round(n / 1000)}k`
  const problems = []
  const check = quoted(slice.line, 'Done when').join(' ')
  const same = check && slices.find(s => s.slug !== slug && quoted(s.line, 'Done when').join(' ') === check)
  if (!check) problems.push(`${slug} has no done-check: add "Done when: \`<command>\` passes", a command that proves this slice and no other`)
  if (same) problems.push(`${slug} has the same done-check as ${same.slug}: give it a command that proves this slice and no other`)
  if (!slice.goesLive) problems.push(`${slug} does not say how it goes live on its own: add "Goes live: compatible" or "Goes live: flag <NAME>"`)
  const files = filesOf(dir, quoted(slice.line, 'Files'))
  if (!files.length) problems.push(`${slug} names no files, so its size cannot be judged: add "Files: \`<path>\`, \`<folder>/\`", what it reads or changes`)
  const need = WORK + files.reduce((sum, [, n]) => sum + n, 0)
  const limit = loadConfig(dir).sliceTokens
  if (files.length && need > limit) problems.push(`${slug} needs about ${k(need)} tokens (${k(WORK)} to do the work, ${k(need - WORK)} for ${files.length} files) and the limit is ${k(limit)}: cut it into smaller slices. Biggest: ${files.slice(0, 3).map(([f, n]) => `${f} (${k(n)})`).join(', ')}`)
  return problems
}

// The slices status checks: placed now and not started.
export const waiting = (text, started) => slicesOf(text).filter(s => s.horizon === 'now' && !started(s.slug) && !/Status:\s*(started|shipped|dropped)\b/i.test(s.line)).map(s => s.slug)
