// Stop and SubagentStop: refuse to finish while added lines hold a secret. Only added lines are
// checked, so text that was already there is left alone. House style is checked when a file is written.
import fs from 'node:fs'
import path from 'node:path'
import { root, git, isFile, readStdin, configFile, loadConfig, listFeatures, runtimePath, baseCommit, SECRET, unmodifiedKit } from '../lib.mjs'

const input = readStdin()
if (input.stop_hook_active) process.exit(0)
const dir = root(input.cwd)

const added = []
let file = ''
// -z gives each name as it is: git quotes one with a tab or a quote in it otherwise.
const names = args => git(`${args} -z`, dir).split('\0').filter(Boolean)
const untracked = names('ls-files --others --exclude-standard')
for (const line of git('diff -U0 --no-color HEAD', dir).split('\n')) {
  if (line.startsWith('+++ ')) file = line.slice(6)
  else if (line.startsWith('+') && !line.startsWith('+++')) added.push([file, line.slice(1)])
}
for (const f of untracked) {
  const full = path.join(dir, f)
  // A dangling link, a nested repo or a file it may not read never stops the check of the rest.
  try {
    if (!isFile(full) || fs.statSync(full).size > 1e6) continue
    for (const line of fs.readFileSync(full, 'utf8').split('\n')) added.push([f, line])
  } catch { /* unreadable: nothing to check in it */ }
}

const problems = []
for (const [f, line] of added) {
  if (f.startsWith('.ai-sdlc/')) continue
  if (SECRET.test(line)) problems.push(`${f}: looks like a secret`)
}
if (problems.length) {
  const unique = [...new Set(problems)].slice(0, 20)
  console.log(JSON.stringify({ decision: 'block', reason: `[ai-sdlc] Fix before finishing:\n- ${unique.join('\n- ')}` }))
  process.exit(0)
}

// Code on a branch that no open work lists (no-spec-code): said once per branch, so the agent opens the
// work or tells the person why it has none. Only in a repo that runs ai-sdlc, never on a protected branch.
const noSpec = noSpecCode()
if (noSpec) console.log(JSON.stringify({ decision: 'block', reason: noSpec }))

function noSpecCode() {
  // The main session's stop only: a subagent's would spend the once-per-branch message where nobody acts on it.
  if (input.hook_event_name === 'SubagentStop' || !fs.existsSync(configFile(dir))) return null
  const cfg = loadConfig(dir)
  const branch = git('rev-parse --abbrev-ref HEAD', dir)
  if (!branch || branch === 'HEAD' || cfg.protectedBranches.includes(branch)) return null
  const file = runtimePath(dir, 'no-spec-said.json')
  let said = {}
  try { said = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { /* nothing said yet */ }
  if (said[branch]) return null
  // Verify closes the work while its PR still waits for the merge, so only a merge or a person's close ends it here.
  if (listFeatures(dir).some(s => s.branch === branch && !s.merged && !s.closedReason)) return null
  const base = baseCommit(dir, cfg)
  const changed = [...(base ? names(`diff --name-only ${base}`) : []), ...untracked]
  const docs = f => f.startsWith(`${cfg.specsDir}/`) || f.startsWith('.ai-sdlc/') || /^(docs|knowledge|changelog\.d)\//.test(f) || /\.(md|txt)$/i.test(f)
  // The branch that sets the plugin up holds what init-repo wrote, as it wrote it: that is not work without a spec.
  const setUp = changed.includes('.ai-sdlc/config.json') && !(base && git(`ls-tree --name-only ${base} .ai-sdlc/config.json`, dir))
  const kit = f => setUp && (unmodifiedKit(dir, f) || ['.claude/settings.json', '.github/CODEOWNERS', '.globalconfig'].includes(f))
  const code = [...new Set(changed.filter(f => !docs(f) && !kit(f)))]
  if (!code.length) return null
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify({ ...said, [branch]: new Date().toISOString() }, null, 2) + '\n')
  return `[ai-sdlc] ${branch} changes code with no open spec (${code.slice(0, 5).join(', ')}${code.length > 5 ? ', ...' : ''}). Open the work for it (sdlc init, bug or task) so the gates and the PR review see it, or tell the person why this change needs none. Said once for this branch.`
}
