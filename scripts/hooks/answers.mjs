// PostToolUse on AskUserQuestion: a person answers a gate or intent question with a click, instead of
// typing a command (owner feedback, 29 Oct). The question carries a marker written by "sdlc ask":
// "[gate <feature> <stage> <fingerprint>]" or "[intent <feature>]". The choice is recorded by the
// user-prompt hook, with every check a typed command gets. The pre-tool guard refuses a marked question
// the agent tried to answer itself, and answers inside a subagent are ignored.
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { STAGES, sessionRepo, readState, readStdin, featureDir, detectChecks } from '../lib.mjs'

const input = readStdin()
if (input.tool_name !== 'AskUserQuestion' || input.agent_id) process.exit(0)
const questions = input.tool_input?.questions ?? []
const dir = sessionRepo(input.cwd, questions.map(q => q.question?.match(/\[(?:gate|intent|conflict) ([a-z0-9-]+)[^\]]*\]$/)?.[1]).find(Boolean))

// The answers: in the tool input once the person has answered, or in the tool's result text.
const answers = { ...(input.tool_input?.answers ?? {}), ...(input.tool_response?.answers ?? {}) }
const text = typeof input.tool_response === 'string' ? input.tool_response : JSON.stringify(input.tool_response ?? '')
for (const m of text.matchAll(/\\?"((?:[^"\\]|\\.)+?)\\?"=\\?"((?:[^"\\]|\\.)*?)\\?"/g)) answers[m[1]] ??= m[2]
// A message sent instead of a click comes back as a bracketed placeholder: that is no answer (#76).
const answer = q => {
  const a = answers[q.question]?.trim()
  return a && !/^\[[\s\S]*\]$/.test(a) && !/^user did not answer/i.test(a) ? a : undefined
}
// The question tool advises marking an option "(Recommended)": that mark is dropped from a label that was
// offered, never from what a person typed. Any other suffix the agent put on Approve may be a condition, so
// it is neither a yes nor a no and records nothing.
const offered = q => (q.options ?? []).some(o => o.label?.trim() === answer(q))
const picked = q => (offered(q) ? answer(q).replace(/\s*[([]recommended[)\]]$/i, '') : answer(q))
const isYes = q => /^approve$/i.test(picked(q))
const unclear = q => offered(q) && /^approve\W/i.test(picked(q))
const UNCLEAR = 'the option clicked is not plain "Approve", so nothing was recorded. Ask again with the labels "sdlc ask" gives.'
// A clicked option is kept with its description, which says what the label means (#76).
const withDescription = q => {
  const a = answer(q)
  const d = (q.options ?? []).find(o => o.label === a)?.description?.trim()
  return a && d ? `${a} (${d})` : a
}

const said = []
// Each answer is recorded where its feature's work lives, not in the session's folder (unattended-runs R9).
const record = (prompt, feature) => {
  const hook = path.join(path.dirname(fileURLToPath(import.meta.url)), 'user-prompt.mjs')
  const home = featureDir(dir, feature)
  const r = spawnSync('node', [hook], { cwd: home, input: JSON.stringify({ prompt, cwd: home, session_id: input.session_id }), encoding: 'utf8' })
  said.push(r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext.replace(/^\[ai-sdlc\] /, '') : 'Nothing recorded.')
}
const plain = s => s.replace(/[;\n]+/g, ',').replace(/\s+/g, ' ').trim()

for (const q of questions) {
  const gate = q.question?.match(/\[gate ([a-z0-9-]+) (\d) ([0-9a-f]*)\]$/)
  if (!gate || !answer(q)) continue
  const [, feature, stage, fp] = gate
  const current = readState(featureDir(dir, feature), feature)?.gates?.[stage]
  if (current?.status !== 'waiting' || !current.fingerprint?.startsWith(fp)) {
    said.push(`${STAGES[stage]?.name ?? `Gate ${stage}`} for ${feature}: the question no longer matches what is waiting, so nothing was recorded. Run "sdlc ask ${feature}" again.`)
    continue
  }
  if (unclear(q)) said.push(`${STAGES[stage].name} for ${feature}: ${UNCLEAR}`)
  else record(isYes(q) ? `sdlc approve ${feature} ${stage}` : `sdlc reject ${feature} ${stage} ${plain(picked(q) === 'Send back' ? 'sent back from the question, no reason given' : answer(q))}`, feature)
}

for (const q of questions) {
  // Bound to the open conflict by when it was raised, as a gate question is by its fingerprint (review F4).
  const conflict = q.question?.match(/\[conflict ([a-z0-9-]+) (AC-\d+) (\d+)\]$/)
  const choice = { 'Change the test': 'change', 'Keep the test': 'keep' }[picked(q)]
  if (!conflict || !choice) continue
  const open = readState(featureDir(dir, conflict[1]), conflict[1])?.conflicts?.[conflict[2]]
  if (open?.status !== 'open' || open.at.replace(/\D/g, '') !== conflict[3]) said.push(`The conflict on ${conflict[2]} for ${conflict[1]}: the question no longer matches what is open, so nothing was recorded. Run "sdlc ask ${conflict[1]}" again.`)
  else record(`sdlc settle ${conflict[1]} ${conflict[2]} ${choice}`, conflict[1])
}

// The gate or proof command (#76): Approve records the command the repo itself proposes, recomputed here,
// never one an agent wrote into the question; Other records what the person typed.
for (const q of questions) {
  const m = q.question?.match(/\[check (gate|proof)\]$/)
  if (!m || !answer(q)) continue
  const command = isYes(q) ? detectChecks(dir)?.[`${m[1]}Command`] : answer(q)
  // A command keeps its ";" (plain() would turn it into ","): only line breaks go.
  if (unclear(q)) said.push(`The ${m[1]} check: ${UNCLEAR}`)
  else if (command) record(`sdlc ${m[1]}-command ${command.replace(/\s*\n\s*/g, ' ')}`)
  else said.push(`No ${m[1]} check is proposed for this repo; nothing was recorded.`)
}

const intent = questions.filter(q => /\[intent [a-z0-9-]+\]$/.test(q.question ?? ''))
if (intent.length) {
  const feature = intent[0].question.match(/\[intent ([a-z0-9-]+)\]$/)[1]
  const part = header => intent.find(q => q.header?.toLowerCase() === header)
  const parts = [['change', 'change'], ['smallest', 'smallest'], ['drop if', 'drop if']].map(([h, label]) => [label, part(h) && withDescription(part(h))])
  if (parts.every(([, a]) => a)) record(`sdlc intent ${feature} ${parts.map(([label, a]) => `${label}: ${plain(a)}`).join('; ')}`, feature)
  else said.push(`The intent for ${feature} needs all three answers; nothing was recorded.`)
}

if (said.length) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: `[ai-sdlc] ${said.join(' ')}` } }))
