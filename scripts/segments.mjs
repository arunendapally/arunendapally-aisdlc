// Split a shell command into the segments a shell runs one after another or through a pipe, so the
// Bash guard judges each on what it targets instead of the whole line's text
// (docs/decisions/2026-10-23-bash-guard-targets.md).
//
// Splits on ; && || | & and newlines, never inside quotes, $( ), backticks or a heredoc body, and
// never on the & of a redirect (2>&1, >&2, &>). Each segment keeps its heredocs: the delimiter,
// whether it was quoted (a quoted one is not expanded) and the body; its words, unquoted, with a substitution
// as "$()"; the files it reads and writes by redirect (ins, outs); its substitutions, each a list of segments
// (subs); whether a pipe feeds it, and whether a bracket holds it (grouped).
// Returns null when unsure (an unclosed quote, $( , or heredoc): the caller then judges the
// whole line, as the guard always did.
export function segments(cmd) {
  let i = 0
  let deep = 0
  const need = ok => { if (!ok) throw new Error('unsure') }
  const isSub = () => cmd[i] === '`' || (cmd[i] === '$' && cmd[i + 1] === '(')
  // A substitution at i, read as commands up to its closing character. A backtick with no partner is text (`n),
  // but one at the end of a line joins two in PowerShell: unsure.
  const sub = into => {
    const tick = cmd[i] === '`'
    if (tick && !cmd.includes('`', i + 1)) {
      need(!/^`\r?\n/.test(cmd.slice(i, i + 3)))
      return cmd[i++]
    }
    i += tick ? 1 : 2
    need(++deep < 50)
    into.push(list(tick ? '`' : ')'))
    deep--
    return '$()'
  }
  const list = close => {
    const out = []
    const fresh = pipe => ({ text: '', heredocs: [], words: [], ins: [], outs: [], subs: [], pipe, grouped: false })
    let cur = fresh(false)
    let pending = []
    let from = i
    let word = null
    let to = 'words'
    let quoted = false
    let parens = 0
    const add = s => { word = (word ?? '') + s }
    const flush = () => {
      if (word === null) return
      cur[to].push(word)
      cur.grouped ||= parens > 0
      to = 'words'
      word = null
    }
    const end = (skip, pipe = false) => {
      flush()
      cur.text = cmd.slice(from, i).trim()
      const empty = !cur.text && !cur.heredocs.length
      if (!empty) out.push(cur)
      cur = fresh(pipe || (empty && cur.pipe))
      i += skip
      from = i
      to = 'words'
    }
    while (i < cmd.length) {
      const ch = cmd[i]
      const next = cmd[i + 1] ?? ''
      // <<DELIM, <<-DELIM, <<'DELIM', <<"DELIM" or <<\DELIM, not a <<< here-string, nor 1 << 2.
      const heredoc = ch === '<' && cmd.slice(i, i + 200).match(/^<<(-?)[ \t]*(['"\\]?)([A-Za-z_][\w.-]*)\2?/)
      if (ch === close && !parens && !quoted) {
        need(!pending.length)
        end(1)
        return out
      }
      if (ch === '\\') {
        // A kept backslash is a Windows path's: C:\Code\.env.
        if (next !== '\n') add((/[\w.]/.test(next) ? ch : '') + next)
        i += 2
      } else if (isSub()) add(sub(cur.subs))
      else if (ch === '"') {
        quoted = !quoted
        add('')
        i++
      } else if (quoted) add(cmd[i++])
      else if (ch === "'") {
        const stop = cmd.indexOf("'", i + 1)
        need(stop > 0)
        if (word && cmd[i - 1] === '$') word = word.slice(0, -1) // $'...' is a string too
        add(cmd.slice(i + 1, stop))
        i = stop + 1
      } else if ((ch === '<' || ch === '>') && next === '(') add(sub(cur.subs))
      else if (ch === '#' && word === null) {
        end(0)
        while (i < cmd.length && cmd[i] !== '\n') i++
        from = i
      } else if (heredoc) {
        flush()
        cur.heredocs.push({ delim: heredoc[3], quoted: !!heredoc[2], strip: !!heredoc[1], body: null })
        pending.push([cur.heredocs.at(-1), cur.subs])
        i += heredoc[0].length
      } else if (ch === '\n') {
        end(1)
        // Heredoc bodies start on the next line and run to their delimiter.
        for (const [doc, subs] of pending) {
          const last = new RegExp(`^${doc.strip ? '\\t*' : ''}${doc.delim.replaceAll('.', '\\.')}\\r?$`, 'gm')
          last.lastIndex = i
          const at = last.exec(cmd)?.index
          need(at !== undefined)
          doc.body = cmd.slice(i, at).replace(/\r/g, '').replace(/\n$/, '')
          while (!doc.quoted && i < at) isSub() ? sub(subs) : i += cmd[i] === '\\' ? 2 : 1
          i = from = last.lastIndex + 1
        }
        pending = []
      } else if (ch === ';' || ch === '|' || (ch === '&' && next !== '>')) end(next === ch ? 2 : 1, ch === '|' && next !== ch)
      else if (ch === '<' || ch === '>') {
        if (/^\d+$/.test(word ?? '')) word = null
        flush()
        const op = cmd.slice(i, i + 4).match(/^[<>]+[&|]?/)[0]
        if (op !== '<<<') to = ch === '<' ? 'ins' : 'outs'
        i += op.length
      } else if (/[\s()]/.test(ch)) {
        flush()
        if (ch === '(') parens++
        if (ch === ')' && parens) parens--
        i++
      } else {
        if (ch !== '&') add(ch)
        i++
      }
    }
    need(!close && !quoted && !pending.length)
    end(0)
    return out
  }
  try {
    return list('')
  } catch {
    return null
  }
}

// What a line really runs, for the guard to judge: one entry per command, wherever it stands (after sudo or
// an assignment, in $( ), sh -c, eval, a heredoc a shell reads, an inline program's strings). Its text starts
// with the tool, global flags go last, and an argument that holds a space is text, never a command:
// git commit -m "npm publish" runs git. A strict entry is text that may be a command: only its start counts.
// A top entry runs in the line's own shell, so its cd and checkout hold for what follows.
const CARRIES = /^(git|gh|sdlc|echo|printf|write-output|write-host)$/ // what they are given is only ever text
const TEXT = /^(git|gh|sdlc|echo|printf|write-output|write-host|cat|tee|grep|egrep|fgrep|rg|sed|jq|yq|head|tail|less|more|ls|stat|wc|test|\[\[?|cd|pushd|popd|type|get-content|select-string)$/
const SHELL = /^((ba|z|da|k)?sh|pwsh|powershell|eval|iex|invoke-expression|source|\.)$/
const PROGRAM = /^(node|deno|bun|python[\d.]*|py|ruby|perl|awk)$/
const FETCH = /^(curl|wget|irm|iwr|invoke-restmethod|invoke-webrequest)$/
const GLOBALS = /^(git|gh|npm|pnpm|yarn|kubectl|helm|terraform|aws|gcloud|az|node)$/
const VALUE = /^(-[nwRCcFr]|--(namespace|context|cluster|kubeconfig|kube-context|workspace|prefix|repo|profile|region|project|git-dir|work-tree|exec-path|cwd|dir|filter|registry|require|import))$/
const PREFIX = /^(\{|\}|!|if|then|elif|else|do|while|until|time|sudo|env|command|exec|nohup|npx|builtin|export|local|declare|readonly|-\S*|\w+=[^]*)$/
// What makes a tool run the words after it: npm exec, git submodule foreach, git rebase --exec, rg --pre, less +!.
const RUNS = /^(--(pre|hostname-bin|ou[\w-]*|exec|[\w-]+-filter)|exec|dlx|foreach|bisect|rebase|\+!.*)$/
const SDLC = /(^|[\\/])sdlc\.mjs$/
const isKnown = t => [TEXT, SHELL, PROGRAM, FETCH, GLOBALS, /^(claude|cp|mv|scp|rsync|tar)$/].some(r => r.test(t))
const toolOf = (w = '') => w.replace(/^[\\{@&+!]+/, '').replace(/^.*[\\/](?=.)/, '').replace(/\.(exe|cmd)$/i, '').toLowerCase()
const spaced = (w = '') => /\s/.test(w)
// Where a segment's own command starts, and its tool: the first the guard knows (docker compose run app npm ...),
// past a service that is called test.
const lead = (words, strict) => {
  const own = words.findIndex(w => !PREFIX.test(w))
  const start = own < 0 ? words.length : own
  const known = strict || isKnown(toolOf(words[start])) ? -1 : words.findIndex((w, i) => i > start && !/^(\.|test)$/.test(w) && isKnown(toolOf(w)))
  return [start, known < 0 ? start : known]
}
// A line too odd to parse is cut at every quote and separator, so nothing in it hides. There only a new line,
// ; or & ends a pipe.
const piece = (text, sep) => ({ ...segments('x')[0], text, words: text.trim().split(/\s+/), pipe: !/[\n;&]/.test(sep), grouped: true })
const parse = t => segments(t) ?? t.split(/([\n;&|()`"'{}]+)/).flatMap((x, n, all) => (n % 2 ? [] : piece(x, all[n - 1] ?? ';')))

// An inline program that can only read and edit files: node or python, given its code on the line, importing nothing
// but file and text modules, with no way to run a command and no script it could write one into. What its strings
// hold is text (issue #164). Anything else in it, or a doubt, and its strings are judged as commands.
const EDITOR = /^(node|python[\d.]*|py)$/
const QUIET = /^(npm|pnpm|yarn|eslint|prettier|pytest|tsc|mkdir|cp|mv|rm|touch|sort|uniq|diff|true|sleep)$/
const PLAIN = { node: /^(fs|fs\/promises|path|os|url|util|crypto|assert)$/, py: /^(re|json|sys|io|os|glob|shutil|pathlib|textwrap|datetime|time|collections|itertools|string|difflib|hashlib|csv)$/ }
const SCRIPT = /\.husky|(^|[\\/])hooks\b|\.(sh|bash|zsh|command|ps1|bat|cmd)$/i
const CAN_RUN = /subprocess|startfile|child_process|system|popen|exec|spawn|fork|eval|getattr|__import__|importlib|process\.binding|globalThis|new function|chmod|\.husky|[\\/'"]hooks\b|\.(sh|bash|zsh|command|ps1|bat|cmd)\b|makefile|package\.json/i
function onlyEdits(words, bodies) {
  const [start, at] = lead(words)
  const rest = words.slice(at + 1)
  const inline = rest.findIndex(w => /^(-[a-z]{0,3}[cep]|--eval|--print)$/.test(w))
  // Code on the line or in a heredoc, never a script file, an assignment before it (NODE_OPTIONS) or a module
  // loaded beside it (-r).
  const given = inline >= 0 ? rest.slice(0, inline).every(w => /^(-u|--input-type=\w+)$/.test(w)) : bodies.length > 0 && rest.every(w => /^(-|-u|--input-type=\w+)$/.test(w))
  const loads = rest.some(w => /^(-r|--require|--import|--(experimental-)?loader)(=|$)/.test(w)) || words.slice(0, start).some(w => w.includes('='))
  if (!EDITOR.test(toolOf(words[at])) || !given || loads) return false
  const code = [...rest, ...bodies].join('\n')
  const imports = [...code.matchAll(/\b(?:require|import)\s*\(\s*(?:['"`](?:node:)?([^'"`]*)['"`]\s*\))?|\bfrom\s*['"`](?:node:)?([^'"`]*)|\bfrom\s+([\w.]+)\s+import\b|(?:^|[;:])[ \t]*import[ \t]+(?!\(|[^\n]*\bfrom\s+['"`])(['"`\w., \t]+)/gm)]
    .flatMap(m => (m[1] ?? m[2] ?? m[3] ?? m[4] ?? '?').split(',').map(x => x.trim()))
  return !CAN_RUN.test(code) && imports.every(m => PLAIN[toolOf(words[at]) === 'node' ? 'node' : 'py'].test(m))
}

export function commands(line, isScript = () => false) {
  const runs = []
  const vars = new Map()
  const value = w => w.replace(/\$(?:(\w+)|\{(\w+)\})/g, (all, a, b) => vars.get(a ?? b) ?? all)
  let inert = false
  // What else stands on the line could run what the program wrote, unless it is a tool known not to, or a node or
  // python file, so that a test run may follow an edit.
  const whole = parse(line)
  const runsMore = !whole.every(p => {
    const [start, at] = lead(p.words)
    const [tool, code] = [toolOf(p.words[at]), p.heredocs.map(h => h.body)]
    if (p.subs.length || p.words.some(w => /^(NODE_|PYTHON|PATH=)/.test(w)) || [...p.words, ...p.outs].some(w => !spaced(w) && SCRIPT.test(w))) return false
    if (start === p.words.length) return true
    if (start > 0 && p.words.slice(0, start).some(w => w.includes('='))) return false
    if (tool === 'git' && p.words.some(w => /^-c/.test(w))) return false
    if (/^(npm|pnpm|yarn)$/.test(tool) && (!/^(test|run|install|ci|lint)$/.test(p.words[at + 1]) || p.words.some(w => /^--script-shell/.test(w)))) return false
    if (EDITOR.test(tool)) return start === at && (onlyEdits(p.words, code) || /^[\w./-]+\.\w+$/.test(p.words[at + 1] ?? '') || p.words[at + 1] === '--test' || /^-m (pytest|unittest)$/.test(p.words.slice(at + 1, at + 3).join(' ')))
    return start === at && !/[\\/$`]/.test(p.words[at]) && (TEXT.test(tool) || QUIET.test(tool)) && !p.words.some(w => RUNS.test(w.split('=', 1)[0]))
  })
  const walk = (parts, strict, depth, seg, fed) => {
    if (depth > 8) throw new Error('the command is nested too deep to judge')
    const heads = parts.map(p => toolOf(p.words[lead(p.words)[1]]))
    const anyShell = heads.some(t => SHELL.test(t))
    const toScript = (p, t) => [...p.outs, ...(t === 'tee' ? p.words.slice(1) : [])].some(f => !/^(-|\d|\/dev\/)/.test(f) && isScript(f))
    // Which segments feed one that runs its input.
    const feeds = []
    for (let n = parts.length - 1; n > 0; n--) {
      const [p, t] = [parts[n], heads[n]]
      const runsInput = SHELL.test(t) || /^(xargs|parallel|claude|at|batch)$/.test(toolOf(p.words[0])) || toScript(p, t) || (PROGRAM.test(t) && p.words.slice(lead(p.words)[1] + 1).every(w => w.startsWith('-')))
      feeds[n - 1] = p.pipe && (runsInput || feeds[n])
    }
    let fetched = false
    for (const [n, p] of parts.entries()) {
      const words = p.words.map(value)
      const [start, at] = lead(words, strict)
      const inner = (t, isStrict) => walk(parse(t), isStrict, depth + 1, seg ?? p.text, false)
      // $CMD, with CMD set earlier to a whole command, and env -S with one.
      if (spaced(words[start]) && (words[start] !== p.words[start] || words[start - 1] === '-S')) {
        inner(words.slice(start).join(' '), strict)
        continue
      }
      const env = words.slice(0, start).filter(w => /^\w+=/.test(w))
      if (start === words.length) for (const e of env) if (!/[$`]/.test(e) && e.length < 300) vars.set(e.split('=')[0], e.slice(e.indexOf('=') + 1))
      const cloud = [...[...vars].map(v => v.join('=')), ...env].filter(e => /^(AWS|AZURE|CLOUDSDK|GOOGLE|KUBE)/.test(e))
      const tool = toolOf(words[at])
      let first = at + 1
      if (GLOBALS.test(tool)) while (words[first]?.startsWith('-')) first += VALUE.test(words[first]) ? 2 : 1
      const flags = words.slice(at + 1, first)
      const args = words.slice(first)
      const all = tool === 'node' && flags.includes('--check') ? [...flags, ...args] : [...args, ...flags]
      const bodies = p.heredocs.map(h => h.body)
      const isText = TEXT.test(tool) || SDLC.test(args[0] ?? '')
      const sinks = fed || feeds[n] || toScript(p, tool) || (p.outs.length > 0 && anyShell)
      const show = w => {
        if (!spaced(w) || tool === 'claude' || (isText && (sinks || (/\$[\w({]/.test(w) && !CARRIES.test(tool))))) return w
        return isText && args[0] !== 'api' && !SDLC.test(w) ? '\u00b7' : w.slice(0, 300).replace(/\s+/g, '\u00b7')
      }
      const run = { strict, inert, top: !depth && !p.grouped, seg: seg ?? p.text, fed: sinks, ins: [], outs: [], flags: [], paths: [], known: isKnown(tool) }
      if (at > start) runs.push({ ...run, known: false, tool: toolOf(words[start]), args: words.slice(start + 1, at), text: words.slice(start).map(show).join(' ') })
      const strings = t => t.split(/['"`\n]+/)
      const paths = PROGRAM.test(tool) ? [...all, ...bodies].flatMap(strings).filter(x => !spaced(x)) : []
      const text = [tool, ...all.map(show), ...cloud, ...(feeds[n] ? bodies : [])].join(' ')
      const own = { ...run, tool, args, flags, paths, text, ins: p.ins.map(value), outs: p.outs.map(value) }
      runs.push(own)
      for (const s of p.subs) walk(s, strict, depth + 1, seg ?? p.text, SHELL.test(tool) || tool === 'claude' || p.words[0]?.startsWith('$()'))
      // A download reaches a shell through a pipe, or as the first thing the shell is given: sh -c "$(curl ...)".
      const given = args.find(a => !a.startsWith('-')) ?? ''
      fetched = (fetched && p.pipe) || FETCH.test(tool)
      own.download = SHELL.test(tool) && (fetched || FETCH.test(toolOf(given)) || (given.startsWith('$()') && runs.slice(runs.indexOf(own)).some(r => FETCH.test(r.tool))))
      // An alias is the command it stands for.
      const rest = args.slice(1).filter(a => !spaced(a)).join(' ')
      if (tool === 'alias') for (const a of args) inner(a.replace(/^[^=]*=/, ''), false)
      if (tool === 'git') for (const f of flags.filter(f => /^alias\./i.test(f))) inner(`${f.replace(/^[^=]*=/, 'git ').replace(/^git !/, '')} ${rest}`, false)
      // Its arguments and heredocs, as far as they run: whole, as an inline program's strings, or not at all.
      const code = t => strings(t).filter(spaced).forEach(x => inner(x, true))
      const wasInert = inert
      inert ||= !runsMore && !sinks && p.outs.every(f => /^(\d+|\/dev\/null)$/.test(f)) && onlyEdits(words, bodies)
      const from = all.findIndex(a => RUNS.test(a.split('=', 1)[0]))
      if (SHELL.test(tool) || (sinks && /^(echo|printf|cat)$/.test(tool))) inner(args.join(' '), false)
      else if (from >= 0) inner(all.slice(from).join(' ').replace(/\s--exec=/g, ' ').replace(/^[\w-][^\s=]*[\s=]*/, ''), false)
      if (!isText && !SHELL.test(tool)) all.filter(spaced).forEach(a => (PROGRAM.test(tool) ? code(a) : inner(a, true)))
      for (const h of p.heredocs) {
        if (SHELL.test(tool) || (isText && sinks)) inner(h.body, false)
        else if (PROGRAM.test(tool)) code(h.body)
        else if (!isText || (!h.quoted && !CARRIES.test(tool))) inner(h.body, true)
      }
      inert = wasInert
    }
  }
  walk(whole, false, 0, null, false)
  return runs
}
