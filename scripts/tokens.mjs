// The tokens one piece of work used, read from the session records Claude Code keeps on this machine
// (~/.claude/projects): one JSON line per message, with its session, branch, time and usage. That format is
// not documented, so a line that does not read as expected is skipped, and no match means no number.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const parts = m => [].concat(m.message?.content ?? []).filter(Boolean)
// A message a person or the harness sent, not a tool's result, a skill's text or a summary: it starts a turn.
const startsTurn = m => m.type === 'user' && !m.isMeta && !m.isSidechain && !m.isCompactSummary && !parts(m).some(c => c.type === 'tool_result')

// What one record file holds that counts here, read once however many pieces of work are asked for.
const cache = new Map()
function readRecords(file) {
  if (cache.has(file)) return cache.get(file)
  const found = []
  cache.set(file, found)
  let text
  try { text = fs.readFileSync(file, 'utf8') } catch { return found }
  for (const line of text.split('\n')) {
    try {
      const m = JSON.parse(line)
      const at = Date.parse(m.timestamp)
      if (!m.sessionId || Number.isNaN(at)) continue
      if (startsTurn(m)) found.push({ session: m.sessionId, at, turn: true })
      if (m.type !== 'assistant' || !m.message?.usage) continue
      const commands = parts(m).map(c => String(c.input?.command ?? '')).filter(c => c.includes('sdlc'))
      found.push({ session: m.sessionId, at, id: m.message.id ?? m.uuid ?? line, branch: m.gitBranch, commands, usage: m.message.usage })
    } catch { /* not a record this reads */ }
  }
  return found
}

function changedSince(projects, since) {
  let names = []
  try { names = fs.readdirSync(projects, { recursive: true }) } catch { /* no records on this machine */ }
  return names.filter(n => n.endsWith('.jsonl')).map(n => path.join(projects, n))
    .filter(f => { try { return fs.statSync(f).mtimeMs >= since } catch { return false } })
}

export function workTokens(state, home = process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), '.claude')) {
  const opened = Date.parse(state.createdAt)
  const closed = state.closedAt ? Date.parse(state.closedAt) : Infinity
  // The CLI run for this work: sdlc or sdlc.mjs, a verb, the lane when there is one, then the slug.
  const ranFor = new RegExp(`\\bsdlc(\\.mjs)?["']?\\s+[a-z-]+\\s+((light|full|bug|task)\\s+)?["']?${state.feature}(?![\\w-])`)
  const sessions = Map.groupBy(changedSince(path.join(home, 'projects'), opened).flatMap(readRecords), r => r.session)
  const sum = { sessions: 0, input: 0, cached: 0, output: 0 }
  // An answer with several parts is written once per part, and a forked session repeats its parent's: count an id once.
  const counted = new Set()
  for (const records of sessions.values()) {
    const did = r => !r.turn && r.at >= opened && r.at <= closed && (r.branch === state.branch || r.commands.some(c => ranFor.test(c)))
    if (!records.some(did)) continue
    // Whole turns: the one that opened the work read the request first, the one that completed it raised the PR.
    let from = -Infinity
    let to = Infinity
    for (const { turn, at } of records) {
      if (turn && at <= opened) from = Math.max(from, at)
      if (turn && at > closed) to = Math.min(to, at)
    }
    sum.sessions++
    for (const { turn, at, id, usage } of records) {
      if (turn || at < from || at >= to || counted.has(id)) continue
      counted.add(id)
      sum.input += (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0)
      sum.cached += usage.cache_read_input_tokens ?? 0
      sum.output += usage.output_tokens ?? 0
    }
  }
  return sum.sessions ? sum : null
}

export function tokensText(t) {
  if (!t) return 'not known: its Claude Code sessions are not on this machine'
  const n = x => x.toLocaleString('en-US')
  return `${n(t.input)} new input, ${n(t.cached)} read from cache, ${n(t.output)} output (${t.sessions} session${t.sessions > 1 ? 's' : ''} on this machine)`
}
