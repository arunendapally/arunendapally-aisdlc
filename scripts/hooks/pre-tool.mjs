// PreToolUse: fast local guardrails. GitHub rulesets and required checks stay the real
// enforcement; this only makes a breach fail sooner, inside the session.
// A denial is an answer, not a failed check (ADR-0004, failure F1): each one says so, they are counted
// per session by the rule that fired, and past denialCap the session may only read until a human types.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { DEFAULT_CONFIG, ENV_TEMPLATE, root, git, gitOk, configFile, loadConfig, isPaused, isProbe, matches, denied, relPath, readStdin, audit, runtimePath, sessionRepos, SECRET } from '../lib.mjs'
import { segments, commands } from '../segments.mjs'

// What is allowed instead, per guard, so a refusal says where to go (issue #62, item 3).
const INSTEAD = {
  'push-protected': 'Instead: push the feature branch and open a PR (gh pr create).',
  'force-push': 'Instead: merge the base branch into yours and push normally.',
  'human-action': 'Instead: give the person the command. A repo can let agents run it by listing a pattern in "bashAllow" in .ai-sdlc/config.json (a person edits that file).',
  'guardrail-command': 'Instead: change feature state only through sdlc.mjs; a person edits guardrail, CI and ownership files.',
  'guardrail-file': 'Instead: change feature state through sdlc.mjs; a person edits guardrail files.',
  production: 'Instead: read-only probes (get, list, describe, logs) are allowed.',
  'delete-outside': 'Instead: delete inside the repo you work in, or give the person the command.',
}
const ANSWER = 'This is a final answer, not an error: do not retry, rephrase, wrap it in a script or reach for another tool. Give the user the command once if one is needed, then stop.'

const input = readStdin()
// Claude Code runs the tool when this hook crashes, so a crash (a state file with conflict markers, say)
// would switch every guard off. Fail closed instead: only reads go ahead (config-fail-closed).
process.on('uncaughtException', e => {
  if (!['Read', 'Glob', 'Grep'].includes(input.tool_name)) {
    console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: `[ai-sdlc] The guard failed (${String(e?.message ?? e).split('\n')[0]}), so only reads are allowed. A person fixes the cause. (guard: guard-error)` } }))
  }
  process.exit(0)
})
let dir = root(input.cwd)
let cfg = loadConfig(dir)
const tool = input.tool_name
const ti = input.tool_input ?? {}
const session = input.session_id ?? 'default'

// Denials per session and rule, reset by the user-prompt hook whenever a human types.
// Above its repos a session counts in each of them, so a reply that arrives in the repo finds the hold (issue #155).
const repos = sessionRepos(input.cwd)
const denialsFiles = repos.map(d => runtimePath(d, 'denials.json'))
const readDenials = f => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'))
  } catch {
    return {}
  }
}

