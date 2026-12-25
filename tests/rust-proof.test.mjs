// Rust repos (issue #167): the setup finds the checks, and the proof runs the test files in tests/ on the base's code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { makeRepo } from './helpers.mjs'
import { detectChecks, loadConfig } from '../scripts/lib.mjs'
import { buildChecks } from '../scripts/checks.mjs'
import { runProof, judgeProof } from '../scripts/loop.mjs'

const hasCargo = spawnSync('cargo', ['--version']).status === 0

test('a Rust repo gets its gate, proof and Clippy', () => {
  const r = makeRepo()
  r.put('Cargo.toml', '[package]\nname = "sum"\n')
  const { gateCommand, proofCommand } = detectChecks(r.repo)
  assert.deepEqual([gateCommand, proofCommand], ['cargo test --workspace', 'cargo test {targets}'])
  assert.deepEqual(buildChecks(r.repo, gateCommand), ['cargo clippy --workspace -- -D warnings'])
})

const LIB = 'pub fn add(a: i32, b: i32) -> i32 { a + b }\n'
const HONEST = '// demo AC-1\n#[test]\nfn subs() { assert_eq!(sum::sub(3, 1), 2); }\n'
const OLD = '// demo AC-1\n#[test]\nfn adds() { assert_eq!(sum::add(1, 1), 2); }\n'
const LISTED = '[package]\nname = "sum"\nversion = "0.1.0"\nedition = "2021"\nautotests = false\n'
const CRATE = LISTED.replace('autotests = false\n', '')
const SUB = 'pub fn sub(a: i32, b: i32) -> i32 { a - b }\n'
const HELPER = { 'helper/Cargo.toml': `${CRATE.replace('sum', 'helper')}[workspace]\n`, 'helper/src/lib.rs': 'pub fn ok() {}\n' }
const HELPED = `${CRATE}[dev-dependencies]\nhelper = { path = "helper" }\n`
const helped = test => test.replace('assert_eq!', 'helper::ok(); assert_eq!')
const crateAt = (name, n) => ({ [`${name}/Cargo.toml`]: CRATE.replace('sum', name), [`${name}/src/lib.rs`]: `pub fn n() -> i32 { ${n} }\n` })
const swapped = d => `${CRATE}[dependencies]\n${d}.workspace = true\n[workspace]\nexclude = ["d1-new"]\n[workspace.dependencies]\n${d} = { path = "${d}" }\n`
const prove = (files, opts = {}, base = {}) => {
  const r = makeRepo()
  r.put('Cargo.toml', CRATE)
  r.put('.gitignore', 'target\n')
  r.put('src/lib.rs', LIB)
  for (const [f, text] of Object.entries(base)) r.put(f, text)
  r.git('add', '-A')
  r.git('commit', '-qm', 'base')
  r.git('branch', '-f', 'main')
  const scenario = n => `\n  @AC-${n} @R1\n  Scenario: x${n}\n    Given a\n    When b\n    Then c\n`
  r.put('specs/demo/acceptance.feature', `Feature: demo\n${scenario(1)}${JSON.stringify(files).includes('AC-2') ? scenario(2) : ''}`)
  r.put('src/lib.rs', (base['src/lib.rs'] ?? LIB) + SUB)
  for (const [f, text] of Object.entries(files)) r.put(f, text)
  const run = () => runProof(r.repo, { feature: 'demo', lane: 'light' }, opts, { ...loadConfig(r.repo), ...detectChecks(r.repo) })
  return { ...run(), run }
}

