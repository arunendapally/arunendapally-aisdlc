// SessionStart: every session cold-starts from the repo, so tell it where the work stands. Kept short
// (retire-routing): routing, status and reminders belong to Claude projects and GitHub, so the banner
// only says what a session must know to stay safe and where the knowledge is.
import { STAGES, sessionRepo, sessionRepos, loadConfig, isPaused, isFrozen, listFeatures, stageSpec, readStdin, laneName } from '../lib.mjs'
import { check } from '../knowledge.mjs'

const { cwd } = readStdin()
const dir = sessionRepo(cwd)
const repos = [dir, ...sessionRepos(cwd)]
const lines = ['[ai-sdlc] This repo uses the ai-sdlc checks kit. Work ends at a raised PR; who reviews and merges it is the org\'s process.']
const { configError } = loadConfig(dir)
if (configError) lines.push(`CONFIG BROKEN: ${configError}`)
if (repos.some(isPaused)) lines.push('AGENTS ARE PAUSED by a human. Do not write or run anything until a human resumes them.')
if (repos.some(isFrozen)) lines.push('The error budget is spent: no new full or light features (sdlc init is refused); bug, hotfix and reliability work comes first.')
const open = listFeatures(dir).filter(s => !s.closedAt)
for (const s of open) {
  const gate = s.gates[s.stage]?.status ?? 'not requested'
  lines.push(`- ${s.feature}: ${STAGES[s.stage].name}, ${laneName(s)}, branch ${s.branch}, gate ${gate} (owner: ${stageSpec(s).owner})`)
}
// Finished work closes from its merged PR (merged-closes-spec): no one types a close for it.
if (open.length) lines.push('If any of these has merged, "sdlc merged" closes it from its PR and green checks; starting new work does the same.')
const kb = check(dir)
if (kb.count) {
  lines.push(`Knowledge: ${kb.count} pages in knowledge/ (index: knowledge/index.md), ${kb.stale.length} stale. Before changing an area, run "sdlc.mjs knowledge for <files>" and read what it lists.`)
} else {
  lines.push('Knowledge: knowledge/ is empty. As you learn this codebase, write pages there (see the knowledge template).')
}
lines.push('A gate passes only when "sdlc request" says so. Never claim a gate is passed.')
console.log(lines.join('\n'))
