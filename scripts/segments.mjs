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
        while (i < cmd.length && cmd[i] !== '\n') i++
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
const TEXT = /^(git|gh|sdlc|echo|printf|write-output|write-host|cat|tee|grep|egrep|fgrep|rg|sed|jq|yq|head|tail|less|more|ls|stat|wc|test|\[\[?|cd|type|get-content|select-string)$/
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
// Where a segment's own command starts, and its tool: the first the guard knows (docker compose run app npm ...).
const lead = (words, strict) => {
  const own = words.findIndex(w => !PREFIX.test(w))
  const start = own < 0 ? words.length : own
  const known = strict || isKnown(toolOf(words[start])) ? -1 : words.findIndex((w, i) => i > start && w !== '.' && isKnown(toolOf(w)))
  return [start, known < 0 ? start : known]
}
// A line too odd to parse is cut at every quote and separator, so nothing in it hides. There only a new line,
// ; or & ends a pipe.
const piece = (text, sep) => ({ ...segments('x')[0], text, words: text.trim().split(/\s+/), pipe: !/[\n;&]/.test(sep), grouped: true })
const parse = t => segments(t) ?? t.split(/([\n;&|()`"'{}]+)/).flatMap((x, n, all) => (n % 2 ? [] : piece(x, all[n - 1] ?? ';')))

export function commands(line) {
  const runs = []
  const vars = new Map()
  const value = w => w.replace(/\$(?:(\w+)|\{(\w+)\})/g, (all, a, b) => vars.get(a ?? b) ?? all)
  const walk = (parts, strict, depth, seg) => {
    if (depth > 8) throw new Error('the command is nested too deep to judge')
    for (const p of parts) {
      const words = p.words.map(value)
      const [start, at] = lead(words, strict)
      const inner = (t, isStrict) => walk(parse(t), isStrict, depth + 1, seg ?? p.text)
      // $CMD, with CMD set earlier to a whole command, and env -S with one.
      if (spaced(words[start]) && (words[start] !== p.words[start] || words[start - 1] === '-S')) {
        inner(words.slice(start).join(' '), strict)
        continue
      }
      const env = words.slice(0, start).filter(w => /^\w+=/.test(w))
      if (start === words.length) for (const e of env) if (!/[$`]/.test(e) && e.length < 300) vars.set(e.split('=')[0], e.slice(e.indexOf('=') + 1))
      const tool = toolOf(words[at])
      let first = at + 1
      if (GLOBALS.test(tool)) while (words[first]?.startsWith('-')) first += VALUE.test(words[first]) ? 2 : 1
      const flags = words.slice(at + 1, first)
      const args = words.slice(first)
      const all = [...args, ...flags]
      const isText = TEXT.test(tool) || SDLC.test(args[0] ?? '')
      const show = w => {
        if (!spaced(w) || tool === 'claude' || (isText && /\$[\w({]/.test(w) && !CARRIES.test(tool))) return w
        return isText && args[0] !== 'api' && !SDLC.test(w) ? '\u00b7' : w.slice(0, 300).replace(/\s+/g, '\u00b7')
      }
      const run = { strict, top: !depth && !p.grouped, seg: seg ?? p.text, ins: [], outs: [], flags: [], known: isKnown(tool) }
      if (at > start) runs.push({ ...run, known: false, tool: toolOf(words[start]), args: words.slice(start + 1, at), text: words.slice(start).map(show).join(' ') })
      runs.push({ ...run, tool, args, flags, ins: p.ins.map(value), outs: p.outs.map(value), text: [tool, ...all.map(show)].join(' ') })
      for (const s of p.subs) walk(s, strict, depth + 1, seg ?? p.text)
      // Its arguments and heredocs, as far as they run: whole, as an inline program's strings, or not at all.
      const code = t => t.split(/['"`\n]+/).filter(spaced).forEach(x => inner(x, true))
      const from = all.findIndex(a => RUNS.test(a.split('=', 1)[0]))
      if (SHELL.test(tool)) inner(args.join(' '), false)
      else if (from >= 0) inner(all.slice(from).join(' ').replace(/\s--exec=/g, ' ').replace(/^[\w-][^\s=]*[\s=]*/, ''), false)
      if (!isText && !SHELL.test(tool)) all.filter(spaced).forEach(a => (PROGRAM.test(tool) ? code(a) : inner(a, true)))
      for (const h of p.heredocs) {
        if (SHELL.test(tool)) inner(h.body, false)
        else if (PROGRAM.test(tool)) code(h.body)
        else if (!isText || (!h.quoted && !CARRIES.test(tool))) inner(h.body, true)
      }
    }
  }
  walk(parse(line), false, 0, null)
  return runs
}
