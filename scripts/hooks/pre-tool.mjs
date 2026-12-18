// PreToolUse: fast local guardrails. GitHub rulesets and required checks stay the real
// enforcement; this only makes a breach fail sooner, inside the session.
// A denial is an answer, not a failed check (ADR-0004, failure F1): each one says so, they are counted
// per session by the rule that fired, and past denialCap the session may only read until a human types.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { STAGES, DEFAULT_CONFIG, root, git, loadConfig, isPaused, isProbe, readState, listFeatures, matches, relPath, readStdin, audit, autonomy, runtimePath, configFile, shapeOf } from '../lib.mjs'
import { segments } from '../segments.mjs'

const SECRET = /(AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}|xox[baprs]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9_-]{32,})/
// What is allowed instead, per guard, so a refusal says where to go (issue #62, item 3).
const INSTEAD = {
  'push-protected': 'Instead: push the feature branch and open a PR (gh pr create).',
  'commit-protected': 'Instead: git worktree add <path> -b <lane>/<slug>, then work there.',
  'force-push': 'Instead: merge the base branch into yours and push normally.',
  'human-action': 'Instead: give the person the command. A repo can let agents run it by listing a pattern in "bashAllow" in .ai-sdlc/config.json (a person edits that file).',
  'guardrail-command': 'Instead: read with the Read tool or cat, grep, head or sed -n; stage and commit with git add and git commit; change feature state only through sdlc.mjs. To edit a file whose text only names one of these paths, use the Edit or Write tool: a script that names a guardrail path is judged as if it writes there.',
  'guardrail-file': 'Instead: change feature state through sdlc.mjs; a person edits guardrail files.',
  production: 'Instead: read-only probes (get, list, describe, logs) are allowed.',
  'bug-scope': 'Instead: a version-only bump of package.json is allowed in the bug lane; anything else in that file is a feature.',
  'start-first': 'Instead: sdlc worktree <bug|task|light|full> <slug>, then work in the worktree it opens.',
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
const denialsFile = runtimePath(dir, 'denials.json')
const readDenials = () => {
  try {
    return JSON.parse(fs.readFileSync(denialsFile, 'utf8'))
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
    const all = readDenials()
    const mine = all[session] ?? {}
    mine[rule] = (mine[rule] ?? 0) + 1
    all[session] = mine
    fs.mkdirSync(path.dirname(denialsFile), { recursive: true })
    fs.writeFileSync(denialsFile, JSON.stringify(all, null, 2) + '\n')
    text = mine[rule] >= cfg.denialCap
      ? `${text} Refused ${mine[rule]} times this session: hand back to the user now. Until they reply, only reading is allowed.`
      : `${text} ${ANSWER}`
  }
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision, permissionDecisionReason: `[ai-sdlc] ${text}` } }))
  process.exit(0)
}
const deny = (reason, rule) => decide('deny', reason, rule)
const ask = (reason, rule) => decide('ask', reason, rule)

