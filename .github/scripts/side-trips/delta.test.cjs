const test = require('node:test')
const assert = require('node:assert/strict')
const { openPlan, writePlan } = require('../../../side-trips/session.js')
const { readState } = require('../../../side-trips/model.js')

test('A partially readable plan preserves the original and offers usable entries for backup', () => {
  const plan = readState()
  plan.done.push('sapporo/odori', 'unknown')
  const text = JSON.stringify(plan)
  const session = openPlan({ getItem: () => text, setItem: () => assert.fail() })
  assert.deepEqual(session.state.done, ['sapporo/odori'])
  assert.equal(session.issue, 'damaged')
  assert.equal(session.damagedText, text)
  assert.equal(session.save(), false)
})

test('A malformed update is never treated as navigation in another tab', () => {
  for (const changed of ['{}', 'null', '[]', '{"plans":42}']) {
    let text = null
    const session = openPlan({ getItem: () => text, setItem: () => assert.fail() })
    text = changed
    assert.equal(session.save({ recover: true }), false)
    assert.equal(session.issue, 'conflict')
  }
})

test('Denied access to Web Locks cannot fall through to an unlocked write', async () => {
  const broker = { get locks() { throw Error('denied') } }
  await assert.rejects(writePlan(() => assert.fail(), broker), /denied/)
})