// bypassPermissions is the person deciding no guard should stop this session (ADR-0006). Only their
// own pause still does. Every bypassed refusal is audited, so the PR review sees what passed.
const mode = input.permission_mode
// A refusal of a read is not counted towards the hold (unattended-runs R2): a large file read whole, by
// any tool, and a shell command made only of reads. A try at a secret is always counted, so the hold
// still stops an agent that keeps trying another way in.
let counts = true
const ALWAYS_COUNTED = ['secret', 'secrets-file', 'production']
// Read verbs end at whitespace or the end, so "cat.sh" and "git diff-x" are not reads.
const READS = /^(cat|grep|rg|head|tail|less|jq|type|ls|stat|wc|Get-Content|Select-String)(?=\s|$)/i
const SED_PRINT = /^sed\s+-n\s+(['"]?)\d+(,\d+)?p\1(\s+[^\s'"]+)+$/
const noWrite = t => !/[>`]|\$\(|[<>]\(|<<</.test(t.replace(/(^|[ \t])([12&]?>[ \t]*\/dev\/null|2>&1)(?=[ \t]|$)/g, ' '))
const decide = (permissionDecision, reason, rule) => {
  if (mode === 'bypassPermissions' && rule !== 'paused') {
    audit(dir, { event: 'pre-tool', tool, decision: 'bypassed', would: permissionDecision, reason, rule, mode, session })
    process.exit(0)
  }
  audit(dir, { event: 'pre-tool', tool, decision: permissionDecision, reason, rule, session })
  let text = `${reason} (guard: ${rule})${INSTEAD[rule] ? ` ${INSTEAD[rule]}` : ''}`
  // On a feature branch only a security refusal holds the session (ADR-0009): the PR review is the gate.
  const feature = () => !cfg.protectedBranches.includes(git('rev-parse --abbrev-ref HEAD', dir))
  if (permissionDecision === 'deny' && (rule === 'read-slices' || ((!counts || feature()) && !ALWAYS_COUNTED.includes(rule)))) text = `${text} ${ANSWER}`
  else if (permissionDecision === 'deny' && rule !== 'held') {
    const n = 1 + Math.max(...denialsFiles.map(f => readDenials(f)[session]?.[rule] ?? 0))
    for (const f of denialsFiles) {
      const all = readDenials(f)
      all[session] = { ...all[session], [rule]: n }
      fs.mkdirSync(path.dirname(f), { recursive: true })
      fs.writeFileSync(f, JSON.stringify(all, null, 2) + '\n')
    }
    text = n >= cfg.denialCap
      ? `${text} Refused ${n} times this session: hand back to the user now. Until they reply, only reading is allowed.`
      : `${text} ${ANSWER}`
  }
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision, permissionDecisionReason: `[ai-sdlc] ${text}` } }))
  process.exit(0)
}
const deny = (reason, rule) => decide('deny', reason, rule)
const ask = (reason, rule) => decide('ask', reason, rule)

// Whether a command the line runs matches a config pattern; text that may be a command has to start with it.
const runsPattern = (r, p) => {
  const m = r.text.match(new RegExp(p, 'i'))
  return m && (!r.strict || m.index === 0)
}

// Paused or held, a session reads only what is local: a URL or a search query can carry data out.
const READ_ONLY = ['Read', 'Glob', 'Grep', 'ToolSearch', 'TodoWrite']
if (cfg.configError && !READ_ONLY.includes(tool)) deny(cfg.configError, 'config-broken')
if (!READ_ONLY.includes(tool) && [dir, ...repos].some(isPaused)) {
  deny('Agents are paused by a human (.ai-sdlc/PAUSED). Stop and wait for "sdlc resume".', 'paused')
}
// A session refused denialCap times by one rule is held: it hands back instead of trying another way.
// What reaches the person stays open while held: the question tool (#76), and in a Claude project the thread's own
// message, card and checklist, or the person sees only silence (#155).
const REACHES_PERSON = /^(AskUserQuestion|mcp__hearthbot__(post_message|request_decision|update_progress_checklist|react|no_reply_needed))$/
const held = denialsFiles.flatMap(f => Object.entries(readDenials(f)[session] ?? {})).find(([, n]) => n >= cfg.denialCap)
if (held && !READ_ONLY.includes(tool) && !REACHES_PERSON.test(tool)) {
  deny(`This session was refused ${held[1]} times by the "${held[0]}" guard and is waiting for the user. Tell them what you need, then stop.`, 'held')
}

// The default is judged on the action alone, and never on a read; a repo's own pattern on the whole name.
const mcpAction = tool.split('__').pop()
const mcpHuman = () => (!new RegExp(DEFAULT_CONFIG.mcpSafePattern).test(tool) && !new RegExp(cfg.mcpReadPattern).test(mcpAction[0]?.toLowerCase() + mcpAction.slice(1)) && new RegExp(DEFAULT_CONFIG.mcpDenyPattern, 'i').test(mcpAction)) ||
  (cfg.mcpDenyRepoPattern && new RegExp(cfg.mcpDenyRepoPattern, 'i').test(tool))
if (tool.startsWith('mcp__') && mcpHuman() && !cfg.mcpAllow.includes(tool)) {
  deny(`${tool} looks like it merges, deploys or changes settings. That is a human action; add it to mcpAllow in .ai-sdlc/config.json only if it is safe.`, 'mcp')
}
// A gate or intent question is the person's to answer: one that arrives already answered is the agent's.
if (tool === 'AskUserQuestion' && ti.answers && Object.keys(ti.answers).length && (ti.questions ?? []).some(q => /\[(gate|intent|conflict|check) [a-z0-9-]+[^\]]*\]$/.test(q.question ?? ''))) {
  deny('A gate, intent, conflict or check question is answered by the person, never filled in by an agent. Ask it without answers.', 'answer-for-person')
}
// A tool that runs a command elsewhere (a terminal, a remote shell) runs it all the same.
if (tool.startsWith('mcp__') && typeof ti.command === 'string' && !cfg.mcpAllow.includes(tool)) {
  const hit = commands(ti.command, () => true).some(r => cfg.deployPatterns.some(p => runsPattern(r, p)))
  if (hit) deny(`"${ti.command.slice(0, 60)}" merges, deploys, changes settings or records a human decision, through ${tool}. A human runs it.`, 'human-action')
}
if (tool.startsWith('mcp__') && new RegExp(cfg.mcpAskPattern, 'i').test(tool.split('__').pop()) && !cfg.mcpAllow.includes(tool)) {
  ask(`${tool} acts in a browser, where pages are content anyone can fill and data can leave. A person approves it, or lists it in mcpAllow in .ai-sdlc/config.json.`, 'mcp-browser')
}

// Reading order (failure F2): a large file is read in slices, so the context goes to what governs.
// An image, a PDF or any other binary cannot be read in slices, so it is never refused (guard-friction).
// Project uploads have no extension, so the first bytes decide: a NUL byte or a known image or PDF header.
const BINARY_EXT = /\.(png|jpe?g|gif|webp|bmp|ico|tiff?|heic|avif|pdf|ipynb|zip|gz|tgz|7z|jar|wasm|woff2?|ttf|otf|mp[34]|mov|wav|exe|dll|so|dylib|bin)$/i
const isBinary = full => {
  if (BINARY_EXT.test(full)) return true
  const fd = fs.openSync(full, 'r')
  try {
    const head = Buffer.alloc(8000)
    const n = fs.readSync(fd, head, 0, head.length, 0)
    const b = head.subarray(0, n)
    return b.includes(0) || ['\x89PNG', '\xFF\xD8\xFF', 'GIF8', '%PDF', 'RIFF'].some(m => b.subarray(0, m.length).equals(Buffer.from(m, 'binary')))
  } finally {
    fs.closeSync(fd)
  }
}
const tooBig = full => {
  try {
    const stat = fs.statSync(full)
    if (!stat.isFile() || isBinary(full)) return null
    const lines = stat.size > cfg.maxReadBytes ? Infinity : fs.readFileSync(full, 'utf8').split('\n').length
    return stat.size > cfg.maxReadBytes || lines > cfg.maxReadLines ? { size: stat.size, lines } : null
  } catch {
    return null
  }
}
const sliceAdvice = (file, big) => `${file} is ${big.lines === Infinity ? `${Math.round(big.size / 1024)}KB` : `${big.lines} lines`}: read the implementation that governs it first, then this file in slices, for example Read with offset 1 and limit 200, or Grep for what you need.`
if (tool === 'Read' && ti.file_path && ti.limit === undefined && ti.offset === undefined && ti.pages === undefined) {
  const big = tooBig(path.resolve(dir, ti.file_path))
  if (big) deny(sliceAdvice(relPath(dir, ti.file_path), big), 'read-slices')
}

// The repo an action targets judges it (F-4 of the calculator run): a write into another repo, or a
// command that starts by changing into one, uses that repo's branch and rules, not the session's. A worktree
// inside the session's repo (.claude/worktrees/<slug>) is judged by its own too.
const WRITES = ['Write', 'Edit', 'MultiEdit', 'NotebookEdit']
const outside = p => {
  const r = path.relative(dir, p)
  return r.startsWith('..') || path.isAbsolute(r)
}
const repoAt = p => {
  while (!fs.existsSync(p) && path.dirname(p) !== p) p = path.dirname(p)
  return git('rev-parse --show-toplevel', p)
}
let at = dir
let cwdNow = input.cwd ?? dir
const file = WRITES.includes(tool) ? path.resolve(dir, ti.file_path ?? ti.notebook_path ?? '') : ''
// The plugin's runtime state lives in the shared .git of the main checkout, outside a worktree, so it is
// judged by its own path: the kept requests there are a person's words (request-as-intent).
if (file && /[\\/]\.git[\\/]ai-sdlc([\\/]|$)/i.test(file)) deny(`${file} is the plugin's own state (what people asked for, denials). Agents cannot write it.`, 'guardrail-file')
// Claude's settings, in the home folder too: a loosened permission takes effect before any review.
if (file && /[\\/]\.claude[\\/]settings[^\\/]*\.json$/i.test(file)) deny(`${file} is Claude's own settings. Agents cannot change their own limits.`, 'guardrail-file')
// Where the file is on disk: a folder on the way may be a link.
const real = p => {
  let there = p
  while (!fs.existsSync(there) && path.dirname(there) !== there) there = path.dirname(there)
  return path.join(fs.realpathSync(there), path.relative(there, p))
}
// Every repo a file is in answers for it: one made inside a guarded folder takes nothing from the one around it.
const owners = []
if (file) {
  for (let o = repoAt(path.dirname(file)); o; o = path.dirname(o) !== o && repoAt(path.dirname(o))) {
    if ([path.join(o, 'specs'), path.join(o, '.ai-sdlc'), configFile(o)].some(f => fs.existsSync(f))) owners.push(o)
  }
  if (outside(file)) {
    if (!owners.length) process.exit(0)
    at = dir = owners[0]
    cfg = loadConfig(dir)
  }
  const paused = [dir, ...owners].find(isPaused)
  if (paused) deny(`${paused} is paused by a human (.ai-sdlc/PAUSED). Stop and wait for "sdlc resume".`, 'paused')
}
const cd = (tool === 'Bash' || tool === 'PowerShell') && (ti.command ?? '').match(/^\s*(?:cd|Set-Location)\s+(?:-Path\s+)?(?:"([^"]+)"|'([^']+)'|([^\s;&|]+))\s*(?:&&|;)/i)
if (cd) {
  // Git Bash on Windows writes C:\Code as /c/Code.
  let to = cd[1] ?? cd[2] ?? cd[3]
  if (process.platform === 'win32') to = to.replace(/^\/([a-z])(?=\/|$)/i, '$1:')
  to = path.resolve(input.cwd ?? dir, to)
  cwdNow = to
  // A worktree nested in this checkout (.claude/worktrees/<slug>) has its own branch: judge that one.
  const top = repoAt(to)
  if (outside(to) || (top && path.resolve(top) !== path.resolve(dir))) at = top || to
}
const atCfg = at === dir ? cfg : loadConfig(at)
const branch = git('rev-parse --abbrev-ref HEAD', at)
// The files a shell segment writes, moves or deletes (review F2): a redirect's target, sed -i, cp or
// Copy-Item's destination, and every argument of mv, rm, tee, touch, truncate and their PowerShell names.
const unquote = a => (/^("(\\[^]|[^"\\])*"|'[^']*')$/.test(a) ? a.slice(1, -1) : a.replace(/["']/g, ''))
const toolName = a => a.replace(/^\\/, '').replace(/^.*[\\/]/, '').replace(/\.(exe|cmd)$/i, '').toLowerCase()
// The command a segment calls, as words: a bracket or a backtick outside quotes parts words, so "(rm" is rm,
// and what only stands before a command (sudo, an assignment, a shell keyword) is dropped. The targets of its
// redirects come apart, and a ">" inside quotes is text.
const called = t => {
  const targets = []
  const rest = t.replace(/\\\r?\n/g, ' ').replace(/"(?:\\[^]|[^"\\])*"|'[^']*'|\\[^]|<>?|(?:(?<!\S)\d|&)?>>?[|&]?\s*((?:"[^"]*"|'[^']*'|[^\s;&|()"'])+)/g, (m, to) => {
    // A $( ) in double quotes runs, unless it only feeds a heredoc of text to a message.
    if (m[0] === '"' && /(?<!\\)(\$\(|`)/.test(m) && !m.includes('<<')) targets.push(...called(m.slice(1, -1)).targets)
    if (to) targets.push(unquote(to))
    return to ? ' ' : m
  })
  const all = (rest.match(/(?:"(?:\\[^]|[^"\\])*"|'[^']*'|\\[^]|[^\s()`"'])+/g) ?? []).map(unquote)
  const start = all.findIndex(a => !/^(sudo|command|builtin|exec|env|time|nohup|if|then|else|while|until|do|\{|!|-\S*|\w+=.*[^$])$/.test(a))
  return { w: start < 0 ? [] : all.slice(start), targets }
}
const shellWrites = t => {
  const { w, targets: out } = called(t)
  const name = toolName(w[0] ?? '')
  if (/^(mv|rm|tee|touch|truncate|move-item|remove-item|set-content|add-content|out-file)$/.test(name)) out.push(...w.slice(1))
  // sed -i writes its files, not its script: the script is the first operand, unless -e or -f gave it. The
  // script's own w command writes the file after it, and e runs it.
  if (name === 'sed') {
    const given = w.some(a => /^(-e|-f|--expression|--file)/.test(a))
    const ops = w.slice(1).filter((a, i, all) => !a.startsWith('-') && !/^(-e|-f|--expression|--file)$/.test(all[i - 1] ?? ''))
    const files = given ? ops : ops.slice(1)
    if (w.some(a => /^(-i|--in-place)/.test(a))) out.push(...files)
    for (const s of w.slice(1).filter(a => !files.includes(a))) out.push(...[...s.matchAll(/(?:^|[^A-Za-z])[we]\s*([^\s;}]+)/g)].map(m => m[1]))
  }
  // A .json copied into a folder lands there under its own name.
  if (/^(cp|mv|ln|install|rsync|copy-item|move-item)$/.test(name)) {
    const ops = w.slice(1).filter(a => !a.startsWith('-'))
    const to = ops.pop() ?? ''
    out.push(to, ...ops.filter(a => /\.json$/i.test(a)).map(a => `${to}/${a.replace(/^.*[\\/]/, '')}`))
  }
  return out
}
// A one-line program writes whatever it names, out of sight of the checks above (unattended-runs R10): any
// interpreter, however it is reached (env, VAR=x, a path, a version), fed code by a flag or a heredoc.
// A path the program builds from pieces is not seen here; the Verify proof's file hashes still catch it.
const INTERPRETER = /^(?:env\s+)?(?:\w+=\S*\s+)*(?:(?:npx|bunx|pnpm\s+(?:dlx|exec)|yarn\s+dlx)\s+)?(?:\S*[\\/])?(node|deno|bun|python[\d.]*|py|ruby|perl|sh|bash|zsh|pwsh|powershell)(\.exe)?(\s|$)/i
const inlineProgram = p => INTERPRETER.test(p.text) && (/\s-[a-z]{0,3}[epc](\s|$)/.test(p.text) || /\s(--eval|--print|-Command|eval)(\s|=|$)/i.test(p.text) || p.heredocs.length > 0)
// What a segment deletes as a tree (unattended-runs R12), as [path, may it be the repo root]. Any deleter the
// segment names counts, wherever it stands (xargs rm, sudo rm, npx rimraf); one with no path it names
// deletes what it is fed, which the guard cannot see, so its path is '' and it is refused.
const DELETERS = ['rm', 'rmdir', 'rd', 'del', 'erase', 'rimraf', 'remove-item', 'ri']
const treeDeletes = (t, unsure) => {
  const { w } = called(t)
  // find walks a tree: its paths come before its first expression. A name filter means it deletes matches.
  if (toolName(w[0] ?? '') === 'find' && w.some(a => a === '-delete' || /^-exec(dir)?$/.test(a))) {
    const end = w.findIndex((a, i) => i > 0 && /^[-(!\\]/.test(a))
    const paths = w.slice(1, end === -1 ? w.length : end)
    const filtered = w.some(a => /^-(i?(name|path)|empty)$/.test(a))
    return (paths.length ? paths : ['.']).map(x => [x, filtered])
  }
  // git clean removes what git does not track, in the repo it is pointed at: the root is its usual target.
  // Mirroring tools delete in their destination; git worktree remove deletes a worktree's folder.
  const operands = w.filter(a => !a.startsWith('-'))
  if (toolName(w[0] ?? '') === 'rsync' && w.some(a => /^--del/.test(a))) return [[operands.length > 2 ? operands.at(-1) : '', false]]
  if (toolName(w[0] ?? '') === 'robocopy' && w.some(a => /^\/(mir|purge)$/i.test(a))) return [[w.filter(a => !a.startsWith('/'))[2] ?? '', false]]
  // Without --force git removes only a clean worktree, so that one is judged in the repo a cd enters (#76).
  if (toolName(w[0] ?? '') === 'git' && w.includes('worktree') && w.includes('remove')) return [[operands[operands.indexOf('remove') + 1] ?? '', false, !w.some(a => /^(-f|--force)$/.test(a))]]
  if (toolName(w[0] ?? '') === 'git' && w.includes('clean')) return [[w.includes('-C') ? w[w.indexOf('-C') + 1] ?? '' : '.', true]]
  // These carry a message, and quotes inside its $( ) can leave the message's own words bare here. A line the
  // guard could not split is one segment, so what follows the message is in it and is judged.
  if (!unsure && (toolName(w[0] ?? '') === 'gh' || (toolName(w[0] ?? '') === 'git' && w.some(a => /^(commit|tag|merge|notes)$/.test(a))))) return []
  const at = w.findIndex(a => DELETERS.includes(toolName(a)))
  if (at === -1) return []
  const args = w.slice(at + 1)
  const flag = a => /^-/.test(a) || /^\/[sq]$/i.test(a)
  const recursive = toolName(w[at]) === 'rimraf' || args.some(a => /^-[fiRrdvI]*[rR][fiRrdvI]*$/.test(a) || /^--rec/.test(a) || /^-r(e(c(u(r(s(e)?)?)?)?)?)?(:\S*)?$/i.test(a) || /^\/s$/i.test(a))
  if (!recursive) return []
  const paths = args.filter(a => a && !flag(a))
  const isFed = w.some(a => /^(xargs|parallel)$/.test(a))
  // rimraf with no path and nothing fed to it is a package's name (npm uninstall rimraf).
  if (!paths.length && toolName(w[at]) === 'rimraf' && !isFed) return []
  // With -I a fed name lands where the command puts it: inside dist for dist/{}.
  const placed = w.some(a => /^-I/.test(a)) && paths.every(a => /\w\/[^{}]*\{\}/.test(a))
  return (paths.length && (!isFed || placed) ? paths : ['']).map(x => [x, false])
}
// Stands for the new folder mktemp made: the agent's own scratch, wherever it is. Alone or with plain names
// after it, never a glob or "..", which an empty variable would turn on the root folder.
const FRESH = '\0'
const isFresh = p => /^\0(\/(?!\.\.?(\/|$))[\w.-]+)*$/.test(p)
// Where a path is, or null when the guard cannot tell (empty, a variable or a tilde form it cannot see, a
// relative path after a move, or a Windows path on another system): such a delete is refused.
const whereIs = (t, base) => {
  if (!t) return null
  let p = t.replace(/^(~|\$HOME|\$\{HOME\}|\$env:USERPROFILE|%USERPROFILE%)(?=[\\/]|$)/i, os.homedir())
  if (/[$`%~]/.test(p) || p.includes(FRESH) || (!base && !path.isAbsolute(p))) return null
  if (process.platform === 'win32') p = p.replace(/^\/([a-z])(?=\/|$)/i, '$1:')
  else if (/^[A-Za-z]:[\\/]/.test(p)) return null
  else p = p.replace(/\\/g, '/')
  // No base is known after a second cd, and on Windows an absolute path with no drive still needs one.
  return path.resolve(base ?? '', p)
}

// PowerShell's own quoting, put the way the checks read it: a here-string (@' to '@, each on a line of its own) is
// one string, whatever quotes it holds; a backtick is text in single quotes and in a comment, and elsewhere joins
// two lines or escapes a quote. One that is never closed is left as it is.
const POWERSHELL = /@(['"])\r?\n([^]*?)(\r?\n\1@|$)|'[^']*'|(?<![^\s;|&(){}])#[^\n]*|"(?:`[^]|[^"`])*"|`(?:\r?\n|["'`$])/g
const plainPowerShell = t => t.replace(POWERSHELL, (all, q, text, end) => {
  if (q) return end ? q + text.replaceAll(q, '') + q : all
  if (all[0] === '#') return ''
  return all[0] === "'" ? all : all.replace(/`(\r?\n|["'`$])/g, ' ')
})

// A secrets file is refused to a command that reads, copies, sends, stages or writes it, not to one that names it.
const SECRET_FILE = /(^|[=@:,/\\])(\.env([.*:{]\S*)?|id_(rsa|dsa|ecdsa|ed25519)\*?|[^\s/\\:=]*\.pem)(:\S*)?$/i
const isSecretFile = w => SECRET_FILE.test(w) && !new RegExp(`\\.(${ENV_TEMPLATE}|pub)(\\.(bak|old|orig)|~)?$`, 'i').test(w)
const NAMES_ONLY = /^(echo|printf|write-\w+|ls|stat|test|\[\[?|find(?!.* -(exec|ok|delete))|mkdir|git (check-\w+|ls-files|status|reset|log(?!.* -(p|u|-patch)\b)|(rm|restore)\b.* --(cached|staged)))(\s|$)/
const readsSecrets = r => {
  if ([...r.ins, ...r.outs, ...r.paths].some(isSecretFile)) return true
  if ((NAMES_ONLY.test(r.text) && !r.fed) || (r.strict && !r.known)) return false
  // A message, a title, an exclusion and what a search looks for are text.
  const text = /^(git|gh)$/.test(r.tool) ? /^(-\w*m|-[btSG]|--(message|body|title|notes|subject|grep))$/ : /^(-e|--regexp|--(exclude|ignore)\S*)$/
  const args = [...r.args, ...r.flags].filter((a, i, all) => !/^--(exclude|ignore)/.test(a) && !text.test(all[i - 1] ?? ''))
  const search = /^(e|f)?grep$|^(rg|sed|jq|yq)$/.test(r.tool) || (r.tool === 'git' && args[0] === 'grep' && args.shift())
  if (search && !r.args.some(a => /^(-e|--regexp)/.test(a))) args.splice(args.findIndex(a => !a.startsWith('-')), 1)
  return args.some(isSecretFile)
}

if (tool === 'Bash' || tool === 'PowerShell') {
  const c = tool === 'PowerShell' ? plainPowerShell(ti.command ?? '') : ti.command ?? ''
  // Judges each segment with the folder it runs in and a reader of the variables set before it. One leading cd
  // is followed; after any other move the folder is unknown (null). A variable is read only when the whole
  // command sets it once, to a plain literal or to mktemp. What sh -c or eval is handed is walked the same way.
  const MOVES = /^(cd|chdir|pushd|popd|set-location|push-location|pop-location|sl)$/i
  const setOnce = n => (c.match(new RegExp(`(?:\\b(?:read|for|select|unset|getopts|mapfile|readarray|let|printf\\s+-v)\\b[^;&|\\n]{0,200}(?<![\\w$]|\\$\\{)${n}\\b|(?<![\\w$]|\\$\\{)${n}(?:\\[[^\\]]*\\])?\\+?=)`, 'g')) ?? []).length === 1
  const walk = (list, judge, here, vars = new Map(), depth = 0) => list.forEach((p, i) => {
    const { w } = called(p.text)
    const name = toolName(w[0] ?? '')
    const read = t => t.replace(/\$(?:(\w+)|\{(\w+)(?::\?[^}]*)?\})/g, (all, a, b) => vars.get(a ?? b) ?? ((a ?? b) === 'PWD' && here ? here : all))
    // The outer leading cd is where the caller already stands (cwdNow).
    const lead = i === 0 && !depth && cd ? 1 : 0
    judge(p, w.filter(a => MOVES.test(a)).length > lead ? null : here, read)
    const set = p.text.match(/^(?:(?:export|local|readonly|declare|typeset)\s+(?:-\w+\s+)*)?(\w+)=([^]*)$/)
    if (set && setOnce(set[1])) {
      const value = /^"?(\$\(|`)\s*mktemp\b[^;&|()`]*[)`]"?$/.test(set[2]) ? FRESH : read(unquote(set[2]))
      if (!/[\s$`*?[]/.test(value)) vars.set(set[1], value)
    }
    if (MOVES.test(name) && !lead) here = depth && i === 0 && w.length === 2 ? whereIs(read(w[1]), here) : null
    const flag = /^(ba|da|k|z)?sh$/.test(name) ? w.findIndex(a => /^-[a-z]*c$/.test(a)) : -1
    const run = name === 'eval' ? w.slice(1).join(' ') : flag > 0 ? w[flag + 1] : ''
    if (run && depth < 5) walk(segments(run) ?? [{ text: run, heredocs: [], unsure: true }], judge, here, new Map(vars), depth + 1)
  })
  // Each segment is judged on what it writes and deletes (docs/decisions/2026-10-23-bash-guard-targets.md),
  // and on what it runs, below. When the parse is unsure, the whole line is one segment.
  const parts = segments(c) ?? [{ text: c, heredocs: [], unsure: true }]
  const quotedOnly = p => p.heredocs.every(h => h.quoted)
  const writeTarget = p => {
    const t = p.text.replace(/<<-?\s*(['"])\w+\1/, '').trim()
    return p.heredocs.length && quotedOnly(p) ? t.match(/^cat\s*>>?\s*([^\s$`'"]+)$/)?.[1] ?? t.match(/^tee\s+(?:-a\s+)?([^\s$`'"]+)$/)?.[1] : undefined
  }
  // A segment that only reads (unattended-runs R1): a read verb, no redirect, substitution or heredoc.
  // Naming a person's command or the prompt hook in a search or a cat is not running it.
  // A read verb can still run code from its own arguments (pre-review F1): a PowerShell group "(cmd)" or
  // script block "{cmd}", rg's --pre and --hostname-bin, less +!cmd. So a read is an allowlist, not a list
  // of tricks: outside quotes only names, paths, globs and options, and none of the options that run a
  // program or write a file (git takes any unique prefix of --output).
  // A backslash in double quotes (grep "a\|b") is text too, unless it escapes a quote, $ or a backtick:
  // PowerShell reads those differently from sh (#76).
  const bare = t => t.replace(/(^|[ \t])([12&]?>[ \t]*\/dev\/null|2>&1)(?=[ \t]|$)/g, ' ').replace(/'[^']*'|"(?:[^"$`\\]|\\[^"$`])*"/g, '')
  const runsCode = t => !/^[\w\s./\\:=,@%+*?~^-]*$/.test(bare(t)) || /\s--(pre|hostname-bin|ou[a-z-]*)\b/.test(t) || /^less\b.*\s\+/i.test(t)
  const readOnly = p => !p.unsure && !p.heredocs.length && noWrite(p.text) && !runsCode(p.text) &&
    (READS.test(p.text) || /^git\s+(status|diff|log|show)(?=\s|$)/.test(p.text) || SED_PRINT.test(p.text))
  // Only a command whose every segment reads: one read piped into anything else is judged whole, as before.
  const allReads = parts.every(readOnly)
  counts = !allReads

  // What the line really runs (scripts/segments.mjs): every check below but the secret scan judges these.
  // Like the Write tool (guard-friction), text written to a source file or a note is text; a script
  // (scriptPaths) or a file with no extension may be run as it is, so what is written to one is judged.
  const runs = commands(c, f => !/\.\w+$/.test(path.basename(f)) || matches(relPath(cwdNow, f).toLowerCase(), cfg.scriptPaths))

  // A new repo (F-1 of the calculator run): a remote with no protected branch yet has nothing to
  // protect, so the first push of main to it is the start of the repo, not a breach.
  const firstPush = (remote, where) => {
    if (!/^[\w.-]+$/.test(remote) || git(`remote get-url ${remote}`, where) === '') return false
    // Only a remote that answered, and answered with no refs at all; an unreachable one is not empty.
    const r = spawnSync('git', ['ls-remote', remote], { cwd: where, encoding: 'utf8', timeout: 15000 })
    return r.status === 0 && r.stdout.trim() === ''
  }
  // A push is judged on the branch it reaches: its refspecs, or the current branch of the folder it runs in,
  // following -C, a cd and an earlier checkout. A variable the guard cannot see counts as the current branch.
  let here = fs.existsSync(cwdNow) ? cwdNow : at
  let [back, moved] = [input.cwd ?? dir, cwdNow]
  const pushed = []
  const branches = new Map()
  const current = where => branches.get(where) ?? branches.set(where, git('rev-parse --abbrev-ref HEAD', where)).get(where)
  for (const [n, r] of runs.entries()) {
    if (MOVES.test(r.tool) && !(cd && n === 0)) {
      const to = r.args.at(-1) ?? ''
      moved = path.resolve(here, /^pop/.test(r.tool) ? pushed.pop() ?? '' : to === '-' ? back : to)
      if (r.top && fs.existsSync(moved)) {
        if (/^push/.test(r.tool)) pushed.push(here)
        back = here
        here = moved
      }
    }
    // The prompt and answer hooks take a person's words, so an agent never feeds them, from any folder.
    const isPersonHook = a => /[\\/]hooks[\\/](user-prompt|answers)\.mjs$/i.test(path.resolve(moved, a))
    if (/^(node|bun|deno)$/.test(r.tool) && !r.flags.includes('--check') && [...r.args, ...r.flags].some(isPersonHook)) {
      deny('Only a person answers for a person: the prompt and answer hooks are never run by hand.', 'human-action')
    }
    if (r.tool !== 'git') continue
    const where = r.flags.includes('-C') ? path.resolve(here, r.flags[r.flags.indexOf('-C') + 1] ?? '') : here
    const [verb, ...args] = r.args
    if (!/^(checkout|switch|push)$/.test(verb)) continue
    const names = (where === cwdNow ? atCfg : loadConfig(repoAt(where) || dir)).protectedBranches
    const isOne = branch => names.some(b => new RegExp(`^(${b})$`).test(branch))
    if (verb !== 'push') {
      if (args.includes('--')) continue
      const made = args.findIndex(a => /^(-[bc]|--orphan)$/i.test(a))
      const to = made < 0 ? args.find(a => !/^-./.test(a)) : args[made + 1]
      if (to === '-' && branches.has(where)) branches.delete(where)
      else if (to === '-') branches.set(where, git('rev-parse --abbrev-ref @{-1}', where) || current(where))
      else if (to && (isOne(to) || (r.top && (made >= 0 || gitOk(`show-ref ${to}`, where))))) branches.set(where, to)
      continue
    }
    if (args.some(a => /^(--force|-\w*f|\+)/.test(a))) deny('Force push is not allowed for agents.', 'force-push')
    const [remote = 'origin', ...refs] = args.filter((a, i) => !a.startsWith('-') && !/^(-o|--push-option)$/.test(args[i - 1] ?? ''))
    const isProtected = ref => {
      const to = ref.split(':').at(-1).replace(/^refs\/heads\//, '')
      return to.includes('*') || isOne(/^(HEAD|@|)$|\$/.test(to) ? current(where) : to)
    }
    if ((args.some(a => /^--(mirror|all|branches)$/.test(a)) || (refs.length ? refs : ['HEAD']).some(isProtected)) && !firstPush(remote, where)) deny(`Agents never push to ${names.join('/')}. Push the feature branch and open a PR.`, 'push-protected')
  }
  if (SECRET.test(c)) deny('The command contains what looks like a secret. Use the secret store and reference it by name.', 'secret')
  // A person may let agents run a command the guard would hand back: "bashAllow" patterns in the config.
  const allowed = (cfg.bashAllow ?? []).map(a => new RegExp(a, 'i'))
  // The text an editing program carries is not a command it runs (issue #164).
  if (runs.some(r => !r.inert && !allowed.some(a => a.test(r.seg)) && cfg.deployPatterns.some(p => runsPattern(r, p)))) deny(`"${c.slice(0, 60)}" merges, deploys, changes settings or records a human decision. A human runs it.`, 'human-action')
  if (runs.some(r => !r.inert && cfg.prodPatterns.some(p => runsPattern(r, p)) && !isProbe(r.text))) deny(`"${c.slice(0, 60)}" touches production. Agents run read-only probes only.`, 'production')
  if (runs.some(r => r.download)) deny('Piping a download into a shell runs untrusted code.', 'curl-sh')
  if (runs.some(readsSecrets)) deny('Commands may not read or write secrets files.', 'secrets-file')
  // A guardrail file is judged by what a plain writer targets, never by the words a command carries
  // (guard-permissions): naming one to stage, commit, grep or describe it is normal work, and the PR shows it.
  // Paths, not words: PAUSED and BUDGET_FROZEN live under .ai-sdlc (ADR-0009).
  // person-requests.json holds what people asked for, so writing it would forge a person's intent (request-as-intent).
  // A target is judged where it lands, so "cd .ai-sdlc && echo {} > config.json" is the config it writes, and an
  // editor's settings.json or an app's state.json is neither Claude's nor a feature's.
  const PLACES = ['**/.claude/settings*.json', 'settings.local.json', `**/${cfg.specsDir}/*/state.json`, '**/person-requests.json', '**/CODEOWNERS',
    ...['.ai-sdlc', '.git/ai-sdlc', '.github/workflows'].flatMap(d => [`**/${d}`, `**/${d}/**`])]
  // Where the guard cannot tell the place (a variable, a second cd), the name alone decides, as before.
  const NAMES = /(state\.json|\.ai-sdlc|person-requests\.json|(^|[^\w.-])settings(\.local)?\.json|\.github[\\/]workflows|CODEOWNERS)/i
  const isGuardrail = (t, here) => {
    const at = whereIs(t, here)
    const where = /[$`]/.test(at) ? null : at
    return where || t.startsWith(FRESH) ? matches(where ? relPath(dir, where) : t, PLACES) : NAMES.test(t)
  }
  walk(parts, (p, here, read) => {
    const target = writeTarget(p)
    for (const [t, rootOk, cleanWorktree] of treeDeletes(p.text, p.unsure)) {
      if (isFresh(read(t))) continue
      // Judged against the session's repo, never one a cd points at: deleting cannot be undone. Its root and
      // its history are the person's too.
      const where = whereIs(read(t), here)
      const r = where && path.relative(cleanWorktree ? at : dir, where).replace(/\\/g, '/')
      const own = where && !r.startsWith('..') && !path.isAbsolute(r) && (r !== '' || rootOk) && !/^\.git(\/|$)/.test(r)
      // A scratch folder in the temp directory is the agent's own (guard-friction): never the temp directory
      // itself, and never a checkout or anything inside one. A repo that itself lives there has neighbours that
      // are someone else's, so it keeps the old rule.
      const inside = (base, p) => !path.relative(base, p).startsWith('..') && !path.isAbsolute(path.relative(base, p))
      const inTmp = where && !inside(os.tmpdir(), dir) && path.relative(os.tmpdir(), where)
      const holdsCheckout = () => {
        try {
          return fs.readdirSync(where, { withFileTypes: true }).some(e => e.isDirectory() && fs.existsSync(path.join(where, e.name, '.git')))
        } catch {
          return false
        }
      }
      const scratch = inTmp && !inTmp.startsWith('..') && !path.isAbsolute(inTmp) && !repoAt(where) && !holdsCheckout()
      if (!own && !scratch) deny(`"${c.slice(0, 60)}" deletes ${t || 'what it is fed'}, ${where ? 'which is this repo itself, its history or a folder outside it' : 'a path the guard cannot resolve'} (${dir}). Agents delete trees only inside the repo they work in.`, 'delete-outside')
    }
    if (target && (denied(target, cfg) || matches(target, cfg.askPaths))) deny(`${target} is a guardrail, CI or ownership file: a shell write to it is never allowed. Use the Write tool, which asks a human.`, 'guardrail-command')
    // A segment is judged on the files it writes (a redirect, sed -i, cp, mv, rm, tee), not the text it
    // carries: a doc that mentions state.json is not state.json (guard-friction).
    // A program's targets cannot be seen, so a program that names Claude's own settings is judged on that name:
    // an agent loosening its permissions takes effect before any review (guard-permissions, Never 1).
    // The kept requests are judged the same way: a program that writes them would forge a person's intent.
    const settingsProgram = (inlineProgram(p) || p.unsure) && /\.claude[\\/]+settings(\.local)?\.json|person-requests\.json|\.git[\\/]+ai-sdlc\b/i.test([p.text, ...p.heredocs.map(h => h.body)].join('\n'))
    if (settingsProgram || [target, ...shellWrites(p.text)].some(t => t && !t.startsWith('-') && isGuardrail(read(t), here))) deny(`"${c.slice(0, 60)}" writes a feature state, guardrail, settings, CI or ownership file. Change feature state through sdlc.mjs; a person edits the rest.`, 'guardrail-command')
  }, cd && /^~/.test(cd[1] ?? cd[2] ?? cd[3]) ? whereIs(cd[1] ?? cd[2] ?? cd[3], dir) : cwdNow)
  const single = !/[;&|`$<>]/.test(c.replace(/^node\s+"[^"]*"/, 'node x'))
  // A whole-file dump of a large file is the same mistake as a full Read.
  const dump = single && c.trim().match(/^(cat|type|Get-Content)\s+("[^"]+"|'[^']+'|\S+)\s*$/i)
  if (dump) {
    const target = dump[2].replace(/^["']|["']$/g, '')
    const big = tooBig(path.resolve(dir, target))
    if (big) deny(sliceAdvice(target, big), 'read-slices')
  }
  // A branch deploy is a preview, never a release (failure F3), and the remote must hold its commits.
  if (cfg.previewPatterns.some(p => new RegExp(p, 'i').test(c))) {
    const upstream = git('rev-parse --abbrev-ref --symbolic-full-name @{u}', at)
    const unpushed = upstream ? git('rev-list @{u}..HEAD', at) : 'no upstream'
    if (unpushed) ask(`"${c.slice(0, 60)}" deploys ${branch}, which ${upstream ? 'has commits the remote does not' : 'is not on the remote'}. Push it first: a branch deploy is a preview, never a release, and must not be the only copy.`, 'preview-unpushed')
  }
  process.exit(0)
}

if (!WRITES.includes(tool)) process.exit(0)

const content = [ti.content, ti.new_string, ...(ti.edits ?? []).map(e => e.new_string), ti.new_source].filter(Boolean).join('\n')

const views = [[dir, cfg, file], [real(dir), cfg, real(file)], ...owners.map(o => [real(o), loadConfig(o), real(file)])]
  .map(([d, c, f]) => [relPath(d, f).toLowerCase(), c]).filter(([r]) => !r.startsWith('..'))
if (!views.length) process.exit(0)
const [[rel]] = views
// What a PR can undo is the PR's to judge (guard-permissions, ADR-0010): the order of artefacts, code before
// Build, a bug's scope, a locked test, a skipped test, CI and high-risk paths. The last two are Claude Code
// "ask" rules that sdlc init-repo writes; the proof's file hashes, the test floor and the review catch the rest.
for (const [r, c] of views) {
  if (denied(r, c) || matches(r, [`${c.specsDir}/*/state.json`])) deny(`${r} is a guardrail or secrets file. Agents cannot change their own limits.`, 'guardrail-file')
  const banned = matches(r, c.bannedTextPaths) && c.bannedText.find(t => content.includes(t))
  if (banned) deny(`The new content of ${r} contains banned text "${banned}" (house style). Recast the sentence.`, 'house-style')
}
if (SECRET.test(content)) deny(`The new content of ${rel} looks like a secret. Use the secret store and reference it by name.`, 'secret')
if (/\b(it|describe|test)\.only\(/.test(content)) deny(`${rel}: a focused test (.only) silently skips the rest of the suite.`, 'focused-test')
process.exit(0)