// Paused or held, a session reads only what is local: a URL or a search query can carry data out.
const READ_ONLY = ['Read', 'Glob', 'Grep', 'ToolSearch', 'TodoWrite']
if (cfg.configError && !READ_ONLY.includes(tool)) deny(cfg.configError, 'config-broken')
if (isPaused(dir) && !READ_ONLY.includes(tool)) {
  deny('Agents are paused by a human (.ai-sdlc/PAUSED). Stop and wait for "sdlc resume".', 'paused')
}
// A session refused denialCap times by one rule is held: it hands back instead of trying another way.
// The question tool stays open while held (#76): it is the one channel meant to reach the person.
const held = Object.entries(readDenials()[session] ?? {}).find(([, n]) => n >= cfg.denialCap)
if (held && !READ_ONLY.includes(tool) && tool !== 'AskUserQuestion') {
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
  const hit = cfg.deployPatterns.find(p => new RegExp(p, 'i').test(ti.command))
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
// command that starts by changing into one, uses that repo's branch and rules, not the session's.
// Git is asked only when the target is outside the session's repo, since this runs on every tool call.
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
if (file && outside(file)) {
  const other = repoAt(path.dirname(file))
  if (!other || !['.ai-sdlc', 'specs'].some(d => fs.existsSync(path.join(other, d)))) process.exit(0)
  at = dir = other
  cfg = loadConfig(dir)
  if (isPaused(dir)) deny(`${dir} is paused by a human (.ai-sdlc/PAUSED). Stop and wait for "sdlc resume".`, 'paused')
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
const onProtected = atCfg.protectedBranches.includes(branch)
// A proved test is locked against the agent (test-lock): it changes only through a conflict a person settles.
const proved = listFeatures(dir).find(s => s.branch === branch && s.lock)
const locked = proved ? (await import('../loop.mjs')).lockedFiles(proved) : []
const testLock = target => {
  const hit = locked.find(f => f.toLowerCase() === relPath(dir, target).toLowerCase())
  if (hit) deny(`${hit} is a test the proof of ${proved.feature} locked: make the code pass it. If it contradicts the spec, run "sdlc conflict ${proved.feature} <AC-n> <reason>", then "sdlc ask ${proved.feature}"; only a person settles it.`, 'test-lock')
}
// The files a shell segment writes, moves or deletes (review F2): a redirect's target, sed -i, cp or
// Copy-Item's destination, and every argument of mv, rm, tee, touch, truncate and their PowerShell names.
const unquote = a => a.replace(/^["']|["']$/g, '')
const shellWrites = t => {
  const out = [...t.matchAll(/(?:^|[^<>])>>?\s*("[^"]+"|'[^']+'|[^\s;&|]+)/g)].map(m => unquote(m[1]))
  const w = (t.trim().match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map(unquote)
  if (/^(mv|rm|tee|touch|truncate|Move-Item|Remove-Item|Set-Content|Add-Content|Out-File)$/i.test(w[0])) out.push(...w.slice(1))
  // sed -i writes its files, not its script: the script is the first operand, unless -e or -f gave it.
  if (w[0] === 'sed' && w.some(a => /^(-i|--in-place)/.test(a))) {
    const given = w.some(a => /^(-e|-f|--expression|--file)/.test(a))
    const ops = w.slice(1).filter((a, i, all) => !a.startsWith('-') && !/^(-e|-f|--expression|--file)$/.test(all[i - 1] ?? ''))
    out.push(...(given ? ops : ops.slice(1)))
  }
  if (/^(cp|Copy-Item)$/i.test(w[0])) out.push(w.at(-1))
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
const toolName = a => a.replace(/^\\/, '').replace(/^.*[\\/]/, '').replace(/\.(exe|cmd)$/i, '').toLowerCase()
const treeDeletes = t => {
  const w = (t.trim().match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map(unquote)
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
  const at = w.findIndex(a => DELETERS.includes(toolName(a)))
  if (at === -1) return []
  const args = w.slice(at + 1)
  const flag = a => /^-/.test(a) || /^\/[sq]$/i.test(a)
  const recursive = toolName(w[at]) === 'rimraf' || args.some(a => /^-[fiRrdvI]*[rR][fiRrdvI]*$/.test(a) || /^--rec/.test(a) || /^-r(e(c(u(r(s(e)?)?)?)?)?)?(:\S*)?$/i.test(a) || /^\/s$/i.test(a))
  if (!recursive) return []
  const paths = args.filter(a => a && !flag(a))
  return (paths.length ? paths : ['']).map(x => [x, false])
}
// Where a deleted path is, or null when the guard cannot tell (empty, a variable or a tilde form it cannot
// see, or a Windows path on another system): such a delete is refused.
const whereIs = (t, base) => {
  if (!t) return null
  let p = t.replace(/^(~|\$HOME|\$\{HOME\}|\$env:USERPROFILE|%USERPROFILE%)(?=[\\/]|$)/i, os.homedir())
  if (/[$`%~]/.test(p)) return null
  if (process.platform === 'win32') p = p.replace(/^\/([a-z])(?=\/|$)/i, '$1:')
  else if (/^[A-Za-z]:[\\/]/.test(p)) return null
  else p = p.replace(/\\/g, '/')
  return path.resolve(base, p)
}

// Documents may change anywhere; everything else is code (unattended-runs R11).
const isDocPath = r => r.startsWith(`${cfg.specsDir}/`) || r.startsWith('docs/') || /\.md$/i.test(r)
// Code on the protected branch waits for started work (R11), in a repo that runs the plugin and has a
// first commit. Judged by the checkout the file is in: a worktree nested in the main checkout has its own branch.
const startFirst = (target, base) => {
  const full = path.resolve(base, target)
  const home = repoAt(path.dirname(full)) || at
  const r = path.relative(home, full).replace(/\\/g, '/')
  if (r.startsWith('..') || path.isAbsolute(r) || isDocPath(r)) return
  const b = path.resolve(home) === path.resolve(at) ? branch : git('rev-parse --abbrev-ref HEAD', home)
  if (!loadConfig(home).protectedBranches.includes(b) || listFeatures(home).some(s => s.branch === b)) return
  if (fs.existsSync(configFile(home)) && git('rev-parse --verify -q HEAD', home) !== '') deny(`${r} is code on ${b}, where no work is started. Start the work with sdlc worktree <bug|task|light|full> <slug>: it opens a branch in its own worktree, where code can change.`, 'start-first')
}

if (tool === 'Bash' || tool === 'PowerShell') {
  const c = ti.command ?? ''
  // Whether the guard knows the folder a segment runs in, from the command up to it: one leading cd is
  // followed, any other move or a bracket (a subshell) is not.
  const knownBase = upto => (upto.match(/(^|[\s;&|(])(cd|chdir|pushd|popd|Set-Location|Push-Location|Pop-Location|sl)(?=[\s;&|)]|$)/gi) ?? []).length <= (cd ? 1 : 0) &&
    !/[()]/.test(upto.replace(/'[^']*'|"[^"]*"/g, ''))
  // Each segment is judged on what it runs (docs/decisions/2026-10-23-bash-guard-targets.md). A heredoc
  // body is data only when a quoted delimiter feeds it to a file write or a commit message; fed to
  // anything else, or unquoted (so $( ) runs), it is code and is judged with its segment. When the
  // parse is unsure, the whole line is one segment, as before.
  const parts = segments(c) ?? [{ text: c, heredocs: [], unsure: true }]
  const quotedOnly = p => p.heredocs.every(h => h.quoted)
  const commitShape = t => /^git\s+commit\b[^\n]*\s-m\s+"\$\(cat\s+<<'(\w+)'\n[\s\S]*?\n\1\n\)"\s*$/.test(t)
  const writeTarget = p => {
    const t = p.text.replace(/<<-?\s*(['"])\w+\1/, '').trim()
    return p.heredocs.length && quotedOnly(p) ? t.match(/^cat\s*>>?\s*([^\s$`'"]+)$/)?.[1] ?? t.match(/^tee\s+(?:-a\s+)?([^\s$`'"]+)$/)?.[1] : undefined
  }
  const isData = p => !p.unsure && p.heredocs.length > 0 && quotedOnly(p) && (writeTarget(p) !== undefined || /^git\s+commit\b/.test(p.text))
  // A gh issue or PR title or body only carries text (issue #15): single-quoted, or double-quoted with
  // no $( ) or backticks, it is blanked before the checks, so mentioning a verb or a path is not running it.
  const ghText = p => !p.unsure && /^gh\s+(issue|pr)\s+(create|comment|edit)\b/.test(p.text)
  const blankText = t => t.replace(/(\s(?:--body|-b|--title|-t)\s+)('[^']*'|"(?:[^"\\$`]|\\.)*")/g, '$1""')
  const code = p => (ghText(p) ? blankText(p.text) : isData(p) ? p.text : [p.text, ...p.heredocs.map(h => h.body)].join('\n'))
  const scan = parts.filter(ghText).reduce((t, p) => t.replace(p.text, blankText(p.text)), c)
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

  // A push is judged on its own arguments: a protected branch in any form, a +refspec, a force flag.
  const protectedRef = new RegExp(atCfg.protectedBranches.map(b => `(?:^|[\\s:/+])${b}(?:\\s|$|["')])`).join('|'))
  // A new repo (F-1 of the calculator run): a remote with no protected branch yet has nothing to
  // protect, so the first push of main to it is the start of the repo, not a breach.
  const firstPush = args => {
    const remote = args.trim().split(/\s+/).find(a => a && !a.startsWith('-')) ?? 'origin'
    if (!/^[\w.-]+$/.test(remote) || git(`remote get-url ${remote}`, at) === '') return false
    // Only a remote that answered, and answered with no refs at all; an unreachable one is not empty.
    const r = spawnSync('git', ['ls-remote', remote], { cwd: at, encoding: 'utf8', timeout: 15000 })
    return r.status === 0 && r.stdout.trim() === ''
  }
  for (const p of parts) {
    const run = code(p)
    if (!/\bgit\b[^;&|\n]*\bpush\b/.test(run)) continue
    const args = run.replace(/[\s\S]*?\bpush\b/, '')
    if (/(^|\s)(--force|-f|--force-with-lease|--force-if-includes)\b|(^|\s)\+\S/.test(args)) deny('Force push is not allowed for agents.', 'force-push')
    if ((protectedRef.test(args) || /(^|\s)--(mirror|all)\b/.test(args) || onProtected) && !firstPush(args)) deny(`Agents never push to ${atCfg.protectedBranches.join('/')}. Push the feature branch and open a PR.`, 'push-protected')
  }
  if (SECRET.test(c)) deny('The command contains what looks like a secret. Use the secret store and reference it by name.', 'secret')
  if (/--no-verify\b/.test(c)) deny('--no-verify skips the checks. Fix the failure instead.', 'no-verify')
  // A repo with no commits has no main to protect yet: its first commit starts it.
  // git merge-base is a read, and a command made only of reads commits nothing (#76).
  if (onProtected && !allReads && /\bgit\s+(commit|merge|rebase|cherry-pick|reset)(?![\w-])/.test(c) && git('rev-parse --verify -q HEAD', at) !== '') deny(`You are on ${branch}. Work on a feature branch in its own worktree.`, 'commit-protected')
  // A person may let agents run a command the guard would hand back: "bashAllow" patterns in the config.
  const allowed = (cfg.bashAllow ?? []).map(a => new RegExp(a, 'i'))
  // A person's command is judged in what each segment runs (guard-false-blocks): a segment that only reads
  // runs nothing, and a quoted heredoc written to a note (.md or .txt) or a commit message is text. A
  // heredoc written to any other file may be run next, so its body is judged with the segment.
  // Like the Write tool (guard-friction): a source or test file is text, a script (scriptPaths) or a file with
  // no extension may be run as it is, so its body is judged.
  const note = p => isData(p) && (writeTarget(p) === undefined || (/\.\w+$/.test(path.basename(writeTarget(p))) && !matches(relPath(cwdNow, writeTarget(p)).toLowerCase(), cfg.scriptPaths)))
  const runs = p => (ghText(p) ? blankText(p.text) : note(p) ? p.text : [p.text, ...p.heredocs.map(h => h.body)].join('\n'))
  // A segment that may run what another segment prints (a shell, an interpreter, xargs, eval) makes the
  // whole line count, as before: grep "<verb>" notes | sh runs the verb.
  const runner = p => p.unsure || INTERPRETER.test(p.text) || /^(sudo\s+)?(xargs|eval|source|\.|exec|parallel|watch|timeout|nohup|time|env)(\s|$)/.test(p.text)
  const kept = parts.filter(p => !allowed.some(a => a.test(p.text)))
  const whole = allowed.length ? kept.map(code).join('\n') : scan
  const human = allReads ? '' : parts.some(runner) ? whole : kept.filter(p => !readOnly(p)).map(runs).join('\n')
  for (const p of cfg.deployPatterns) {
    if (new RegExp(p, 'i').test(human)) deny(`"${c.slice(0, 60)}" merges, deploys, changes settings or records a human decision. A human runs it.`, 'human-action')
  }
  for (const p of cfg.prodPatterns) {
    if (new RegExp(p, 'i').test(scan) && !isProbe(c)) deny(`"${c.slice(0, 60)}" touches production. Agents run read-only probes only.`, 'production')
  }
  if (/\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(ba|z)?sh\b/.test(c)) deny('Piping a download into a shell runs untrusted code.', 'curl-sh')
  if (/(^|[\s'"/])\.env(?!\.example)(\.[\w-]+)?\b/.test(c) || /\bid_rsa\b|\.pem\b/.test(c)) deny('Commands may not read or write secrets files.', 'secrets-file')
  // A segment may name a guardrail file only to read it, to stage, commit or read git history (no file
  // content changes), or to run the state CLI. Redirects, $( ) and backticks make any of them a write.
  // settings.json only as a name of its own: .NET's appsettings.json is not Claude's settings.
  // Paths, not words: PAUSED and BUDGET_FROZEN live under .ai-sdlc (ADR-0009).
  const guardrail = /(state\.json|\.ai-sdlc|(^|[^\w.-])settings(\.local)?\.json|\.github[\\/]workflows|CODEOWNERS)/i
  const SIMPLE_WRITER = /^(sed|cp|mv|tee|touch|truncate|echo|printf|cat|Copy-Item|Move-Item|Set-Content|Add-Content|Out-File)(\s|$)/i
  // Sending output to /dev/null, or stderr to stdout, writes no file (finding G1 of the unit-converter
  // run). Exact bytes only: ASCII space or tab around it, lower case. Process substitution runs code.
  const plain = t => noWrite(t.replace(/<<-?\s*'\w+'/g, ''))
  // Outside a repo that runs ai-sdlc (a config or a feature), naming a guardrail file is judged only when the
  // segment can write: a path it names may still be another repo's state (/doctor item 4).
  const sdlcRepo = fs.existsSync(configFile(at)) || listFeatures(at).length > 0
  const mayWrite = p => sdlcRepo || p.unsure || p.heredocs.length > 0 || !plain(p.text) || shellWrites(p.text).length > 0 || inlineProgram(p) || /\s-(exec|execdir|ok|okdir|delete|fprint\w*)(\s|$)/.test(p.text)
  const exempt = p => {
    if (p.unsure || !quotedOnly(p)) return false
    const t = p.text
    if (commitShape(t)) return true
    if (/^node\s+("[^"]*sdlc\.mjs"|\S*sdlc\.mjs)(\s+[\w.=-]+)*\s*$/.test(t)) return true
    if (!plain(t)) return false
    if (/^git\s+(add|commit|status|diff|log|show)\b/.test(t)) return true
    if (SED_PRINT.test(t)) return true
    return READS.test(t) && !/\s--pre\b/.test(t) && !p.heredocs.length
  }
  for (const p of parts) {
    const target = writeTarget(p)
    if (target) testLock(target)
    for (const t of shellWrites(p.text)) testLock(t)
    if (onProtected) for (const t of [target, ...shellWrites(p.text)].filter(t => t && !t.startsWith('-') && !/^(\/dev\/null|nul|\$null)$/i.test(t))) startFirst(t, cwdNow)
    if (inlineProgram(p)) {
      // Any run of slashes or backslashes reads as one, so an escaped Windows path is still the same file.
      const program = [p.text, ...p.heredocs.map(h => h.body)].join('\n').replace(/[\\/]+/g, '/').toLowerCase()
      const hit = locked.find(f => program.includes(f.toLowerCase()))
      if (hit) testLock(hit)
    }
    for (const [t, rootOk, cleanWorktree] of treeDeletes(p.text)) {
      // Judged against the session's repo, never one a cd points at: deleting cannot be undone. Its root and
      // its history are the person's too. Where the command may have moved (a later cd, pushd, a subshell),
      // the guard cannot tell where the path is.
      const where = knownBase(c.slice(0, Math.max(0, c.indexOf(p.text))) + p.text) ? whereIs(t, cwdNow) : null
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
    if (target && (matches(target, cfg.denyPaths) || matches(target, cfg.askPaths))) deny(`${target} is a guardrail, CI or ownership file: a shell write to it is never allowed. Use the Write tool, which asks a human.`, 'guardrail-command')
    // A plain writer (sed -i, a redirect, cp, mv, tee) writes only the files it names, so those are judged,
    // not the text it carries: a doc that mentions state.json is not state.json (guard-friction). sed's own
    // w command writes the file after it and e runs it, so a guardrail path there keeps the old text check.
    const plainWriter = !p.unsure && !inlineProgram(p) && quotedOnly(p) && SIMPLE_WRITER.test(p.text) && !/`|\$\(|[<>]\(/.test(p.text) &&
      !new RegExp(`(^|[^A-Za-z])[we]\\s*\\S*${guardrail.source}`, 'i').test(p.text)
    if (plainWriter) {
      if ([target, ...shellWrites(p.text)].some(t => t && guardrail.test(t))) deny(`"${c.slice(0, 60)}" writes a feature state, guardrail, settings, CI or ownership file. Change feature state through sdlc.mjs; a person edits the rest.`, 'guardrail-command')
    } else if (guardrail.test(code(p)) && !exempt(p) && mayWrite(p)) deny('Commands may not touch feature state, guardrails, settings, CI or ownership files. To read a feature\'s state, run "sdlc status <feature> --json" or use the Read tool. Otherwise use sdlc.mjs, or ask a human.', 'guardrail-command')
  }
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

const rel = relPath(dir, file).toLowerCase()
const content = [ti.content, ti.new_string, ...(ti.edits ?? []).map(e => e.new_string), ti.new_source].filter(Boolean).join('\n')

if (rel.startsWith('..')) process.exit(0)
testLock(file)
if (matches(rel, cfg.denyPaths) || matches(rel, [`${cfg.specsDir}/*/state.json`])) deny(`${rel} is a guardrail or secrets file. Agents cannot change their own limits.`, 'guardrail-file')
if (SECRET.test(content)) deny(`The new content of ${rel} looks like a secret. Use the secret store and reference it by name.`, 'secret')
const banned = matches(rel, cfg.bannedTextPaths) && cfg.bannedText.find(t => content.includes(t))
if (banned) deny(`The new content of ${rel} contains banned text "${banned}" (house style). Recast the sentence.`, 'house-style')
if (/\b(it|describe|test)\.only\(/.test(content)) deny(`${rel}: a focused test (.only) silently skips the rest of the suite.`, 'focused-test')
const skips = /\b(it|describe|test)\.skip\(|\bxit\(|@pytest\.mark\.skip|@Disabled\b|t\.Skip\(/.test(content)
if (skips) ask(`${rel} adds a skipped test. A skip needs a quarantine entry with an owner and an expiry date.`, 'skipped-test')
// A deploy written into a script runs the same as one typed into a shell.
if (matches(rel, cfg.scriptPaths) && cfg.deployPatterns.some(p => new RegExp(p, 'i').test(content))) ask(`${rel} would run a merge, deploy or human decision when executed. A human must approve it.`, 'deploy-in-script')

// Stage gates on the artefact chain: each artefact needs the gate before it.
const spec = rel.match(new RegExp(`^${cfg.specsDir}/([^/]+)/(plan|design|tasks)\\.md$`))
if (spec) {
  const state = readState(dir, spec[1])
  if (state && state.stage < 3 && state.gates[1]?.status !== 'approved') deny(`${spec[2]}.md waits for Define (the PRD and acceptance.feature) to be approved first.`, 'artefact-order')
}
// The PRD is built to the person's intent, so it waits for them to type one. Never suggest the words.
const prd = rel.match(new RegExp(`^${cfg.specsDir}/([^/]+)/prd\\.md$`))
if (prd) {
  const state = readState(dir, prd[1])
  if (state && ['full', 'light'].includes(shapeOf(state)) && !state.intent && !autonomy(dir)) deny(`prd.md waits for the person's intent. Run "sdlc ask ${prd[1]}" and ask its three questions with the question tool, offering only answers from what they already said.`, 'intent-first')
}

// Code on a feature branch waits until the feature reaches Build.
const feature = listFeatures(dir).find(s => s.branch === branch)
const isDoc = isDocPath(rel)
if (feature && feature.stage < 4 && !isDoc) deny(`${feature.feature} is at ${STAGES[feature.stage].name}. Code waits for Build.`, 'code-before-build')
if (onProtected) startFirst(file, dir)
// A bug fix may carry its version bump (issue #62, item 2): an Edit that changes only the "version" line.
const VERSION = /^\s*"version"\s*:\s*"[^"\n]+",?\s*$/
const versionOnly = tool === 'Edit' && /package\.json$/.test(rel) && VERSION.test(ti.old_string ?? '') && VERSION.test(ti.new_string ?? '')
if (feature && shapeOf(feature) === 'bug' && matches(rel, cfg.bugForbidPaths) && !versionOnly) deny(`${rel} is out of scope for a bug fix (dependencies, schema, CI or infrastructure). Open a feature with sdlc worktree light <slug> instead.`, 'bug-scope')
if (feature && shapeOf(feature) === 'hotfix' && matches(rel, cfg.bugForbidPaths)) ask(`${rel} changes dependencies, schema, CI or infrastructure inside a hotfix. The on-call engineer must approve this edit.`, 'hotfix-scope')

if (matches(rel, cfg.askPaths)) ask(`${rel} controls CI, ownership or agents. A human must approve this edit.`, 'ask-path')
if (matches(rel, cfg.highRiskPaths)) ask(`${rel} is a high-risk path (autonomy ceiling L2). A human must approve this edit.`, 'high-risk')
process.exit(0)
