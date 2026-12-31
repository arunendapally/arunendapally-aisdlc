// Shared state and policy for the ai-sdlc plugin. No dependencies: Node 18+ only.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execSync, execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// ADR-0003: one spec gate (the PRD plus acceptance.feature), Design only in the full lane, Build on
// checks in every lane. Stage numbers keep their old meaning; there is no stage 2 any more.
export const STAGES = {
  1: { name: 'Define', artefact: 'prd.md', owner: 'product lead',
    headings: ['## Problem', '## Users and jobs', '## Questions asked', '## Assumptions', '## Requirements', '## Non-functional requirements', '## Never', '## Out of scope', '## Outcome metric', '## Open questions'] },
  3: { name: 'Design', artefact: 'design.md', owner: 'architect + product lead',
    headings: ['## Decisions', '## Data model', '## Contracts', '## Threat model', '## Error handling', '## Data and tenancy', '## Test plan', '## Run it'] },
  4: { name: 'Build', artefact: 'tasks.md', owner: 'checks (gate green, small diff)',
    headings: ['## Tasks'] },
  5: { name: 'Verify', artefact: 'pr.md', owner: 'checks (gate green, review clean)',
    headings: ['## Summary', '## Test results', '## Pre-review', '## Not verified'] },
  6: { name: 'Release', artefact: 'release.md', owner: 'release owner',
    headings: ['## Rollout', '## Rollback (tested)', '## Probes'] },
}

// Which stages each lane runs. Bug and hotfix lanes keep one document for the whole run,
// which is also the PR body. ADR-0008: every lane ends at Verify, and Build and Verify pass on checks;
// who approves and merges the PR is the org's rule, not the plugin's.
const BUG_BUILD = ['## Repro', '## Expected and actual', '## Root cause', '## Fix']
const HOTFIX_BUILD = ['## Incident', '## Fix', '## Rollback']
const SMALL_VERIFY = ['## Test results', '## Pre-review', '## Not verified']
export const LANES = {
  full: { stages: [1, 3, 4, 5], auto: [4, 5] },
  // The light lane has no design.md, so its design is "## Approach" in tasks.md (requirements, not solutions).
  // Its PRD requires only the Intent, Requirements and Out of scope (light-prd-weight): a Scrum story already
  // has its why and its criteria, so the other PRD sections, its Definition of done, assumption tags and
  // non-functional lines warn instead of refusing. The full lane keeps them all. Its templates hold only that
  // much too, and a task list is optional (short-light-path): a section in a template gets written.
  light: { stages: [1, 4, 5], auto: [4, 5], headings: { 1: ['## Requirements', '## Out of scope'], 4: ['## Approach'] }, advisory: [1] },
  bug: {
    stages: [4, 5], auto: [4, 5], artefact: 'bug.md',
    headings: { 4: BUG_BUILD, 5: [...BUG_BUILD, ...SMALL_VERIFY] },
    owners: { 4: 'checks (repro red, gate green, small diff)' },
  },
  hotfix: {
    stages: [4, 5], auto: [4, 5], artefact: 'hotfix.md',
    headings: { 4: HOTFIX_BUILD, 5: [...HOTFIX_BUILD, ...SMALL_VERIFY], 6: [...HOTFIX_BUILD, ...SMALL_VERIFY, '## Probes', '## Follow-up'] },
    owners: { 4: 'checks (gate green, small diff)' },
  },
}

LANES.task = {
  stages: [4, 5], auto: [4, 5], artefact: 'task.md',
  headings: { 4: ['## Change', '## Why', '## Behaviour change'], 5: ['## Change', '## Why', '## Behaviour change', ...SMALL_VERIFY] },
  owners: { 4: 'checks (gate green, small diff)' },
}

// Two lanes (0.13.0, Arun 2026-12-18): full and light. Bug, task and hotfix are kinds of the light lane that
// keep their one document and start at Build; LANES above keeps their shape under the kind's name. A
// feature started before 0.13.0 stored the kind as its lane, and reads the same.
export const WORK_KINDS = ['bug', 'task', 'hotfix']
export function shapeOf(state) {
  if (WORK_KINDS.includes(state.lane)) return state.lane
  if (state.lane === 'light') return (state.kinds ?? []).find(k => WORK_KINDS.includes(k)) ?? 'light'
  return state.lane ?? 'full'
}
// How a person reads it: "full lane", "light lane", or "light lane (bug)".
export function laneName(state) {
  const shape = shapeOf(state)
  return WORK_KINDS.includes(shape) ? `light lane (${shape})` : `${shape} lane`
}

// What kind of work it is adds sections (and owners) to whatever lane it runs in.
// Sections are keyed by stage and land in that stage's artefact for the lane.
export const KINDS = {
  brownfield: { headings: { 1: ['## Current system'], 4: ['## Characterisation tests'] } },
  perf: { headings: { 1: ['## Performance budget'], 4: ['## Benchmark before'], 5: ['## Benchmark after'] } },
  // API work: an OpenAPI file is the contract; a breaking change must be declared.
  api: { headings: { 1: ['## API changes'] } },
  // An additive migration runs in the light lane with a down migration and the DBA on the PR. One that
  // alters or drops what exists needs the full lane (see destructiveMigrations).
  // Data work keeps one document the DBA owns, db-design.md, the data contract as openapi.yaml is the
  // API's. Its sections are due stage by stage and stay due, so the light lane, which has no Design
  // stage, is asked for the data model and migration plan at Build.
  // A feature started before db-design.md (no state.dataDoc) keeps the old homes, so its approvals hold.
  data: {
    artefact: 'db-design.md',
    headings: { 1: ['## Data impact'], 3: ['## Data model', '## Migration plan (expand-contract)'], 4: ['## Rehearsal', '## Down migration'], 6: ['## Backout'] },
    legacy: { 1: ['## Data impact'], 3: ['## Migration plan (expand-contract)', '## Rehearsal'], 4: ['## Down migration'], 6: ['## Backout'] },
    owners: { 3: 'DBA' },
  },
}

// Migrations that alter or drop what already exists: these are the hard-to-undo changes.
const DESTRUCTIVE = /\b(DROP\s+(TABLE|COLUMN|INDEX|CONSTRAINT)|TRUNCATE|RENAME\s+(TABLE|COLUMN|TO)|ALTER\s+COLUMN|ALTER\s+TABLE\s+\S+\s+(DROP|RENAME|ALTER|MODIFY))\b|\b(dropTable|dropColumn|renameColumn|renameTable|alterColumn|remove_column|rename_column|drop_table)\b/i
// A down migration is the backout the data kind asks for: it drops what its up migration added, so only the up counts.
const DOWN = ['**/down/**', '**/*.down.sql', '**/down.sql']
// "x_down.sql" is one only beside its up file: an up migration may be called scale_down.
const isDown = (dir, f) => matches(f, DOWN) || (/[_-]down\.sql$/.test(f) && ['_up.sql', '-up.sql', '.sql'].some(up => isFile(path.join(dir, f.replace(/[_-]down\.sql$/, up)))))
export function destructiveMigrations(dir, cfg = loadConfig(dir)) {
  return changedFiles(dir, cfg).map(f => f.file)
    .filter(f => !isDown(dir, f) && matches(f, ['**/migrations/**', '**/*.sql', '**/schema.prisma']) && isFile(path.join(dir, f)) && DESTRUCTIVE.test(fs.readFileSync(path.join(dir, f), 'utf8')))
}

// The artefact, sections and owner of a stage, as the feature's lane and kinds define them.
// A gate the trust ledger promoted runs on checks, unless the error budget is frozen.
export function stageSpec(state, stage = state.stage, trusted = []) {
  const lane = LANES[shapeOf(state)] ?? LANES.full
  // A data feature started before db-design.md keeps its sections in the stage documents (legacy).
  const kinds = (state.kinds ?? []).map(k => KINDS[k]).filter(Boolean)
    .map(k => (k.artefact && k.legacy && !state.dataDoc ? { ...k, artefact: undefined, headings: k.legacy } : k))
  // A kind with its own document checks every section due up to this stage, in that document.
  const docs = {}
  for (const k of kinds.filter(k => k.artefact)) {
    const due = Object.entries(k.headings).filter(([s]) => Number(s) <= stage).flatMap(([, h]) => h)
    if (due.length) docs[k.artefact] = [...new Set([...(docs[k.artefact] ?? []), ...due])]
  }
  // Other kind sections land in the lane's artefact. A one-document lane (bug, task, hotfix) carries
  // every kind section up to the current stage, since there is no earlier document to hold them.
  const extra = kinds.filter(k => !k.artefact).flatMap(k => Object.entries(k.headings ?? {})
    .filter(([s]) => lane.artefact ? Number(s) <= stage && lane.stages.includes(stage) : Number(s) === stage)
    .flatMap(([, h]) => h))
  const owners = [lane.owners?.[stage] ?? STAGES[stage].owner, ...kinds.map(k => k.owners?.[stage]).filter(Boolean)]
  return {
    name: STAGES[stage].name,
    artefact: lane.artefact ?? STAGES[stage].artefact,
    headings: [...new Set([...(lane.headings?.[stage] ?? STAGES[stage].headings), ...extra])],
    docs,
    owner: owners.join(' + '),
    isAuto: (lane.auto ?? []).includes(stage) || trusted.includes(`${shapeOf(state)}:${stage}`),
  }
}

