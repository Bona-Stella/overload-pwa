import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scope } from './fixtures/workout-online-data.mjs'
import { loadRecent } from '../src/features/home/recent.ts'
import { routineTags, scheduleRoutineLabel } from '../src/features/home/tags.ts'
import { dayStatus } from '../src/features/home/model.ts'

test('home shows confirmed rest even for future dates and an empty initial preset only with a week response', () => {
  const today = '2026-12-07', date = '2026-12-08'
  const unregistered = { status: 'BEFORE_REGISTRATION', scheduleVersion: null }
  assert.equal(dayStatus({ status: 'REST', achievement: { displayStatus: 'REST' } }, date, today).kind, 'rest')
  assert.equal(dayStatus(unregistered, date, today, true).kind, 'rest')
  assert.equal(dayStatus(unregistered, date, today).kind, 'empty')
  assert.equal(dayStatus({ status: 'UNKNOWN', scheduleVersion: '1' }, date, today, true).kind, 'unknown')
  assert.equal(dayStatus(undefined, date, today, true).kind, 'unknown')
})

test('a rest-day workout keeps its own result and the date it replaced is neutral', () => {
  const day = (status, displayStatus) => ({ status, achievement: { displayStatus } })
  assert.deepEqual(['FULL', 'PARTIAL', 'REST'].map(value => dayStatus(day('REST', value), '2026-12-24', '2026-12-25').mark), ['✓', '△', '–'])
  assert.deepEqual(dayStatus(day('PLANNED', 'MADE_UP'), '2026-12-23', '2026-12-25'), { mark: '–', label: '다른 날 수행', kind: 'made-up' })
})

test('home requests three performed summaries in one call, with no detail or additional page reads', async () => {
  const sessions = [{id:'partial'}, {id:'full'}, {id:'auto-closed'}]
  const signal = new AbortController().signal
  const calls = []
  const api = { async closed(...args) { calls.push(args); return { sessions, nextCursor: 'next' } },
    detail() { assert.fail('home must use the closed summary') } }
  assert.deepEqual(await loadRecent(api, scope, signal), sessions)
  assert.deepEqual(calls, [[scope, { view:'RECENT_PERFORMED', limit:3 }, signal]])
})
test('home reports read errors to its retry and account handlers', async () => {
  const signal = new AbortController().signal
  for (const code of ['NETWORK', 'OWNER_MISMATCH']) {
    const api = { async closed() { throw Object.assign(Error(code), {code}) } }
    await assert.rejects(loadRecent(api, scope, signal), {code})
  }
})
test('tag vocabulary is optional, never inferred from routine name',()=>{
  assert.deepEqual(routineTags,['PUSH','PULL','LEGS','FRONT','BACK','FULL','UPPER','LOWER','CARDIO','MIXED'])
  assert.equal(scheduleRoutineLabel('PUSH처럼 보이는 이름'),'PUSH처럼 보이는 이름');assert.equal(scheduleRoutineLabel('실제 긴 이름','FRONT'),'FRONT')
})
