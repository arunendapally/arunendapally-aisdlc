// The tokens one piece of work used, read from the session records Claude Code keeps on this machine
// (~/.claude/projects): one JSON line per message, with its session, branch, time and usage. That format is
// not documented, so a line that does not read as expected is skipped, and no match means no number.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// A message a person or the harness sent, not a tool's result or a skill's text: it starts a turn.
const startsTurn = m => m.type === 'user' && !m.isMeta && !m.isSidechain && ![].concat(m.message?.content ?? []).some(c => c.type === 'tool_result')

// Every session changed since a time: its turns' start times, and its answers by message id. An answer with
// several parts is written once per part with the same usage, so the id counts it once.
function readSessions(projects, since) {
  const sessions = new Map()
  for (const f of fs.readdirSync(projects, { recursive: true }).filter(n => n.endsWith('.jsonl'))) {
    const full = path.join(projects, f)
    if (fs.statSync(full).mtimeMs < since) continue
    for (const line of fs.readFileSync(full, 'utf8').split('\n')) {
      let m
      try { m = JSON.parse(line) } catch { continue }
      const at = Date.parse(m?.timestamp)
      if (!m?.sessionId || Number.isNaN(at)) continue
      if (!sessions.has(m.sessionId)) sessions.set(m.sessionId, { turns: [], answers: new Map() })
      const s = sessions.get(m.sessionId)
      if (startsTurn(m)) s.turns.push(at)
      if (m.type !== 'assistant' || !m.message?.usage) continue
      const commands = [].concat(m.message.content ?? []).map(c => c.input?.command ?? '')
      const seen = s.answers.get(m.message.id)?.commands ?? []
      s.answers.set(m.message.id, { at, branch: m.gitBranch, commands: [...seen, ...commands], usage: m.message.usage })
    }
  }
  return [...sessions.values()]
}

export function workTokens(state, home = process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), '.claude')) {
  const opened = Date.parse(state.createdAt)
  const closed = state.closedAt ? Date.parse(state.closedAt) : Infinity
  const ranFor = new RegExp(`sdlc[^\\n]*[^\\w-]${state.feature}(?![\\w-])`)
  const sum = { sessions: 0, input: 0, cached: 0, output: 0 }
  let sessions
  try { sessions = readSessions(path.join(home, 'projects'), opened) } catch { return null }
  for (const { turns, answers } of sessions) {
    const all = [...answers.values()]
    const during = all.filter(a => a.at >= opened && a.at <= closed)
    if (!during.some(a => a.branch === state.branch || a.commands.some(c => ranFor.test(c)))) continue
    // Whole turns: the one that opened the work read the request first, the one that completed it raised the PR.
    const from = Math.max(...turns.filter(t => t <= opened), -Infinity)
    const to = Math.min(...turns.filter(t => t > closed), Infinity)
    sum.sessions++
    for (const { usage } of all.filter(a => a.at >= from && a.at < to)) {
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