// gh api writes, however the method is spelled: an explicit -X or --method other than GET, or fields or an
// input file with no method, which gh sends as POST (guard-false-blocks). A GraphQL query that is not a
// mutation only reads. Raising a PR, assigning it, labelling it and asking for review are the plugin's own
// last step (ADR-0008), so a POST to those endpoints passes; merging, closing and editing do not.
const GH_API = 'gh\\s+api\\b(?!\\s+graphql\\b(?!.*\\bmutation\\b))'
// Opening an issue and commenting on one pass too (guard-friction): both are undone by a person in a click.
// The number may be xargs' {} or a shell variable, when the PR was raised in the same command.
const GH_NUM = '(\\d+|\\{\\}|\\$\\{?\\w+\\}?)'
// So do a label the repo lacks and a comment on a line of a PR. {owner} and {repo} are gh's own placeholders.
const GH_NAME = '([\\w.-]+|\\{\\w+\\}|\\$\\{?\\w+\\}?)'
const GH_RAISE = `\\s/?repos/${GH_NAME}/${GH_NAME}/(labels|pulls|pulls/${GH_NUM}/(requested_reviewers|comments(/${GH_NUM}/replies)?)|issues|issues/${GH_NUM}/(assignees|labels|comments))(?![\\w/])`
const GH_API_WRITES = [
  `${GH_API}(?!(?=.*(-X|--method)[\\s=]*POST\\b)(?=.*${GH_RAISE})).*(-X|--method)[\\s=]*(?!GET\\b)[A-Z]+`,
  `${GH_API}(?!.*(-X|--method)[\\s=]*[A-Z])(?!.*${GH_RAISE}).*\\s(-f|-F|--field|--raw-field|--input)(?=[\\s=])`,
]

// The names a repo commits as a template of its .env file.
export const ENV_TEMPLATE = 'example|sample|template|dist'
// A rehearsal changes nothing; --dry-run=false and =none are the real thing.
const REAL = '(?!.*\\s--dry-run(=(client|server|true))?(\\s|$))'

export const DEFAULT_CONFIG = {
  specsDir: 'specs',
  // A repo's own house style: words or characters agents may not write. Ours is not a customer's.
  bannedText: [],
  protectedBranches: ['main', 'master'],
  // The branch a new piece of work gets (branch-convention): {slug} is its name, {ticket} the tracker id
  // from --ticket or --issue, dropped with its separator when there is none. A repo sets its own.
  branchNames: { full: 'feature/{ticket}-{slug}', light: 'feature/{ticket}-{slug}', bug: 'bugfix/{ticket}-{slug}', task: 'chore/{ticket}-{slug}', hotfix: 'hotfix/{ticket}-{slug}' },
  denyPaths: ['.ai-sdlc/**', '.git/ai-sdlc/**','**/.claude/settings*.json', '**/.env', '**/.env.*', '**/*.pem', '**/*.key', '**/id_rsa*', '**/*.tfstate', '**/*.tfstate.*'],
  askPaths: ['.github/workflows/**', '.github/CODEOWNERS', 'CODEOWNERS', '.claude/agents/**', '.claude/hooks/**', '.mcp.json'],
  highRiskPaths: ['**/auth/**', '**/payments/**', '**/migrations/**', 'infra/**', 'terraform/**'],
  deployPatterns: ['vercel\\b.*(--prod|--target[= ]production|\\bpromote\\b|\\balias\\b)', 'terraform\\s+apply', 'netlify\\s+deploy\\b.*--prod', 'fly(ctl)?\\s+deploy\\b',
    'firebase(-tools)?(@\\S+)?\\s+deploy\\b', 'wrangler\\s+(deploy|publish)\\b', '(npm|pnpm|yarn)\\s+(run\\s+)?deploy\\b', `kubectl\\s+(apply|delete|rollout(?!\\s+(status|history)\\b))${REAL}`, `helm\\s+(install|upgrade)${REAL}`, `(npm|pnpm|cargo|poetry|uv|hatch|flit)\\s+publish${REAL}`, `yarn\\s+(npm\\s+)?publish${REAL}`, 'twine\\s+upload\\b', 'gem\\s+push\\b', 'dotnet\\s+nuget\\s+push\\b',
    'gh\\s+pr\\s+merge', 'gh\\s+release\\s+create', 'gh\\s+(ruleset|secret|repo\\s+edit)\\b', ...GH_API_WRITES, 'git\\s+config\\b.*\\balias\\.',
    // A person's verbs are refused when a command runs them, never when a message, a file or git names them
    // (guard-permissions): each pattern starts where a command starts.
    '(^|[\\n|;&(])\\s*(npx\\s+)?sdlc\\s+(settle|approve|reject|lane|hotfix|intent|autonomy|trust|distrust|resume|unfreeze|close|gate-command|proof-command)\\b',
    // The same verbs through the CLI's terminal path, and the hook fed a prompt by hand, are a person's alone.
    '(^|[\\n|;&(])\\s*node\\s+\\S*sdlc\\.mjs["\']?\\s+(settle|approve|reject|lane|hotfix|intent|autonomy|distrust|resume|unfreeze|close|gate-command|proof-command)\\b',
    '(^|[\\n|;&(])\\s*node\\s+["\']?\\S*hooks[\\\\/](user-prompt|answers)\\.mjs',
    // A nested Claude prompted with a verb would reach the prompt hook as if a person typed it.
    '(^|[\\n|;&(])\\s*claude\\b[^\\n]*\\bsdlc\\s+(settle|approve|reject|lane|hotfix|intent|autonomy|trust|distrust|resume|unfreeze|close)\\b'],
  // Production is touched only by read-only probes: a command matching these must also be a probe.
  prodPatterns: ['(^|\\s)(aws|gcloud|az|\\S*/aws-cli)\\s.*\\bprod(uction)?\\b', 'kubectl\\b.*--context[= ]\\S*prod'],
  // House-style text bans apply to these files. A repo can widen it, for example to "**".
  bannedTextPaths: ['**/*.md'],
  // Who may approve each gate, by git user.name. Empty means anyone at the keyboard.
  gateOwners: {},
  // ADR-0010: by default no gate waits for a person; the PR review is where a person decides, and any
  // surface (a Claude project thread, a terminal, CI) can reach it. A repo that wants people at Define and
  // Design sets personGates: true, or names them in gateOwners.
  personGates: false,
  // The repo's full gate, and how to read the passing test count from its output.
  gateCommand: '',
  // The runtime the gate's tests run on, recorded with each run (set it to "python --version" and so on).
  runtimeCommand: 'node --version',
  testCountPattern: '(\\d+)\\s+(?:tests?\\s+)?pass(?:ed|ing)?|pass(?:ed)?[:\\s]+(\\d+)',
  // MCP tools whose action looks like it merges, deploys or changes settings are denied unless listed in mcpAllow.
  // The action is the part of the name after the server's (mcp__server__action), so a server's name never
  // decides it, and an action that starts by reading (mcpReadPattern) is never a human action
  // (guard-false-blocks): get_project_settings reads settings, it does not change them.
  mcpDenyPattern: '(merge|deploy|promote|rollback|release|publish|delete|apply|push|ruleset|protection|secret|setting|permission)',
  mcpReadPattern: '^(get|list|read|search|find|fetch|describe|query|view|count|show|preview)([_-]|[A-Z]|$)',
  // Whole tool names the default pattern misreads (guard-friction): an artifact starts private to its owner,
  // so publishing a version shares nothing, and the memory server holds the agent's own notes.
  mcpSafePattern: '^mcp__(claude-artifacts__(publish_version|publish_files|edit_version)|memory__memory_\\w+)$',
  // MCP tools that act in a browser (navigate, click, type, run script, upload) ask a person unless listed
  // in mcpAllow: pages are content anyone can fill, and a browser can send data anywhere.
  // Computer use (computer_left_click, computer_type and the rest) controls the whole desktop, so it asks too.
  mcpAskPattern: '^(navigate|computer(_\\w+)?|click|type|form_input|fill.*|javascript.*|evaluate.*|file_upload|upload.*|browser_batch)$',
  mcpAllow: [],
  // Shell commands a person lets agents run that the guard would otherwise hand back (regexes, per segment).
  bashAllow: [],
  // Two different loops (ADR-0004). retryCap counts failed checks after a real change; denialCap counts
  // refusals by one guard in one session, after which the session hands back and may only read until a
  // human types. A repo can lower denialCap, never raise it.
  retryCap: 3,
  denialCap: 2,
  // Red runs of the app in a row before the agent reports what it tried (run-like-a-user).
  runCap: 5,
  // Review has to converge (ADR-0005): after this many refused Verify requests, step back and rethink.
  reviewRoundCap: 3,
  // A Read (or a cat) of a file bigger than this, without a slice, is refused with the sliced call.
  maxReadLines: 1500,
  maxReadBytes: 100000,
  // Preview deploys an agent may run, once its branch is on the remote; a preview is never a release.
  previewPatterns: ['\\bvercel\\b(?![^|;&]*(--prod|\\b(alias|promote|env|login|whoami|ls|list|inspect|logs|pull|link)\\b))', '\\bnetlify\\s+deploy\\b(?![^|;&]*--prod)'],
  // Files that run what they contain: a deploy written into one asks a human.
  scriptPaths: ['**/*.sh', '**/*.ps1', '**/*.bat', '**/*.cmd', '**/makefile', '**/justfile', '**/package.json', '**/taskfile.yml'],
  // Small PRs review faster: changed lines allowed per PR, by lane, excluding specs, docs and lock files.
  maxPrLines: { full: 400, light: 300, bug: 200, task: 200, hotfix: 100 },
  // More acceptance scenarios than this at Plan warns that the feature is more than one slice.
  sliceScenarios: 7,
  // The most tokens one slice of a roadmap may need, by estimate (scripts/slices.mjs): about half of a 200k
  // context, so an agent has room to read more than planned and to fix failures.
  sliceTokens: 100000,
  // What a reviewer does not reason about line by line: docs, lockfiles, snapshots, tests (counting them
  // made test-first PRs "too big"), project and tool boilerplate, and this plugin's own state.
  prLineExcludes: ['specs/**', 'docs/**', '**/*.md', '**/package-lock.json', '**/yarn.lock', '**/pnpm-lock.yaml', '**/*.lock', '**/*.snap',
    '**/*.test.*', '**/*.spec.*',
    // End-to-end tests: exactly what the test matrix treats as e2e (testmatrix.mjs DEFAULT_LEVELS).
    'e2e/**', 'tests/e2e/**', 'test/e2e/**', 'playwright/**', '**/*.e2e.*', '**/*.e2e-spec.*', '**/*_test.go', '**/test_*.py', '**/*Tests.cs', '**/*Test.cs', '**/*Test.java', '**/*Test.kt', '**/tests/**/*.rs',
    '**/*.sln', '**/*.csproj', '**/tsconfig*.json', '**/launchSettings.json', '**/appsettings*.json', '**/.gitignore', '.ai-sdlc/**', '.claude/settings.json'],
  // Hours a human gate may wait before it is overdue and escalated, by lane.
  reviewSlaHours: { full: 24, light: 8, bug: 8, task: 8, hotfix: 1 },
  // Earned autonomy is optional (ADR-0003): with trust on, after this many clean human approvals in a
  // row a gate may be promoted to run on checks. These gates are never promoted: every merge and every
  // release. Bug and task merges joined them in ADR-0005, because nothing counts their reverts yet;
  // risk tiers, not streaks, are how merges may later need fewer people.
  trust: false,
  trustThreshold: 10,
  // Who may promote or demote a gate, by git user.name. Empty means anyone at the keyboard.
  trustOwners: [],
  neverTrust: ['full:5', 'light:5', 'full:6', 'light:6', 'hotfix:5', 'hotfix:6', 'bug:5', 'task:5'],
  // A bug fix that needs these is not a bug fix: open a feature instead.
  bugForbidPaths: ['**/package.json', '**/requirements*.txt', '**/pyproject.toml', '**/go.mod', '**/cargo.toml', '**/pom.xml', '**/build.gradle*', '**/migrations/**', '.github/**', 'infra/**', 'terraform/**'],
  // Days after a hotfix ships by which its postmortem must exist.
  postmortemDays: 2,
  // The test proof (ADR-0002): runs the traced test files against the base branch's code, where they
  // must fail. {files} becomes the quoted test files; for Go, {packages} their folders and {tests} their test names; {report}, if used, a JUnit XML path to write.
  proofCommand: '',
  // Days after release by which the outcome metric is read, unless the PRD names a "Read on:" date. Only the
  // lanes listed here open an outcome follow-up (agile change 2 turned it on for light); 0 turns a lane off.
  outcomeWindowDays: { full: 14, light: 7 },
}