for (const [what, files, refused, opts, base] of [
  ['an honest test passes', { 'tests/a.rs': HONEST }],
  ['an honest repro of a bug passes', { 'tests/a.rs': HONEST }, null, { files: ['tests/a.rs'] }],
  ['a test in a folder of its own passes', { 'tests/a/main.rs': HONEST }],
  ['a test of old code is refused', { 'tests/a.rs': OLD }, /passed against the base code/],
  ['a test of old code is refused when it needs a new helper', { 'tests/a.rs': `mod common;\n${OLD.replace('assert_eq!', 'common::ok(); assert_eq!')}`, 'tests/common/mod.rs': 'pub fn ok() {}\n' }, /passed against the base code/],
  ['a file with no test in it is refused', { 'tests/a.rs': '// demo AC-1\npub fn x() -> i32 { sum::sub(3, 1) }\n' }, /did not pass on this branch when run on its own/],
  ['a repro with no test in it is refused', { 'tests/a.rs': 'pub fn x() -> i32 { sum::sub(3, 1) }\n' }, /collected no tests/, { files: ['tests/a.rs'] }],
  ['an honest test of a crate that had no library yet passes', { 'Cargo.toml': '[workspace]\nmembers = ["new-one"]\n[package]\nname = "sum"\nversion = "0.1.0"\nedition = "2021"\n', 'new-one/Cargo.toml': '[package]\nname = "new-one"\nversion = "0.1.0"\nedition = "2021"\n', 'new-one/src/lib.rs': 'pub fn one() -> i32 { 1 }\n', 'new-one/tests/one.rs': '// demo AC-1\n#[test]\nfn is_one() { assert_eq!(new_one::one(), 1); }\n' }],
  ['an honest test that brings its own dev-dependency passes', { 'Cargo.toml': HELPED, 'tests/a.rs': helped(HONEST) }, null, {}, HELPER],
  ['a test of old code that brings its own dev-dependency is refused', { 'Cargo.toml': HELPED, 'tests/a.rs': helped(OLD) }, /passed against the base code/, {}, HELPER],
  ['a test of old code is refused when it needs a new helper crate', { 'Cargo.toml': HELPED, 'tests/a.rs': helped(OLD), ...HELPER }, /passed against the base code/],
  ['a test of old code is refused when its helper crate gained a function', { 'helper/src/lib.rs': 'pub fn ok() {}\npub fn two() {}\n', 'tests/a.rs': helped(OLD).replace('ok()', 'two()') }, /passed against the base code/, {}, { ...HELPER, 'Cargo.toml': HELPED }],
  ['an honest test passes beside a new crate that the workspace finds by pattern', { 'tests/a.rs': HONEST, 'crates/n/Cargo.toml': CRATE.replace('sum', 'n'), 'crates/n/src/lib.rs': LIB, 'crates/n/tests/one.rs': HONEST.replace('AC-1', 'AC-2').replace('sum::sub(3, 1)', 'n::add(1, 1)') }, null, {}, { 'Cargo.toml': `${CRATE}[workspace]\nmembers = ["crates/*"]\n`, 'crates/x/Cargo.toml': CRATE.replace('sum', 'x'), 'crates/x/src/lib.rs': '' }],
  ['an honest test passes when a workspace dependency is swapped for another', { 'Cargo.toml': swapped('d2'), 'tests/a.rs': HONEST }, null, {}, { 'Cargo.toml': swapped('d1'), ...crateAt('d1', '1'), ...crateAt('d2', '2') }],
  ['an honest test passes when the change is the version of a workspace dependency', { 'Cargo.toml': swapped('d1').replace('"d1"', '"d1-new"'), 'tests/a.rs': HONEST.replace('sum::sub(3, 1)', 'sum::d1::n()') }, null, {}, { 'Cargo.toml': swapped('d1'), ...crateAt('d1', '1'), 'd1-new/Cargo.toml': crateAt('d1', '')['d1/Cargo.toml'], 'd1-new/src/lib.rs': 'pub fn n() -> i32 { 2 }\n', 'src/lib.rs': `${LIB}pub use d1;\n` }],
  ['a test of old code is refused when it needs a crate the base does not depend on', { 'Cargo.toml': HELPED.replace('dev-', ''), 'tests/a.rs': helped(OLD) }, /missing package \(helper\)/, {}, HELPER],
  ['a test of old code is refused when it needs a new file beside it', { 'tests/a.rs': `mod common;\n${OLD.replace('2)', 'include_str!("two.txt").trim().parse::<i32>().unwrap() + common::zero())')}`, 'tests/common.rs': 'pub fn zero() -> i32 { 0 }\n', 'tests/two.txt': '2\n' }, /passed against the base code/],
  ['a test of old code is refused when it needs a new file elsewhere', { 'tests/a.rs': OLD.replace('2)', 'include_str!("../data/two.txt").trim().parse::<i32>().unwrap())'), 'data/two.txt': '2\n' }, /did not get as far as this test/],
  ['a test of old code is refused when the base cannot build here', { 'tests/a.rs': OLD, 'src/key.txt': 'k\n' }, /did not get as far as this test/, {}, { '.gitignore': 'target\nkey.txt\n', 'src/lib.rs': `${LIB}pub const KEY: &str = include_str!("key.txt");\n` }],
  ['a test of old code is refused beside an honest one of the same name in another crate', { 'tests/a.rs': OLD, 'two/tests/a.rs': HONEST.replace('AC-1', 'AC-2').replace('sum::', 'two::'), 'two/src/lib.rs': `${LIB}${SUB}` }, /^AC-1: the run passed/, {}, { 'Cargo.toml': `${CRATE}[workspace]\nmembers = ["two"]\n`, 'two/Cargo.toml': CRATE.replace('sum', 'two'), 'two/src/lib.rs': LIB }],
  ['a repro its crate does not list is refused in words', { 'Cargo.toml': LISTED, 'tests/a.rs': HONEST }, /cargo did not run tests\/a\.rs on this branch: error: no test target named `a`/, { files: ['tests/a.rs'] }],
  ['a test of old code that only the new Cargo.toml lists is refused', { 'Cargo.toml': `${LISTED}[[test]]\nname = "a"\npath = "tests/a.rs"\n`, 'tests/a.rs': OLD }, /AC-1: the base code did not get as far as this test/, {}, { 'Cargo.toml': LISTED }],
  ['an ignored test is refused', { 'tests/a.rs': HONEST.replace('#[test]', '#[test]\n#[ignore]') }, /were skipped on this branch/],
  ['a test inside the code is refused in words', {}, /Put the test that shows the change in tests\//, { files: ['src/lib.rs'] }],
]) {
  test(`a Rust repo proves its tests with nothing set by a person: ${what}`, { skip: !hasCargo }, () => {
    const { ok, problems } = prove(files, opts, base)
    assert.equal(ok, !refused, problems.join())
    if (refused) assert.match(problems.join(), refused)
  })
}

test('a proof leaves a build folder the repos share as the branch built it', { skip: !hasCargo }, () => {
  process.env.CARGO_TARGET_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-sdlc-target-'))
  try {
    const { ok, run } = prove({ 'tests/a.rs': HONEST })
    assert.deepEqual([ok, run().ok], [true, true])
    assert.match(prove({ 'tests/a.rs': OLD }).problems.join(), /passed against the base code/)
  } finally { delete process.env.CARGO_TARGET_DIR }
})

test('a base run stopped by the time limit is no red run, in any language', () => {
  assert.match(judgeProof(['AC-1'], { status: null, stopped: true, output: '', cases: null })[0].why, /stopped before it ended/)
})
