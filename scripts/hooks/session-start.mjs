// SessionStart: every session cold-starts from the repo, so tell it where the work stands. Kept short
// (retire-routing): routing, status and reminders belong to Claude projects and GitHub, so the banner
// only says what a session must know to stay safe and where the knowledge is.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { STAGES, sessionRepo, sessionRepos, configFile, loadConfig, isPaused, isFrozen, listFeatures, stageSpec, readStdin, laneName } from '../lib.mjs'
import { check } from '../knowledge.mjs'

const { cwd } = readStdin()
const dir = sessionRepo(cwd)
const repos = [dir, ...sessionRepos(cwd)]
// "sdlc" is on no PATH, so every session hunted for it (first-run-friction). Not a bin/ folder: claude.ai
// does not install a plugin that has one.
const command = `Where the docs say "sdlc ...", run: node "${path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'sdlc.mjs')}" ...`
if (!repos.some(d => fs.existsSync(configFile(d)))) {
  console.log(`[ai-sdlc] The ai-sdlc plugin is on, but this repo is not set up yet: when the person asks for it, run "sdlc init-repo" on a new branch. ${command}`)
  process.exit(0)
}
const lines = ['[ai-sdlc] This repo uses the ai-sdlc checks kit. Work ends at a raised PR; who reviews and merges it is the org\'s process.', command]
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
