// The rules for good code in this repo, as checks. Read this before writing code: each rule says the
// mistake it stops. "npm test" runs them before the tests, so a break fails at build, on every machine.
//
// When a mistake is a kind a linter can catch, add its rule here with the reason, and a bad example to
// tests/lint-rules.test.mjs. Style is left out on purpose: a rule earns its place by catching bugs.
import js from '@eslint/js'
import globals from 'globals'

export const rules = {
  // Comparing with == turns null, 0 and '' into each other (checklist item 5). "== null" stays allowed.
  eqeqeq: ['error', 'always', { null: 'ignore' }],
  // A map or filter callback that forgets to return yields undefined without a word.
  'array-callback-return': 'error',
  // '${name}' in plain quotes prints the placeholder instead of the value.
  'no-template-curly-in-string': 'error',
  // Text run as code is an injection risk.
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  // A var leaks out of its block and can be read before it is set.
  'no-var': 'error',
  // Dead code hides the live code. Dropping a key with ({ key, ...rest }) is fine.
  'no-unused-vars': ['error', { ignoreRestSiblings: true }],
  // An unawaited subtest is cancelled when its parent ends (standards/traps.md: Subtests that were never awaited).
  'no-restricted-syntax': ['error', {
    selector: ":matches(ExpressionStatement, CallExpression[callee.property.name='forEach'] > ArrowFunctionExpression) > CallExpression[callee.object.name='t'][callee.property.name='test']",
    message: 'Await this subtest, or it is cancelled when its parent test ends.',
  }],
  // The plugin runs from a plain checkout, with no npm install: a package import works here and crashes every
  // hook for its users. Only the tests and this file may use one.
  'no-restricted-imports': ['error', { patterns: [{ regex: '^(?!node:|\\.)', message: 'No runtime dependencies: use node: modules or a file in this repo.' }] }],
  // Off: taste, not bugs.
  'no-regex-spaces': 'off',
  'no-control-regex': 'off',
}

export default [
  // .claude/worktrees holds other branches, each linted on its own.
  { ignores: ['**/fixtures/**', '.claude/worktrees/**'] },
  js.configs.recommended,
  { languageOptions: { globals: globals.node }, linterOptions: { reportUnusedDisableDirectives: 'error' }, rules },
  { files: ['tests/**', 'eslint.config.mjs'], rules: { 'no-restricted-imports': 'off' } },
]
