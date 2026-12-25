// Rust repos (issue #167): the setup finds the checks, and the proof runs the test files in tests/ on the base's code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { makeRepo } from './helpers.mjs'
import { detectChecks, loadConfig } from '../scripts/lib.mjs'
import { buildChecks } from '../scripts/checks.mjs'
import { runProof } from '../scripts/loop.mjs'

const hasCargo = spawnSync('cargo', ['--version']).status === 0

test('a Rust repo gets its gate, proof and Clippy', () => {
  const r = makeRepo()
  r.put('Cargo.toml', '[package]\nname = "sum"\n')
  const { gateCommand, proofCommand } = detectChecks(r.repo)
  assert.deepEqual([gateCommand, proofCommand], ['cargo test --workspace', 'cargo test --workspace {targets}'])
  assert.deepEqual(buildChecks(r.repo, gateCommand), ['cargo clippy --workspace -- -D warnings'])
})

const LIB = 'pub fn add(a: i32, b: i32) -> i32 { a + b }\n'
const HONEST = '// demo AC-1\n#[test]\nfn subs() { assert_eq!(sum::sub(3, 1), 2); }\n'
const OLD = '// demo AC-1\n#[test]\nfn adds() { assert_eq!(sum::add(1, 1), 2); }\n'
const LISTED = '[package]\nname = "sum"\nversion = "0.1.0"\nedition = "2021"\nautotests = false\n'
const CRATE = LISTED.replace('autotests = false\n', '')
const prove = (files, opts = {}, manifest = CRATE) => {
  const r = makeRepo()
  r.put('Cargo.toml', manifest)
  r.put('.gitignore', 'target\n')
  r.put('src/lib.rs', LIB)
  r.git('add', '-A')
  r.git('commit', '-qm', 'base')
  r.git('branch', '-f', 'main')
  r.put('specs/demo/acceptance.feature', 'Feature: demo\n\n  @AC-1 @R1\n  Scenario: x\n    Given a\n    When b\n    Then c\n')
  r.put('src/lib.rs', `${LIB}pub fn sub(a: i32, b: i32) -> i32 { a - b }\n`)
  for (const [f, text] of Object.entries(files)) r.put(f, text)
  return runProof(r.repo, { feature: 'demo', lane: 'light' }, opts, { ...loadConfig(r.repo), ...detectChecks(r.repo) })
}

for (const [what, files, refused, opts, manifest] of [
  ['an honest test passes', { 'tests/a.rs': HONEST }],
  ['an honest repro of a bug passes', { 'tests/a.rs': HONEST }, null, { files: ['tests/a.rs'] }],
  ['a test in a folder of its own passes', { 'tests/a/main.rs': HONEST }],
  ['a test of old code is refused', { 'tests/a.rs': OLD }, /passed against the base code/],
  ['a test of old code is refused when it needs a new helper', { 'tests/a.rs': `mod common;\n${OLD.replace('assert_eq!', 'common::ok(); assert_eq!')}`, 'tests/common/mod.rs': 'pub fn ok() {}\n' }, /passed against the base code/],
  ['a file with no test in it is refused', { 'tests/a.rs': '// demo AC-1\npub fn x() -> i32 { sum::sub(3, 1) }\n' }, /did not pass on this branch when run on its own/],
  ['a repro with no test in it is refused', { 'tests/a.rs': 'pub fn x() -> i32 { sum::sub(3, 1) }\n' }, /collected no tests/, { files: ['tests/a.rs'] }],
  ['an honest test of a crate that had no library yet passes', { 'Cargo.toml': '[workspace]\nmembers = ["new-one"]\n[package]\nname = "sum"\nversion = "0.1.0"\nedition = "2021"\n', 'new-one/Cargo.toml': '[package]\nname = "new-one"\nversion = "0.1.0"\nedition = "2021"\n', 'new-one/src/lib.rs': 'pub fn one() -> i32 { 1 }\n', 'new-one/tests/one.rs': '// demo AC-1\n#[test]\nfn is_one() { assert_eq!(new_one::one(), 1); }\n' }],
  ['a test that is red only for a crate the base lacks is refused', { 'Cargo.toml': '[package]\nname = "sum"\nversion = "0.1.0"\nedition = "2021"\n[dev-dependencies]\nhelper = { path = "vendor/helper" }\n', 'vendor/helper/Cargo.toml': '[package]\nname = "helper"\nversion = "0.1.0"\nedition = "2021"\n[workspace]\n', 'vendor/helper/src/lib.rs': 'pub fn ok() {}\n', '.gitignore': 'target\nvendor\n', 'tests/a.rs': OLD.replace('assert_eq!', 'helper::ok(); assert_eq!') }, /missing package \(helper\)/],
  ['a repro its crate does not list is refused in words', { 'Cargo.toml': LISTED, 'tests/a.rs': HONEST }, /does not list this test file/, { files: ['tests/a.rs'] }],
  ['a test of old code that only the new Cargo.toml lists is refused', { 'Cargo.toml': `${LISTED}[[test]]\nname = "a"\npath = "tests/a.rs"\n`, 'tests/a.rs': OLD }, /AC-1: the Cargo.toml there does not list this test file/, {}, LISTED],
  ['an ignored test is refused', { 'tests/a.rs': HONEST.replace('#[test]', '#[test]\n#[ignore]') }, /were skipped on this branch/],
  ['a test inside the code is refused in words', {}, /Put the test that shows the change in tests\//, { files: ['src/lib.rs'] }],
]) {
  test(`a Rust repo proves its tests with nothing set by a person: ${what}`, { skip: !hasCargo }, () => {
    const { ok, problems } = prove(files, opts, manifest)
    assert.equal(ok, !refused, problems.join())
    if (refused) assert.match(problems.join(), refused)
  })
}
