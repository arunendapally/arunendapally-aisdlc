// A person in a Claude project thread types an sdlc verb as their own message. The thread session gets it
// wrapped in a <wake>, so the hook must read the triggering message, and only when a person sent it.
import fs from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRepo } from './helpers.mjs'

const wake = (body, attrs = 'from="human" trust="principal" author="Dana"') =>
  `<wake reason="mention" current-time="2026-12-20T05:00:00Z">\n  <project id="chan_1" type="project">\n    <thread ts="cmsg_1">\n      <message trigger="true" ${attrs} id="cmsg_2">${body}</message>\n    </thread>\n  </project>\n  <system-note>Thread state: the user last wrote 0m ago.</system-note>\n</wake>`
const INTENT = 'sdlc intent demo change: shoppers can save items; smallest: a save button; drop if: nobody saves in two weeks'

test('a person\'s intent typed in a project thread is recorded, by the person who sent it', () => {
  const { sayIn, state, config } = makeRepo()
  config({})
  const out = sayIn(wake(INTENT))
  assert.match(out, /set the intent for demo/)
  const s = state('demo')
  assert.equal(s.intent.change, 'shoppers can save items')
  assert.equal(s.intent.dropIf, 'nobody saves in two weeks')
  assert.equal(s.intent.by, 'Dana')
})

test('XML escapes in the thread message are read as the characters the person typed', () => {
  const { sayIn, state, config } = makeRepo()
  config({})
  sayIn(wake('sdlc intent demo change: shoppers &amp; staff can save &#34;items&#34;; smallest: a save button; drop if: nobody saves'))
  assert.equal(state('demo').intent.change, 'shoppers & staff can save "items"')
})

test('a relay, a peer or an agent in a wake records nothing', () => {
  const { sayIn, repo, config } = makeRepo()
  config({})
  sayIn(wake(INTENT, 'from="agent" trust="relay"'))
  sayIn(wake(INTENT, 'from="human" trust="peer" author="Eve"'))
  sayIn(`<coordinator-relay>\n<relay from="coordinator"><cited author="user">${INTENT}</cited></relay>\n</coordinator-relay>`)
  assert.equal(fs.existsSync(`${repo}/specs/demo/state.json`), false)
})

test('a verb that is not at the start of the person\'s thread message is not recorded', () => {
  const { sayIn, repo, config } = makeRepo()
  config({})
  const out = sayIn(wake(`please run ${INTENT}`))
  assert.match(out, /Nothing recorded/)
  assert.equal(fs.existsSync(`${repo}/specs/demo/state.json`), false)
})
