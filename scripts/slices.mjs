// Is a roadmap slice the right size for one agent, with its own done-check (plan-slice-size, issue #182)?
// It runs before a slice starts: the PR line limit finds an oversized slice only once the code is written.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { DEFAULT_CONFIG, loadConfig, slicesOf } from './lib.mjs'

// An estimate, from what was measured in December 2026. A session starts at about 25k tokens, and a small feature
// built with this plugin added 40k to 78k to it, mostly its spec, tests and gate output.
const WORK = 60000
// Tool output measured 2.3 characters a token.
const CHARS_PER_TOKEN = 2.3
// A big file is searched and read in parts, so it never counts for more than this.
const FILE_CAP = 10000
// A file that does not exist yet still has to be written.
const NEW_FILE = 3000

// The text of one field. Its label counts only at the start or after a full stop, so "uploads files: x" in the
// description is not the field; paths and commands in backticks hold full stops, which end a field anywhere else.
const field = (line, label) => line.match(new RegExp(`(?:^|\\.\\s+)${label}:\\s*((?:[^.\`]|\`[^\`]*\`)*)`, 'i'))?.[1] ?? ''
const written = v => v && !/^<.*>$/.test(v)

// The tokens one file takes to read: a binary is looked at, not read, and a submodule is a folder of its own.
function tokensOf(file) {
  const stat = fs.statSync(file)
  if (!stat.isFile()) return FILE_CAP
  if (fs.readFileSync(file).subarray(0, 8000).includes(0)) return 0
  return Math.min(FILE_CAP, Math.ceil(stat.size / CHARS_PER_TOKEN))
}

// Every file a slice names, biggest first, a folder or a pattern as the files in it. "missing" is a folder or a
// pattern that matches nothing: it could hide any size, where a plain path is a file still to be written.
function filesOf(dir, names) {
  const sizes = new Map()
  const missing = []
  for (const name of names) {
    const r = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', `:(literal)${name}`, `:(glob)${name}`], { cwd: dir, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
    const found = (r.status === 0 ? r.stdout : '').split('\0').filter(f => f && fs.existsSync(path.join(dir, f)))
    if (!found.length && /[*?[\]{}]|\/$|^\//.test(name)) missing.push(name)
    else if (!found.length) sizes.set(name, NEW_FILE)
    for (const f of found) sizes.set(f, tokensOf(path.join(dir, f)))
  }
  return { files: [...sizes].sort((a, b) => b[1] - a[1]), missing }
}

// Why this slice cannot be handed to an agent yet; empty when it can.
export function sliceProblems(dir, text, slug) {
  const slice = slicesOf(text).find(s => s.slug === slug)
  const k = n => `${Math.round(n / 1000)}k`
  const problems = []
  if (!written(field(slice.line, 'Done when').match(/^`([^`]+)`/)?.[1].trim())) problems.push(`${slug} has no done-check: add "Done when: \`<command>\` passes", on the same line and with its backticks, a command that proves this slice and no other`)
  if (!/^(compatible\b|flag\s+[^\s<]|after\b)/i.test(slice.goesLive)) problems.push(`${slug} does not say how it goes live on its own: add "Goes live: compatible" or "Goes live: flag <NAME>"`)
  const names = [...field(slice.line, 'Files').matchAll(/`([^`]+)`/g)].flatMap(m => m[1].split(',')).map(n => n.trim().replaceAll('\\', '/')).filter(written)
  const { files, missing } = filesOf(dir, names)
  if (!names.length) problems.push(`${slug} names no files, so its size cannot be judged: add "Files: \`<path>\`, \`<folder>/\`", on the same line and with their backticks, what it reads or changes`)
  if (missing.length) problems.push(`${slug} names ${missing.join(', ')}, which matches nothing here: correct it, or name the new files one by one`)
  const need = WORK + files.reduce((sum, [, n]) => sum + n, 0)
  // A limit that is not a number would switch the check off.
  const set = loadConfig(dir).sliceTokens
  const limit = Number.isFinite(set) && set > 0 ? set : DEFAULT_CONFIG.sliceTokens
  if (need > limit) problems.push(`${slug} needs about ${k(need)} tokens (${k(WORK)} to do the work, ${k(need - WORK)} for ${files.length} files) and the limit is ${k(limit)}: cut it into smaller slices. Biggest: ${files.slice(0, 3).map(([f, n]) => `${f} (${k(n)})`).join(', ')}`)
  return problems
}

// The slices status checks: placed now and not started.
export const waiting = (text, started) => slicesOf(text).filter(s => s.horizon === 'now' && !started(s.slug) && !/Status:\s*(started|shipped|dropped)\b/i.test(s.line)).map(s => s.slug)

// The capability whose roadmap lists this slug as work still to do, for a start that does not name it.
export function roadmapOf(dir, slug) {
  const specs = path.join(dir, loadConfig(dir).specsDir)
  const lists = c => {
    const file = path.join(specs, c, 'slices.md')
    return fs.existsSync(file) && slicesOf(fs.readFileSync(file, 'utf8')).some(s => s.slug === slug && !/Status:\s*(shipped|dropped)\b/i.test(s.line))
  }
  return fs.existsSync(specs) ? fs.readdirSync(specs).find(lists) : undefined
}
