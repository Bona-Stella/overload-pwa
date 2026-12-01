import assert from 'node:assert/strict'
import { test } from 'node:test'
import { adjustRepsDraft, validReps } from '../src/features/workout/reps.ts'

test('reps steps preserve incomplete drafts and reject zero, negatives, fractions and unsafe integers', () => {
  for (const value of ['', ' ', '.', '-', '0', '-1', '1.5', 'abc', 'Infinity', '9007199254740992']) {
    assert.equal(validReps(value), null, value)
    assert.equal(adjustRepsDraft(value, -1), null, value)
    assert.equal(adjustRepsDraft(value, 1), null, value)
  }
})

test('reps can exceed the target, step repeatedly and stop at one', () => {
  let draft = '10'
  for (let i = 0; i < 2; i++) draft = adjustRepsDraft(draft, 1)
  assert.equal(draft, '12')
  assert.equal(adjustRepsDraft(draft, -1), '11')
  assert.equal(validReps('11'), 11)
  assert.equal(adjustRepsDraft('1', -1), null)
  assert.equal(adjustRepsDraft('1', 1), '2')
})

test('reps steps protect the safe integer ceiling without rounding or overflow', () => {
  const maximum = Number.MAX_SAFE_INTEGER
  assert.equal(validReps(String(maximum)), maximum)
  assert.equal(adjustRepsDraft(String(maximum), 1), null)
  assert.equal(adjustRepsDraft(String(maximum), -1), String(maximum - 1))
  assert.equal(adjustRepsDraft(String(maximum - 1), 1), String(maximum))
})
