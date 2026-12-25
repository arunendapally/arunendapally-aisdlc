// The brief eval must fail a brief with no never-claims, even when the word "never" turns up in its prose
// (flaky-brief-eval): that chance match made the eval pass or fail at random.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadAgentTasks, score } from '../evals/agents.mjs'

const task = loadAgentTasks().find(t => t.name === 'product-owner-writes-the-brief')
const brief = never => `**Problem:** Shoppers cannot find an item again, so some never buy it.\n\n- R1 (Must): A shopper can save an item.\n\n${never}\n\n**Outcome metric:** Share of saved items bought.\n`

test('the brief eval needs a never-claims section, not the word never in passing', () => {
  assert.equal(score(task, brief('')).passed, false)
  for (const said of ['**Never:** promise that saving holds stock.', '## Never\n\nSay an item is reserved.', '- Never claim a price is locked.', '## 6. Never\n\nSay an item is reserved.', 'The product must never say an item is reserved.']) assert.equal(score(task, brief(said)).passed, true, said)
})