// List settings in a repo's config can only add to the plugin's defaults, so a repo file
// (or an agent that slipped past a guard) can never switch a guard off.
const ADDITIVE = ['bannedText', 'bannedTextPaths', 'protectedBranches', 'denyPaths', 'askPaths', 'highRiskPaths', 'deployPatterns', 'prodPatterns', 'bugForbidPaths', 'scriptPaths']

// A read-only production probe: a read verb and no write verb.
export function isProbe(command) {
  return /\b(get|list|ls|describe|show|status|logs|read|head|tail|top|get-\S+|list-\S+|describe-\S+)\b/.test(command) &&
    !/\b(rm|delete|put|create|update|apply|patch|cp|mv|sync|set|scale|rollout|exec|edit|deploy|remove|stop|start|restart|terminate)\b|\b\w+-(delete|put|create|update|set|remove)\b/.test(command)
}

export function root(cwd = process.cwd()) {
  try {
    return execSync('git rev-parse --show-toplevel', { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return cwd
  }
}

// The repos a session works in (issue #155). A cloud thread starts in the folder that holds its clones, which is
// no repo itself: then it is the ai-sdlc repos one level down. None found, the folder itself.
export function sessionRepos(cwd = process.cwd()) {
  if (gitOk('rev-parse --show-toplevel', cwd)) return [root(cwd)]
  try {
    const below = fs.readdirSync(cwd, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => path.join(cwd, e.name))
      // Git is asked only about a linked worktree, whose config may be the main one's: this runs on every tool call.
      .filter(d => fs.existsSync(path.join(d, '.ai-sdlc', 'config.json')) ? fs.existsSync(path.join(d, '.git')) : isFile(path.join(d, '.git')) && fs.existsSync(configFile(d)))
    // A repo and its linked worktrees side by side are one repo.
    const repos = [...new Map(below.map(d => [runtimePath(d, ''), mainWorktree(d) ?? d])).values()]
    return repos.length ? repos : [cwd]
  } catch {
    return [cwd]
  }
}

// The one of them that holds a feature, else the only one, else the folder the session stands in.
export function sessionRepo(cwd, feature) {
  const all = sessionRepos(cwd)
  const holds = d => /^[a-z0-9][a-z0-9-]*$/.test(feature ?? '') && Boolean(readState(featureDir(d, feature), feature))
  return all.length === 1 ? all[0] : all.find(holds) ?? cwd
}

// Git runs with no shell: args split on spaces, a "double-quoted" part kept whole, so nothing in an
// argument (a path, a ref, a ledger location) is ever read as a shell metacharacter. Names come back as they
// are on disk, not quoted, or a name such as résumé.md is a file nobody finds (B-9).
const gitArgv = args => ['-c', 'core.quotePath=false', ...(args.match(/"[^"]*"|\S+/g) ?? []).map(a => a.replace(/^"([^"]*)"$/, '$1'))]

export function git(args, cwd) {
  try {
    return execFileSync('git', gitArgv(args), { cwd, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 }).toString().trim()
  } catch {
    return ''
  }
}

// Whether a git command succeeds, for checks such as "merge-base --is-ancestor" that answer by exit code.
export function gitOk(args, cwd) {
  try {
    execFileSync('git', gitArgv(args), { cwd, stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

// The main worktree of the repo dir belongs to: every linked worktree shares its git common dir.
const mainCache = new Map()
export function mainWorktree(dir) {
  if (!mainCache.has(dir)) {
    const common = git('rev-parse --path-format=absolute --git-common-dir', dir)
    // The parent of the shared git folder, when that is a checkout: a submodule's and a bare repo's is not one.
    const main = common && path.dirname(common)
    mainCache.set(dir, main && fs.existsSync(path.join(main, '.git')) ? main : null)
  }
  return mainCache.get(dir)
}

// Logs the hooks write (audit.jsonl, denials.json, retro-due.json) live in the git common dir, shared
// by every worktree and never tracked, so no worktree is dirty from them (issue #62, item 6).
export function runtimePath(dir, name) {
  const common = git('rev-parse --path-format=absolute --git-common-dir', dir)
  return common ? path.join(common, 'ai-sdlc', name) : path.join(dir, '.ai-sdlc', name)
}

// A worktree without its own config uses the main worktree's, so a new worktree needs no setup (issue #62, item 1).
export function configFile(dir) {
  const own = path.join(dir, '.ai-sdlc', 'config.json')
  if (fs.existsSync(own)) return own
  const main = mainWorktree(dir)
  const shared = main && path.join(main, '.ai-sdlc', 'config.json')
  return shared && fs.existsSync(shared) ? shared : own
}

export function loadConfig(dir) {
  const file = configFile(dir)
  // A config that does not parse must not switch the guards off (config-fail-closed): the defaults hold,
  // and configError tells the hooks to allow only reads until a person fixes the file.
  let own = {}, configError = null
  try { own = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {} }
  catch (e) { configError = `${relPath(dir, file)} does not parse (${e.message}). A person fixes it; until then agents may only read.` }
  const cfg = { ...DEFAULT_CONFIG, ...own, configError }
  for (const key of [...ADDITIVE, 'neverTrust']) cfg[key] = [...new Set([...DEFAULT_CONFIG[key], ...(own[key] ?? [])])]
  // A repo can widen the MCP patterns, never narrow them: its pattern is added to the default.
  for (const key of ['mcpDenyPattern', 'mcpAskPattern']) cfg[key] = own[key] ? `(?:${DEFAULT_CONFIG[key]})|(?:${own[key]})` : DEFAULT_CONFIG[key]
  // A repo's own deny pattern is judged on the whole tool name, so it can still deny a whole server.
  cfg.mcpDenyRepoPattern = own.mcpDenyPattern ?? null
  cfg.mcpReadPattern = DEFAULT_CONFIG.mcpReadPattern
  cfg.denialCap = Math.max(1, Math.min(DEFAULT_CONFIG.denialCap, Number(own.denialCap) || DEFAULT_CONFIG.denialCap))
  for (const key of ['maxPrLines', 'reviewSlaHours', 'outcomeWindowDays', 'branchNames']) cfg[key] = { ...DEFAULT_CONFIG[key], ...(own[key] ?? {}) }
  return cfg
}

// What a person set for the whole repo (PAUSED, BUDGET_FROZEN, AUTONOMY) is never committed, so it holds in every
// worktree from the main one (issue #89). A flag set in a worktree itself, by an older version, still counts there.
export const flagFiles = (dir, name) => [...new Set([mainWorktree(dir) ?? dir, dir])].map(d => path.join(d, '.ai-sdlc', name))
const flagFile = (dir, name) => flagFiles(dir, name).find(f => fs.existsSync(f))
export function clearFlag(dir, name) {
  for (const d of [dir, mainWorktree(dir) ?? dir, ...worktrees(dir).map(t => t.where)]) fs.rmSync(path.join(d, '.ai-sdlc', name), { force: true })
}

export function isPaused(dir) {
  return Boolean(flagFile(dir, 'PAUSED'))
}

export function statePath(dir, feature, cfg = loadConfig(dir)) {
  return path.join(dir, cfg.specsDir, feature, 'state.json')
}

export function readState(dir, feature) {
  const file = statePath(dir, feature)
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null
}

export function writeState(dir, state) {
  state.updatedAt = new Date().toISOString()
  const file = statePath(dir, state.feature)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(state, null, 2) + '\n')
}

// Every checkout of this repo still on disk, this one included, and the branch each is on.
export function worktrees(dir) {
  return git('worktree list --porcelain', dir).split(/\r?\n\r?\n/).filter(Boolean)
    .map(b => ({ where: b.match(/^worktree (.+)$/m)?.[1], branch: b.match(/^branch refs\/heads\/(.+)$/m)?.[1] }))
    .filter(t => t.where && fs.existsSync(t.where))
}

// Where a feature's work lives (unattended-runs R9): the checkout of this repo whose copy of the feature is
// on the feature's own branch, else any checkout that has it, else dir. A person answering in the main
// checkout records for the feature in its worktree, and never starts a second copy.
export function featureDir(dir, feature) {
  if (!feature || !/^[a-z0-9][a-z0-9-]*$/.test(feature)) return dir
  const has = d => fs.existsSync(path.join(d, loadConfig(d).specsDir, feature, 'state.json'))
  const trees = worktrees(dir).filter(t => has(t.where))
  const own = trees.find(t => t.branch && readState(t.where, feature)?.branch === t.branch)
  if (own) return path.resolve(own.where)
  return has(dir) ? dir : trees[0] ? path.resolve(trees[0].where) : dir
}

export function listFeatures(dir) {
  const specs = path.join(dir, loadConfig(dir).specsDir)
  if (!fs.existsSync(specs)) return []
  return fs.readdirSync(specs)
    .filter(name => fs.existsSync(path.join(specs, name, 'state.json')))
    .map(name => readState(dir, name))
}

// What a section expects, so its first refusal says so (issue #17).
const HINTS = {
  '## Non-functional requirements': 'one line each for Performance, Security and privacy, Accessibility, and Limits and quotas, each a requirement (R3) or "None, because ..."',
  '## Error handling': 'the status codes or errors callers get, what is retried, and what users see, or "None, because ..."',
  '## Data and tenancy': 'how data is scoped to its owner or tenant and kept apart from others, or "None, because ..."',
}

// Sections the stage's artefact must hold, each with real content (template comments do
// not count; write "None, because ..." when a section does not apply).
export function missingHeadings(dir, state, stage = state.stage) {
  const { artefact, headings, docs } = stageSpec(state, stage)
  const main = artefact === 'design.md' ? designDoc(dir, state) : artefact
  const problems = []
  for (const [doc, due] of [[main, headings], ...Object.entries(docs ?? {})]) {
    const file = path.join(dir, loadConfig(dir).specsDir, state.feature, doc)
    if (!fs.existsSync(file)) {
      problems.push(doc === main ? `${doc} does not exist` : `${doc} does not exist: start it from the template with "sdlc kind ${state.feature} data"`)
      continue
    }
    const text = fs.readFileSync(file, 'utf8')
    for (const h of due) {
      const body = section(text, h)
      const hint = HINTS[h] ? `: ${HINTS[h]}` : ''
      if (body === null) problems.push(`${doc} has no "${h}" section${hint}`)
      else if (!body) problems.push(`${doc} section "${h}" is empty${hint}`)
    }
  }
  return problems
}

// A stage's "## Definition of done" items still open: each must be "- [x] ..." or "- N/A: <reason>".
// A document with no such section (written before it existed) has nothing open.
export function openDoneItems(text, doc) {
  const body = section(text, '## Definition of done')
  return (body ?? '').split(/\r?\n/).map(l => l.trim().replace(/^\* /, '- ')).filter(l => l.startsWith('- ')).flatMap(l => {
    if (/^- \[x\] +\S/i.test(l) || /^- N\/A: *\S/i.test(l)) return []
    if (/^- N\/A\b/i.test(l)) return [`${doc} "## Definition of done" has "${l.slice(2).trim()}" with no reason: write "- N/A: <reason>"`]
    return [`${doc} "## Definition of done" item "${l.replace(/^- (\[.\] *)?/, '').trim()}" is open: tick it "- [x]" once done, or write "- N/A: <reason>"`]
  })
}

// Text as GitHub shows it: every closed comment goes ("<!-->" and "--!>" as in HTML), and an unclosed
// one hides the rest only when it starts a line; mid-line it is plain text. It repeats until nothing
// changes, so a comment rebuilt from the pieces of another goes too.
export function stripComments(text) {
  const once = t => {
    let out = ''
    let i = 0
    for (let open; (open = t.indexOf('<!--', i)) !== -1; ) {
      const rest = t.slice(open + 4)
      const close = /^-?>/.exec(rest) ?? /--!?>/.exec(rest)
      if (close) {
        out += t.slice(i, open)
        i = open + 4 + close.index + close[0].length
      } else if (/(^|\n)[ \t]*$/.test(t.slice(0, open))) {
        return out + t.slice(i, open).replace(/[ \t]*$/, '')
      } else {
        out += t.slice(i, open + 4)
        i = open + 4
      }
    }
    return out + t.slice(i)
  }
  let out = text
  for (let prev; prev !== out; ) prev = out, out = once(out)
  return out
}

// A string matched literally inside a RegExp.
export const escapeRegExp = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// The text of a "## " section without template comments; null when the heading is absent.
export function section(text, heading) {
  const lines = stripComments(text).split(/\r?\n/)
  const at = lines.findIndex(l => l.trim() === heading)
  if (at === -1) return null
  const end = lines.findIndex((l, i) => i > at && /^#{1,2} /.test(l))
  return lines.slice(at + 1, end === -1 ? undefined : end).join('\n').trim()
}

// A capability's roadmap (plan-roadmap): each slice line under "## Slices" with its horizon (now when
// unwritten, PRD A2), whether it is an enabler, and how it goes live.
export function slicesOf(text) {
  return [...(section(text, '## Slices') ?? '').matchAll(/^\s*[-*]\s*([a-z0-9][a-z0-9-]*):\s*(.*)$/gm)].map(([, slug, line]) => ({
    slug,
    line,
    horizon: line.match(/Horizon:\s*(now|next|later)\b/i)?.[1].toLowerCase() ?? 'now',
    enabler: /Kind:\s*enabler\b/i.test(line),
    goesLive: line.match(/Goes live:\s*([^.\n]+)/i)?.[1].trim() ?? '',
    dependsOn: (line.match(/Depends on:\s*([^.\n]+)/i)?.[1] ?? '').split(',').map(s => s.trim()).filter(s => s && !/^none$/i.test(s)),
    shipped: /Status:\s*shipped\b/i.test(line),
  }))
}

// Going live only after another slice is a sequence, a coupling smell, so it must say why (R4).
// "only" limits it to one slice, so one slice's gap blocks only that slice's Define (pre-review F1).
export function roadmapProblems(text, only) {
  const slices = slicesOf(text).filter(s => !only || s.slug === only)
  return [
    ...slices.filter(s => /^after\b/i.test(s.goesLive) && !/,\s*because\s+\S/i.test(s.goesLive))
      .map(s => `${s.slug} goes live after another slice but gives no reason: write "Goes live: after <slug>, because <reason>"`),
    // A mistyped horizon would otherwise read as now without a word (pre-review F2).
    ...slices.filter(s => /Horizon:/i.test(s.line) && !/Horizon:\s*(now|next|later)\b/i.test(s.line))
      .map(s => `${s.slug} has a Horizon that is not now, next or later`),
  ]
}

// The person's intent, typed as "change: ...; smallest: ...; drop if: ..." (one per line works too).
// Only the parts are checked: a word count or a number rule is passed by filler in seconds.
export const INTENT_PARTS = [['change', 'Change'], ['smallest', 'Smallest'], ['dropIf', 'Drop if']]
// A label counts only at the start of the text, of a line, or after ";" ("exchange:" is not "change:"),
// and a part runs to the next label, keeping its own semicolons and lines. "drop:" means "drop if:".
export function parseIntent(text) {
  const labels = [...text.matchAll(/(^|\n|;)[ \t]*(change|smallest|drop[ \t]+if|drop)[ \t]*:/gi)]
  const out = { change: '', smallest: '', dropIf: '' }
  labels.forEach((m, i) => {
    const key = { change: 'change', smallest: 'smallest' }[m[2].toLowerCase()] ?? 'dropIf'
    const end = i + 1 < labels.length ? labels[i + 1].index : text.length
    out[key] = text.slice(m.index + m[0].length, end).trim()
  })
  return out
}

// The PRD's "## Intent" section, written from what the person typed, replacing whatever was there.
export function withIntent(prdText, intent) {
  const block = `## Intent\n\n<!-- ${intent.from === 'request' ? `Taken from ${intent.by}'s request` : `Typed by ${intent.by}`} on ${String(intent.at).slice(0, 10)}${intent.inheritedFrom ? ` for ${intent.inheritedFrom}, and carried over to this slice of the same capability` : ''}. Only a person changes it: sdlc intent <feature> change: ...; smallest: ...; drop if: ... -->\n\n${INTENT_PARTS.map(([k, label]) => `- ${label}: ${intent[k]}`).join('\n')}\n`
  const lines = prdText.replace(/\r\n/g, '\n').split('\n')
  const at = lines.findIndex(l => l.trim() === '## Intent')
  if (at !== -1) {
    const end = lines.findIndex((l, i) => i > at && /^#{1,2} /.test(l))
    lines.splice(at, (end === -1 ? lines.length : end) - at, ...block.split('\n'))
    return lines.join('\n')
  }
  const first = lines.findIndex(l => /^## /.test(l))
  lines.splice(first === -1 ? lines.length : first, 0, ...block.split('\n'))
  return lines.join('\n')
}

// Git lists a submodule, another worktree and a link to nothing or to a folder too: only a file can be read.
export const isFile = file => fs.existsSync(file) && fs.statSync(file).isFile()

// Lines changed on this branch against the protected branch it came from, uncommitted work
// included, leaving out the paths that do not need a reviewer's line-by-line reading.
export function changedFiles(dir, cfg = loadConfig(dir)) {
  const base = baseCommit(dir, cfg)
  if (!base) return []
  // A moved file goes by its new name, which follows the old one.
  const tracked = [...git(`diff --numstat -z ${base}`, dir).matchAll(/(\S+)\t\S+\t(?:\0[^\0]+\0)?([^\0]+)\0/g)].map(([, added, file]) => {
    // Only added lines count (guard-friction): a deletion is read at a glance, and counting it made a PR that
    // retires code look too big. A changed line counts once, as the line that replaced it.
    return { file, lines: Number(added) || 0 }
  })
  // New files not yet added count too, or a fresh file would slip past every limit.
  const fresh = git('ls-files --others --exclude-standard -z', dir).split('\0').filter(f => f && !f.endsWith('/')).map(file => {
    const full = path.join(dir, file)
    const lines = !isFile(full) || fs.statSync(full).size > 1e6 ? 0 : fs.readFileSync(full, 'utf8').split('\n').length
    return { file, lines }
  })
  return [...tracked, ...fresh]
}

// The branch this repo's work goes to, for the diff and for the PR: origin's default branch, whatever its
// name, else the first protected branch there is. The commit a change is measured from is the merge-base with it,
// taken from origin/<branch> when that is newer than the local copy, so merged PRs do not count (issue #62, item 5).
export function baseRef(dir, cfg = loadConfig(dir)) {
  const home = git('symbolic-ref --quiet --short refs/remotes/origin/HEAD', dir).replace(/^origin\//, '')
  for (const b of [home, ...cfg.protectedBranches].filter(Boolean)) {
    const refs = [`origin/${b}`, b].filter(r => gitOk(`rev-parse --verify --quiet ${r}`, dir))
    if (!refs.length) continue
    if (refs.length === 2 && gitOk(`merge-base --is-ancestor ${refs[0]} ${refs[1]}`, dir)) return refs[1]
    return refs[0]
  }
  return null
}
export function baseCommit(dir, cfg = loadConfig(dir)) {
  const ref = baseRef(dir, cfg)
  return ref ? git(`merge-base ${ref} HEAD`, dir) : ''
}

// What the gate ran on, leaving out specs and the plugin's state: the same code gives the same id, so a
// green run at Build still counts at Verify after only specs or state changed (issue #62, item 7). Git's blob
// ids, from the index and then from disk where it differs, so staging or committing the same content changes nothing.
export function codeTree(dir, cfg = loadConfig(dir)) {
  const own = f => f && !f.endsWith('/') && !f.startsWith(`${cfg.specsDir}/`) && !f.startsWith('.ai-sdlc/')
  const list = args => git(`ls-files -z ${args}`, dir).split('\0')
  const ids = new Map(list('-s').map(l => [l.slice(l.indexOf('\t') + 1), l.split(' ')[1]]))
  const files = []
  for (const f of new Set(list('-m -o --exclude-standard').filter(own))) {
    const full = path.join(dir, f)
    const at = fs.lstatSync(full, { throwIfNoEntry: false })
    if (!at) ids.delete(f)
    else if (at.isSymbolicLink()) ids.set(f, crypto.createHash('sha1').update(`blob ${Buffer.byteLength(fs.readlinkSync(full))}\0${fs.readlinkSync(full)}`).digest('hex'))
    // Its time stands in for a file git cannot read: at worst one more gate run, never a change missed.
    else ids.set(f, at.isFile() ? files.push(f) && at.mtimeMs : git('rev-parse HEAD', full))
  }
  try {
    const blobs = execFileSync('git', ['hash-object', '--stdin-paths'], { cwd: dir, input: files.join('\n'), stdio: ['pipe', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 }).toString().split('\n')
    files.forEach((f, i) => ids.set(f, blobs[i]))
  } catch { /* git cannot hash them: the ids already read stand */ }
  return crypto.createHash('sha256').update([...ids].filter(([f]) => own(f)).map(([f, id]) => `${id} ${f}`).sort().join('\n')).digest('hex').slice(0, 16)
}

// The passing tests of a gate run. A monorepo prints one summary per package, in any order, so every line that
// reads like the last one is added up (B-8), its numbers, a "web:test:" prefix and what was skipped or failed aside.
// Two kinds of runner in one gate (vitest, then pytest) are added up too (issue #139), by the shape of their summary.
// A count of files, suites or snapshots, or a test's own name, is left out. A repo's own testCountPattern keeps its last match.
const SUMMARY = /^(tests?passed|passed|pass|passing|PassedFailedPassed|testresultokpassed)$/i // vitest and jest, pytest, node, mocha, dotnet, cargo
export function passingCount(out, pattern = DEFAULT_CONFIG.testCountPattern) {
  const found = [...out.matchAll(new RegExp(pattern, 'gi'))].map(m => ({
    n: Number(m[1] ?? m[2]),
    line: out.slice(out.lastIndexOf('\n', m.index) + 1, m.index + m[0].length).replace(/^\S+[: ]test\S*:\s|\d+ (skipped|todo|pending|failed)/gi, '').replace(/[^a-z]/gi, ''),
  }))
  if (pattern !== DEFAULT_CONFIG.testCountPattern) return found.at(-1)?.n ?? 0
  const runs = found.filter(f => !f.line.startsWith('Snapshots'))
  // go test prints no total, so each passing test and subtest counts.
  return runs.filter(f => f.line === runs.at(-1).line || SUMMARY.test(f.line)).reduce((sum, f) => sum + f.n, (out.match(/^\s*--- PASS: /gm) ?? []).length)
}

export function changedLines(dir, cfg = loadConfig(dir)) {
  const harness = harnessFiles(dir, cfg)
  return changedFiles(dir, cfg).filter(f => !matches(f.file, cfg.prLineExcludes) && !harness.has(f.file) && !unmodifiedKit(dir, f.file)).reduce((sum, f) => sum + f.lines, 0)
}

// The files "sdlc init-repo" copies from templates/repo, as repo paths: the scaffold, not product code.
const KIT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'repo')
let scaffoldCache
export function scaffoldFiles() {
  if (scaffoldCache) return scaffoldCache
  const out = new Set()
  const walk = rel => {
    for (const e of fs.readdirSync(path.join(KIT, rel), { withFileTypes: true })) {
      const from = path.join(rel, e.name)
      if (e.isDirectory()) walk(from)
      else out.add(from.split(path.sep).join('/'))
    }
  }
  if (fs.existsSync(KIT)) walk('')
  return (scaffoldCache = out)
}

// A kit file exactly as the plugin ships it is the plugin's code, not the change under review; edited, it counts.
const kitText = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
export function unmodifiedKit(dir, file) {
  return scaffoldFiles().has(file) && fs.existsSync(path.join(dir, file)) && kitText(path.join(dir, file)) === kitText(path.join(KIT, file))
}

// The scripts the gate and proof commands run (directly, or through an npm script) are the harness the
// plugin asks a repo for, not the change under review, so they do not count toward PR size (F-26).
function harnessFiles(dir, cfg) {
  const files = new Set()
  const scan = cmd => {
    for (const t of (cmd ?? '').split(/\s+/)) if (/^[\w./-]+\.(m?js|cjs|ts|py|sh|ps1)$/.test(t) && fs.existsSync(path.join(dir, t))) files.add(t.replace(/^\.\//, ''))
    for (const npm of (cmd ?? '').matchAll(/\bnpm\s+(?:run\s+)?([\w:-]+)/g)) {
      // A linter names the files it checks: they are the change, not the harness.
      if (/^(lint|type-?check)$/.test(npm[1])) continue
      try {
        scan(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).scripts?.[npm[1]]?.replace(/\bnpm\b/g, ''))
      } catch { /* no readable package.json: nothing more to scan */ }
    }
  }
  scan(cfg.gateCommand)
  scan(cfg.proofCommand)
  return files
}

// Waiting gates past their lane's review deadline.
export function overdueGates(dir, now = Date.now()) {
  const sla = loadConfig(dir).reviewSlaHours
  return listFeatures(dir).flatMap(s => {
    const gate = s.gates[s.stage]
    if (s.closedAt || gate?.status !== 'waiting') return []
    const hours = (now - Date.parse(gate.requestedAt)) / 36e5
    const limit = sla[shapeOf(s)] ?? sla.full
    return hours > limit ? [{ feature: s.feature, stage: s.stage, hours: Math.round(hours * 10) / 10, limit, owner: stageSpec(s).owner }] : []
  })
}

// The loop with memory (ADR-0004): an escaped bug or a hotfix owes a lesson, paid by a trap in
// standards/traps.md that names it ("- **Source:** <slug>") and is guarded by a check, not by words.
export const ENFORCED_GUARD = /\b(tests?|hooks?|lint|ci|ruleset|workflow|assert(ion)?s?|evals?|gate)\b/i
export function lessonPaid(dir, slug) {
  const file = path.join(dir, 'standards', 'traps.md')
  if (!fs.existsSync(file)) return false
  return fs.readFileSync(file, 'utf8').split(/^### /m).slice(1).some(block =>
    new RegExp(`\\*\\*Source:\\*\\*[^\\n]*\\b${escapeRegExp(slug)}\\b`).test(block) && ENFORCED_GUARD.test(block.match(/\*\*Guard now:\*\*\s*(.*)/)?.[1] ?? ''))
}
export function lessonsOwed(dir) {
  return listFeatures(dir).filter(s => s.lessonOwed && !lessonPaid(dir, s.feature))
}
export const lessonProblem = slug => `a lesson is owed: add a trap to standards/traps.md with "- **Source:** ${slug}" and a "Guard now" that is a test, hook, lint rule, CI check or eval, so this cannot happen again unnoticed`

// Hotfixes shipped without a postmortem past the deadline. A hotfix's test proof runs after the
// merge, and until it passes the postmortem is not done (ADR-0002); nor is it while its lesson is
// owed (ADR-0004).
export function overduePostmortems(dir, now = Date.now()) {
  const incidents = path.join(dir, 'docs', 'incidents')
  const files = fs.existsSync(incidents) ? fs.readdirSync(incidents) : []
  const proofDue = s => loadConfig(dir).proofCommand && !s.proof?.ok
  return listFeatures(dir).filter(s => s.postmortemDue && Date.parse(s.postmortemDue) < now && (!files.some(f => f.endsWith(`-${s.feature}.md`)) || proofDue(s) || (s.lessonOwed && !lessonPaid(dir, s.feature))))
}

export const TEMPLATES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'org-ai-sdlc', 'templates')

// The design is design.md; a feature whose design was already in plan.md keeps it (stage-names R4).
export function designDoc(dir, state) {
  const folder = path.join(dir, loadConfig(dir).specsDir, state.feature)
  return !fs.existsSync(path.join(folder, 'design.md')) && fs.existsSync(path.join(folder, 'plan.md')) ? 'plan.md' : 'design.md'
}

// A feature in a capability shares the capability's architecture overview; one without keeps its own (capability-overview R2, A2).
export const overviewFile = (dir, state) => path.join(dir, loadConfig(dir).specsDir, state.capability ?? state.feature, 'architecture-overview.md')
// The overview's "## Decision log": | Date | Decision | Agreed by | Source | Changes |, read by cell position.
export const decisionsOf = text => (section(text, '## Decision log') ?? '').split('\n').filter(l => /^\s*\|/.test(l) && !/^\s*\|[\s:|-]+$/.test(l)).slice(1)
  .map(l => l.split('|').slice(1, -1).map(c => c.trim())).map(([date, decision, agreedBy, source, changes]) => ({ date, decision, agreedBy, source, changes }))
// R4: a row with no one who agreed it, or no source, is not a record of an agreement.
export const decisionProblems = text => decisionsOf(text).flatMap(d => {
  const gaps = [!d.agreedBy && 'agreed by', !d.source && 'source'].filter(Boolean)
  return gaps.length ? [`decision log row "${d.date} ${d.decision}" has no ${gaps.join(' and no ')}: name the person who agreed it ("unconfirmed" until they confirm) and quote or link the exchange`] : []
})

// The light lane's own short template where there is one (short-light-path), else the full one.
export function templateFor(state, name) {
  const short = path.join(TEMPLATES, 'light', name)
  return state?.lane === 'light' && shapeOf(state) !== 'hotfix' && fs.existsSync(short) ? short : path.join(TEMPLATES, name)
}

// Copy an artefact template into the feature folder; returns its repo-relative path.
export function copyTemplate(dir, feature, name) {
  const to = path.join(dir, loadConfig(dir).specsDir, feature, name)
  fs.mkdirSync(path.dirname(to), { recursive: true })
  if (!fs.existsSync(to)) fs.copyFileSync(templateFor(readState(dir, feature), name), to)
  return path.relative(dir, to).split(path.sep).join('/')
}

// The repo's branch convention for a lane (branch-convention). A missing ticket takes its separator with it.
export function branchName(cfg, lane, slug, ticket) {
  const pattern = cfg.branchNames?.[lane] ?? DEFAULT_CONFIG.branchNames[lane] ?? 'feature/{ticket}-{slug}'
  const t = ticket ? String(ticket).trim().replace(/[^\w.-]+/g, '-') : ''
  let name = pattern.replace(/\{slug\}/g, slug)
  name = t ? name.replace(/\{ticket\}/g, t) : name.replace(/[-_]?\{ticket\}[-_]?/g, m => (m.startsWith('-') || m.startsWith('_')) && (m.endsWith('-') || m.endsWith('_')) ? m[0] : '')
  return name.replace(/\/{2,}/g, '/').replace(/^\/|\/$/g, '')
}

// One way to create a feature, whoever starts it.
export function createFeature(dir, { feature, lane = 'full', stage, branch, extra = {} }) {
  const now = new Date().toISOString()
  const first = stage ?? LANES[lane].stages[0]
  // A bug, task or hotfix is light-lane work of that kind (two lanes, 0.13.0).
  const kind = WORK_KINDS.includes(lane) ? lane : null
  const state = {
    feature, lane: kind ? 'light' : lane, stage: first,
    branch: branch ?? branchName(loadConfig(dir), lane, feature),
    createdAt: now,
    stages: { [first]: { enteredAt: now } },
    gates: {},
    retries: {},
    ...extra,
  }
  if (kind) state.kinds = [kind, ...(state.kinds ?? []).filter(k => k !== kind)]
  writeState(dir, state)
  return state
}

// A person may grant a repo autonomy ("sdlc autonomy on <reason>"): every gate then passes on its
// checks, recorded as granted by them. Only a person grants it or takes it back.
// ADR-0010: a repo that has not asked for person gates runs on its checks, and its PR review decides.
export const PR_REVIEW = { by: 'the PR review', at: '', reason: 'no person gates in this repo (ADR-0010): the PR review is where a person decides', byDefault: true }
export function autonomy(dir) {
  try {
    return JSON.parse(fs.readFileSync(flagFile(dir, 'AUTONOMY'), 'utf8'))
  } catch {
    const cfg = loadConfig(dir)
    // The repo kit's config lists every stage with no one in it: only a named person keeps a gate.
    return cfg.personGates || Object.values(cfg.gateOwners).some(o => o?.length) ? null : PR_REVIEW
  }
}

// ADR-0007: on the feature's own branch Define and Design pass on their checks, since the work ends in a PR
// a person reviews (ADR-0008 covers Verify). Returns why a person keeps the gate, or null.
export const BRANCH_AUTO = [1, 3]
export function branchAutoBlock(dir, state, cfg, risky = null) {
  const stage = state.stage
  if (!BRANCH_AUTO.includes(stage)) return 'not a stage the branch rule covers'
  if (!state.branch || state.branch === 'HEAD' || cfg.protectedBranches.includes(state.branch)) return 'the feature has no branch of its own'
  if (state.gates[stage]) return `${STAGES[stage].name} is ${state.gates[stage].status}, so its person decides`
  const owners = cfg.gateOwners[stage] ?? []
  if (owners.length) return `gateOwners names ${owners.join(', ')} for ${STAGES[stage].name}`
  if (isFrozen(dir)) return 'the error budget is frozen'
  const file = runtimePath(dir, 'audit.jsonl')
  const events = (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\r?\n/) : []).filter(Boolean)
    .map(l => { try { return JSON.parse(l) } catch { return {} } })
  if (events.some(e => e.event === 'reject' && e.feature === state.feature && e.stage === stage)) return `a person sent ${STAGES[stage].name} back`
  if (stage === 3 && (state.kinds ?? []).includes('data')) return 'data work keeps its DBA at Design'
  if (stage === 3 && risky) return `Security and privacy touches ${risky}`
  // Last, so the message names the switch only when the switch is what would pass the gate.
  if (git('rev-parse --abbrev-ref HEAD', dir) !== state.branch) return `switch to ${state.branch} and request again to pass on checks`
  return null
}

export function isFrozen(dir) {
  return Boolean(flagFile(dir, 'BUDGET_FROZEN'))
}

// The trust ledger: per "lane:stage", the run of clean human approvals and whether a human
// promoted the gate. Only hooks write it (it lives under .ai-sdlc/, which agents cannot touch).
export function readTrust(dir) {
  const file = path.join(dir, '.ai-sdlc', 'trust.json')
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
}

export function writeTrust(dir, trust) {
  const file = path.join(dir, '.ai-sdlc', 'trust.json')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(trust, null, 2) + '\n')
}

// Gates promoted to run on checks. A frozen error budget suspends every promotion.
export function trustedGates(dir) {
  if (!loadConfig(dir).trust || isFrozen(dir)) return []
  return Object.entries(readTrust(dir)).filter(([, t]) => t.promoted).map(([key]) => key)
}

// Gates that earned promotion and wait for a human to grant it.
export function promotable(dir) {
  const cfg = loadConfig(dir)
  if (!cfg.trust) return []
  return Object.entries(readTrust(dir))
    .filter(([key, t]) => !t.promoted && t.streak >= cfg.trustThreshold && !cfg.neverTrust.includes(key))
    .map(([key, t]) => ({ key, streak: t.streak }))
}

// The next stage this feature's lane runs, or undefined when the run is complete.
export function nextStage(state) {
  const stages = (LANES[shapeOf(state)] ?? LANES.full).stages
  // A stage the lane no longer runs (Release, before ADR-0008) is the last one, never a way back to the first.
  return stages.includes(state.stage) ? stages[stages.indexOf(state.stage) + 1] : undefined
}

// Minimal glob: ** spans directories, * stays inside one segment.
export function globToRegex(glob) {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === '*' && glob[i + 1] === '*') {
      re += glob[i + 2] === '/' ? '(?:.*/)?' : '.*'
      i += glob[i + 2] === '/' ? 2 : 1
    } else if (c === '*') re += '[^/]*'
    else re += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(`^${re}$`, 'i')
}

// Case-insensitive, because Windows and macOS file systems are.
export function matches(rel, globs) {
  return globs.some(g => globToRegex(g).test(rel))
}

// A path the config denies. The default env glob does not cover a template; a glob a repo adds itself does.
export function denied(rel, cfg) {
  const template = new RegExp(`(^|/)\\.env\\.([\\w-]+\\.)*(${ENV_TEMPLATE})$`, 'i').test(rel)
  return matches(rel, template ? cfg.denyPaths.filter(g => g !== '**/.env.*') : cfg.denyPaths)
}

export function relPath(dir, file) {
  return path.relative(dir, path.resolve(dir, file)).split(path.sep).join('/')
}

// Whether a prompt carries a person's own words (relay-hold). In a Claude project, coordinator relays, system
// wakes and GitHub events arrive as prompts too: a wake counts only when its triggering message is a person's
// (from="human", trust="principal"). Plain text is what a person typed.
export function fromPerson(text) {
  const t = text.trim()
  if (/^<(agent-message|coordinator-relay|relay|task-notification)\b/.test(t)) return false
  if (!/^<wake\b/.test(t)) return true
  const trigger = t.match(/<message\b(?=[^>]*\btrigger="true")[^>]*>/)?.[0] ?? ''
  return /\bfrom="human"/.test(trigger) && /\btrust="principal"/.test(trigger)
}

// The triggering message of a wake a person sent, as they typed it, and their display name. Null for a
// prompt that is not a wake.
export function personMessage(text) {
  const m = text.trim().match(/<message\b(?=[^>]*\btrigger="true")([^>]*)>([\s\S]*?)<\/message>/)
  if (!/^<wake\b/.test(text.trim()) || !m) return null
  return { text: unescapeXml(m[2]).trim(), author: unescapeXml(m[1].match(/\bauthor="([^"]*)"/)?.[1] ?? '') }
}

export function unescapeXml(s) {
  return s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
}

// Shapes of a secret: a line that holds one is never written, kept or finished with. An sk- key starts a word
// (also after an escape: \n, %3D) and holds a digit, so a slug with "risk-" in it is not one.
export const SECRET = /(AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}|xox[baprs]-[A-Za-z0-9-]{10,}|(?<=^|[^A-Za-z0-9]|\\[nrt]|%[0-9A-Fa-f]{2})sk-(?=[\w-]{0,99}\d)[\w-]{32,})/

// The last requests people made in this repo, newest first, in their own words (request-as-intent). The
// prompt hook writes them: a person's own message, or a message of theirs the server copied into a
// relay (a <cited author="user"> inside the relay, never inside its note). A relay's own words, an
// agent's and a system note's are never kept. A short reply ("yes", "carry on") is not a request, a
// request asked again moves to the top, and a message holding a secret is not kept.
export const REQUESTS_KEPT = 30
export const REQUEST_MIN_WORDS = 5
export function requestsFile(dir) {
  return runtimePath(dir, 'person-requests.json')
}
export function readRequests(dir) {
  try { return JSON.parse(fs.readFileSync(requestsFile(dir), 'utf8')) } catch { return [] }
}
export function recordRequests(dir, prompt, own = []) {
  if (!fs.existsSync(configFile(dir))) return
  // A project thread hands the prompt hook a relay as a bare <relay> (relay-preamble: read from the session
  // transcript, 2026-12-25); the <coordinator-relay> wrapper and its one-line preamble, which names
  // <cited author="user"> in passing, are added only when it is shown. Cited entries are read from the relay alone.
  const head = /^\s*(<system-[a-z]+\b[^>]*>[\s\S]*?<\/system-[a-z]+>\s*)*(A message from this project\S* coordinator session\b[^\n]*\n\s*)?(<coordinator-relay>|(?=<relay\b))/.exec(prompt)
  const relay = head ? prompt.slice(head[0].length).replace(/<note>[\s\S]*?(<\/note>|$)/g, '') : ''
  const cited = [...relay.matchAll(/<cited\b([^>]*\bauthor="user"[^>]*)>([\s\S]*?)<\/cited>/g)]
    .map(([, attrs, body]) => ({ text: unescapeXml(body).trim(), author: unescapeXml(attrs.match(/\bname="([^"]*)"/)?.[1] ?? ''), at: attrs.match(/\bat="([^"]*)"/)?.[1] }))
  const fresh = [...own, ...cited].filter(r => r.text && !/^sdlc\s/i.test(r.text) && !SECRET.test(r.text)
    && r.text.split(/\s+/).length >= REQUEST_MIN_WORDS)
  if (!fresh.length) return
  let kept = readRequests(dir)
  for (const r of fresh) {
    const by = r.author || 'unknown human'
    kept = [{ text: r.text, by, at: r.at ?? new Date().toISOString() }, ...kept.filter(k => !(k.text === r.text && k.by === by))]
  }
  fs.mkdirSync(path.dirname(requestsFile(dir)), { recursive: true })
  fs.writeFileSync(requestsFile(dir), JSON.stringify(kept.slice(0, REQUESTS_KEPT), null, 2) + '\n')
}

export function readStdin() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8') || '{}')
  } catch {
    return {}
  }
}

export function audit(dir, entry) {
  const file = runtimePath(dir, 'audit.jsonl')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n')
}

// The checks run with the project's own virtual environment first on the PATH, as they do for the person who
// made it: an agent's shell has not activated it, and a worktree has none of its own. An active one wins.
// In a worktree (cwd), a package installed with "pip install -e" is the main checkout's, so the tests would run
// that code: the folder under test comes first on Python's path.
export function toolEnv(dir, from = process.env, cwd = dir) {
  const env = { ...from }
  const python = ['pyproject.toml', 'setup.py', 'setup.cfg'].some(f => fs.existsSync(path.join(cwd, f)))
  if (python && path.resolve(cwd) !== mainWorktree(cwd)) env.PYTHONPATH = [path.join(cwd, 'src'), cwd, env.PYTHONPATH].filter(Boolean).join(path.delimiter)
  if (env.VIRTUAL_ENV) return env
  const bin = [dir, mainWorktree(dir)].filter(Boolean)
    .flatMap(d => ['.venv', 'venv'].map(v => path.join(d, v, process.platform === 'win32' ? 'Scripts' : 'bin'))).find(b => fs.existsSync(b))
  const key = Object.keys(env).find(k => k.toUpperCase() === 'PATH') ?? 'PATH'
  return bin ? { ...env, [key]: `${bin}${path.delimiter}${env[key] ?? ''}` } : env
}

// Python files a build wrote and git ignores (hatch-vcs's _version.py): a new worktree lacks them, so its first
// import fails for that reason alone. --directory keeps an ignored folder, such as .venv, as one entry.
export function copyGenerated(from, to) {
  for (const f of git('ls-files -o -i --exclude-standard --directory', from).split('\n').filter(f => f.endsWith('.py'))) {
    if (!fs.existsSync(path.join(to, path.dirname(f))) || fs.existsSync(path.join(to, f))) continue
    fs.copyFileSync(path.join(from, f), path.join(to, f))
  }
}

// Whether the repo holds an app that starts: a start script in any package, a .NET web project, or a Python web framework.
export function hasApp(dir) {
  const starts = f => {
    try {
      const { start, dev } = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).scripts ?? {}
      // A library's dev script only rebuilds or tests it.
      return Boolean(start) || (Boolean(dev) && !/^\s*(tsc|tsup|rollup|jest|vitest)\b/.test(dev))
    } catch { return false }
  }
  const packages = git('ls-files -c -o --exclude-standard package.json **/package.json', dir).split('\n').filter(f => f && !/(^|\/)(node_modules|examples?|fixtures|tests?|templates)\//.test(f))
  return packages.some(starts) || fs.existsSync(path.join(dir, 'manage.py')) || Boolean(git('grep -l --untracked Microsoft.NET.Sdk.Web -- *.csproj', dir) ||
    git('grep -liE --untracked "^[^#]*(fastapi|flask|django|uvicorn)" -- *requirements*.txt *pyproject.toml', dir))
}

export const isDotnet = dir => fs.readdirSync(dir).some(f => /\.(slnx?|csproj)$/.test(f))

// The gate and proof checks a repo already has, from a fixed table, never from an agent's choice
// (unattended-runs R3). init-repo writes them into a config it created; "sdlc ask" proposes them (#76).
export function detectChecks(dir) {
  const has = f => fs.existsSync(path.join(dir, f))
  let pkg = null
  try {
    if (has('package.json')) pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
  } catch {
    return null
  }
  const deps = { ...pkg?.dependencies, ...pkg?.devDependencies }
  // npm init's placeholder test script always fails: it is no test check.
  const tests = pkg?.scripts?.test && !/no test specified/.test(pkg.scripts.test)
  return pkg ? { gateCommand: pkg.scripts?.gate ? 'npm run gate' : tests ? 'npm test' : '', proofCommand: deps.vitest ? 'npx vitest run {files}' : deps.jest ? 'npx jest {files}' : /node\s+--test/.test(pkg.scripts?.test ?? '') ? 'node --test {files}' : '' }
    : has('pyproject.toml') || has('requirements.txt') ? { gateCommand: 'pytest', proofCommand: 'pytest {files}', runtimeCommand: 'python --version' }
    : has('go.mod') ? { gateCommand: 'go test -v ./...', proofCommand: 'go test {packages} -run {tests}', runtimeCommand: 'go version' }
    : has('Cargo.toml') ? { gateCommand: 'cargo test --workspace', proofCommand: 'cargo test {targets}', runtimeCommand: 'cargo --version' }
    : isDotnet(dir) ? { gateCommand: 'dotnet test', proofCommand: 'dotnet test {project} --filter {classes} --logger trx --results-directory {report}', runtimeCommand: 'dotnet --version' } : null
}

// A person sets the gate or proof command: typed in a terminal or the chat, or clicked (issue #62 item 1, #76).
// A worktree that carries its own config reads that one, so that is the one to change.
export function setCheck(dir, key, command) {
  const own = path.join(dir, '.ai-sdlc', 'config.json')
  const file = fs.existsSync(own) ? own : path.join(mainWorktree(dir) ?? dir, '.ai-sdlc', 'config.json')
  const cfg = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify({ ...cfg, [key]: command }, null, 2) + '\n')
  return `${key} is "${command}" in ${file}. Commit .ai-sdlc/config.json so every clone has it; every worktree of this clone uses it now.`
}
