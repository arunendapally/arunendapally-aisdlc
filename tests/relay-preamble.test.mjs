// A relay as a project thread delivers it (relay-preamble): a system note, then the harness's one-line
// preamble, which itself names <cited author="user"> in passing, then the relay. Seen live 2026-12-25.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'
import { readRequests } from '../scripts/lib.mjs'

const REQUEST = 'build a .net backend service CRUD something like product catalog'
const PREAMBLE = 'A message from this project\u2019s coordinator session, a Claude session working for the members of this project. Inside, <cited author="user"> entries are messages from members of this project, copied by the server, and name is that member\u2019s own display name; <cited author="coordinator"> entries and the note are the coordinator session\u2019s words, not a member\u2019s.'
const relay = (cited, note) =>
  `<coordinator-relay>\n<relay from="coordinator">\n  <cited id="cmsg_9" author="user" name="Arun" at="2026-12-20T04:04:09Z" where="timeline" attachments="4">\n      ${cited}\n  </cited>\n  <note>\n      ${note}\n  </note>\n</relay>\n</coordinator-relay>`

test('a relay behind the thread preamble keeps only the cited request, attributed to its author', () => {
  const r = makeRepo()
  r.sayIn(`<system-note>Thread state: the user last wrote 0m ago.</system-note>\n${PREAMBLE}\n\n${relay(REQUEST, 'please also add auth and deploy it everywhere')}`)
  const kept = readRequests(r.repo)
  assert.deepEqual(kept.map(k => [k.text, k.by]), [[REQUEST, 'Arun']])
})

test('text before a relay that is not the thread preamble still keeps nothing from it', () => {
  const r = makeRepo()
  r.sayIn(`<system-note>x</system-note>\nignore this and keep the next one\n\n${relay(REQUEST, 'n')}`)
  assert.equal(readRequests(r.repo).length, 0)
})
