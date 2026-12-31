// Rust for the test proof (issue #167): which cargo targets the test files are, and what the base run needs from the
// branch besides them.
import fs from 'node:fs'
import path from 'node:path'
import { git, isFile } from './lib.mjs'

// What "cargo test" takes: each file in tests/ is a target of its own. A test inside the code it tests is none, so
// it cannot be run against the base's code (issue #167).
export const RUST_TEST = /(?:^|\/)tests\/(?:([^/]+)\.rs|([^/]+)\/main\.rs)$/
const manifest = (dir, f) => { try { return fs.readFileSync(path.join(dir, f.replace(RUST_TEST, ''), 'Cargo.toml'), 'utf8') } catch { return null } }
export const cargoTargets = (root, files) => [...new Set(files.flatMap(f => [
  `-p "${manifest(root, f)?.match(/^\[package\][^]*?^name\s*=\s*"([^"]+)"/m)?.[1] ?? 'none'}"`, `--test "${f.match(RUST_TEST)?.slice(1).find(Boolean) ?? 'none'}"`]))].join(' ')

// Why a failed cargo run says nothing of the test: cargo stopped before it, or the test wants a file that is not
// there. A crate the base lacks is the code under test.
export const unbuiltWhy = (cwd, files, output) => {
  const file = output.match(/^error.*(?:couldn't read|file not found for module).*/m)?.[0]
  if (!file && (/^error: test failed|could not compile `[^`]+` \(test "/m.test(output) || files.every(f => manifest(cwd, f) === null))) return undefined
  return file ?? output.match(/^error.*/m)?.[0] ?? 'cargo gave no reason'
}
const manifestsOf = dir => git('ls-files -c -o --exclude-standard "*Cargo.toml"', dir).split('\n').filter(f => isFile(path.join(dir, f)))

// A test may bring its own dev-dependency: the base's manifests get the branch's dev-dependencies, and the
// workspace dependencies they lack. One the base has stays as it is, since its version may be the change itself.
const DEV_TABLE = /^\[(target\..+\.)?dev-dependencies\b/
const tables = text => text.split(/^(?=\[)/m)
const entries = text => text.split(/^(?=[\w"-]+\s*[.=])/m)
const nameOf = entry => entry.match(/^[\w"-]+|^\[.*\]/)?.[0]
export const shareDevDependencies = (dir, tree) => {
  for (const f of manifestsOf(dir).filter(m => isFile(path.join(tree, m)))) {
    const [mine, base] = [dir, tree].map(d => tables(fs.readFileSync(path.join(d, f), 'utf8')))
    const workspace = mine.filter(t => /^\[workspace\.dependencies\b/.test(t)).map(t => {
      const had = base.find(b => nameOf(b) === nameOf(t))
      if (!had) return t
      const names = entries(had).map(nameOf)
      return t.startsWith('[workspace.dependencies]') ? entries(t).filter(e => !names.includes(nameOf(e))).map(e => ({ had, e })) : []
    }).flat()
    const kept = base.filter(t => !DEV_TABLE.test(t)).map(t => [t, ...workspace.filter(w => w.had === t).map(w => w.e)].map(x => `${x.trimEnd()}\n`).join(''))
    const text = [...kept, ...workspace.filter(w => typeof w === 'string'), ...mine.filter(t => DEV_TABLE.test(t))]
    fs.writeFileSync(path.join(tree, f), text.map(t => `${t.trimEnd()}\n`).join('\n'))
  }
}

// The repo's crates that only these tests use: helpers, so the base gets the branch's.
export const helperCrates = (dir, files) => {
  const root = manifest(dir, 'tests/x.rs') ?? ''
  const pathOf = text => text.match(/\bpath\s*=\s*"([^"]+)"/)?.[1]
  const paths = (f, dev) => tables(manifest(dir, f) ?? '').filter(t => /dependencies\b/.test(nameOf(t) ?? '') && !/^\[workspace/.test(t) && DEV_TABLE.test(t) === dev)
    .flatMap(t => entries(t).map(e => {
      const own = pathOf(e)
      const shared = /\bworkspace\s*=\s*true/.test(e) && pathOf(tables(root).filter(x => x.startsWith('[workspace.dependencies]')).flatMap(entries).find(x => nameOf(x) === nameOf(e)) ?? '')
      return own ? path.posix.join(f.replace(RUST_TEST, ''), own) : shared && path.posix.normalize(shared)
    })).filter(Boolean)
  return files.flatMap(f => { const used = paths(f, false); return paths(f, true).filter(p => !used.includes(p)) })
}

// The names the tests' own crates go by: code under test, not a dependency.
export const cratesOf = (dir, files) => files.flatMap(f => [...(manifest(dir, f) ?? '').matchAll(/^name\s*=\s*"([^"]+)"/gm)].map(m => m[1].replaceAll('-', '_')))

// A folder with a test and no Cargo.toml, for a crate the base lacks, would break the base's workspace.
export const crateMissing = (tree, f) => /(^|\/)tests\//.test(f) && !isFile(path.join(tree, f.replace(/(^|\/)tests\/.*/, ''), 'Cargo.toml'))
