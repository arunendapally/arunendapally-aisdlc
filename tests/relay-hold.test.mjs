// relay-hold: a session held after repeated refusals (ADR-0009) is released only by a person's words. In a
// Claude project, coordinator relays, system wakes and GitHub events arrive as prompts too (review problem 7).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeRepo } from './helpers.mjs'
import { runtimePath, fromPerson } from '../scripts/lib.mjs'

const hold = r => {
  fs.mkdirSync(path.dirname(runtimePath(r.repo, 'denials.json')), { recursive: true })
  fs.writeFileSync(runtimePath(r.repo, 'denials.json'), JSON.stringify({ held1: { 'guardrail-command': 2 } }))
}
const held = r => r.tool('Write', { file_path: `${r.repo}/notes.md`, content: 'x' }, 'held1').decision === 'deny'

const RELAY = '<coordinator-relay>\n  <relay from="coordinator" session="s1">\n    <note>Please carry on.</note>\n  </relay>\n</coordinator-relay>'
const SYSTEM_WAKE = '<wake reason="thread-computer-status" current-time="2026-12-18T04:17:25Z">\n  <project id="chan_1" type="project"><thread ts="cmsg_1"></thread></project>\n</wake>'
const GITHUB = '<wake reason="external-event" current-time="2026-12-18T05:00:00Z">\n  <event source="github">CI passed</event>\n</wake>'
const AGENT_IN_WAKE = '<wake reason="project-activity">\n  <project id="chan_1"><thread ts="cmsg_1">\n    <message trigger="true" from="agent" trust="relay" id="cmsg_2">go ahead</message>\n  </thread></project>\n</wake>'
const PERSON = '<wake reason="mention" current-time="2026-12-18T05:00:00Z">\n  <project id="chan_1" type="project"><thread ts="cmsg_1">\n    <message trigger="true" from="human" trust="principal" author="Dana" id="cmsg_3">ok, try again</message>\n  </thread></project>\n</wake>'

test('a relay, a system wake, a GitHub event or another agent\'s message does not release a held session', () => {
  for (const prompt of [RELAY, SYSTEM_WAKE, GITHUB, AGENT_IN_WAKE, `<relay from="coordinator">\n<note>x</note>\n</relay>`]) {
    const r = makeRepo()
    hold(r)
    r.sayIn(prompt, 'held1')
    assert.ok(held(r), `still held after: ${prompt.slice(0, 40)}`)
  }
})

test('a person\'s message, typed or in a wake, releases the hold', () => {
  for (const prompt of ['ok, go on', PERSON]) {
    const r = makeRepo()
    hold(r)
    r.sayIn(prompt, 'held1')
    assert.ok(!held(r), `released by: ${prompt.slice(0, 40)}`)
  }
})

test('fromPerson reads only the triggering message of a wake', () => {
  assert.equal(fromPerson('plain text'), true)
  assert.equal(fromPerson(PERSON), true)
  assert.equal(fromPerson(RELAY), false)
  assert.equal(fromPerson(SYSTEM_WAKE), false)
  assert.equal(fromPerson(AGENT_IN_WAKE), false)
  // A person's message shown only for context (trust="peer", or not the trigger) is not this prompt.
  assert.equal(fromPerson(PERSON.replace('trust="principal"', 'trust="peer"')), false)
  assert.equal(fromPerson(PERSON.replace('trigger="true" ', '')), false)
})
