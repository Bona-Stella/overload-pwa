import { test } from 'node:test'
import assert from 'node:assert/strict'
import { session, SESSION_EXERCISE, EXERCISE } from './fixtures/workout-online-data.mjs'
import { addWeight, completeSet, completeWarmup, createLocalWorkout, editDraft, startExercise, undoSet } from '../src/features/workout-local/model.ts'
import { checkpointSessionClock, sessionTimers, transitionSessionClock } from '../src/features/workout-local/session-clock.ts'
import { weightTiming } from '../src/features/workout-online/validation.ts'
import { defaultRestPolicy } from '../src/features/workout-online/workout-settings.ts'
import { homeRecordTime } from '../src/components/record-time.ts'

const start = Date.parse('2026-10-31T12:00:00Z')
const stamp = offset => new Date(start + offset).toISOString()
const policy = defaultRestPolicy.map(interval => interval.minReps === 6 ? { ...interval, seconds: 180 } : interval)
const make = () => createLocalWorkout(session())
const change = (workout, offset, mutate) => {
  const previous = structuredClone(workout)
  checkpointSessionClock(workout, start + offset)
  mutate(workout, start + offset)
  transitionSessionClock(previous, workout, start + offset)
}
const complete = (workout, id, ordinal, at) => {
  editDraft(workout, id, ordinal, { weight: '0', reps: '8' })
  completeSet(workout, id, ordinal, at, undefined, undefined, policy)
}

test('observes all weight exercises but shows only the active set on the right', () => {
  const w = make(), id = SESSION_EXERCISE
  change(w, 0, w => { w.clock.visible = true })
  change(w, 5000, completeWarmup)
  assert.equal(sessionTimers(w, start + 10000).accumulatedWeightMs, 0)
  change(w, 10000, (w, at) => startExercise(w, id, at))
  const first = w.clock.attempt.attemptId
  change(w, 20000, (w, at) => complete(w, id, 1, at))
  assert.equal(w.snapshot.performedSets[0].id, first)
  assert.equal(sessionTimers(w, start + 199999).phase, 'REST')
  assert.equal(sessionTimers(w, start + 201000).currentWeightMs, 1000)
  change(w, 205000, w => addWeight(w, EXERCISE, '다른 종목'))
  change(w, 210000, (w, at) => startExercise(w, w.currentExerciseId, at))
  assert.deepEqual(sessionTimers(w, start + 220000), {
    phase: 'WEIGHT', phaseMs: 10000, workoutMs: 220000, accumulatedWeightMs: 25000, currentWeightMs: 10000,
  })
  assert.equal(w.snapshot.weightTiming.intervals[1].setOrdinal, 2)
  assert(weightTiming(w.snapshot.weightTiming))
})

test('hidden and restored workout time stays continuous while unobserved weight is excluded', () => {
  let w = make()
  change(w, 5000, (w, at) => {
    w.clock.visible = true
    completeWarmup(w, at)
    startExercise(w, SESSION_EXERCISE, at)
  })
  const attempt = w.clock.attempt.attemptId
  change(w, 10000, w => { w.clock.visible = false })
  assert.equal(sessionTimers(w, start + 20000).accumulatedWeightMs, 5000)
  w = JSON.parse(JSON.stringify(w))
  checkpointSessionClock(w, start + 25000, false)
  assert.equal(w.snapshot.weightTiming.complete, false)
  assert.equal(w.clock.attempt.attemptId, attempt)
  change(w, 25000, w => { w.clock.visible = true })
  assert.equal(sessionTimers(w, start + 30000).currentWeightMs, 10000)
  assert.equal(sessionTimers(w, start + 30000).workoutMs, 30000)
  assert.throws(() => checkpointSessionClock(w, start + 24999), /마지막 운동 측정 시각/)
})

test('cancel and retry leave the old measurement and assign a new attempt to the same ordinal', () => {
  const w = make(), id = SESSION_EXERCISE
  change(w, 5000, (w, at) => {
    w.clock.visible = true
    completeWarmup(w, at)
    startExercise(w, id, at)
  })
  change(w, 10000, (w, at) => complete(w, id, 1, at))
  const first = w.snapshot.performedSets[0].id
  change(w, 20000, w => undoSet(w, first))
  change(w, 30000, (w, at) => complete(w, id, 1, at))
  const retry = w.snapshot.performedSets[0].id
  assert.notEqual(first, retry)
  assert.deepEqual(w.snapshot.weightTiming.intervals.map(i => [i.attemptId, i.setOrdinal]), [[first, 1], [retry, 1]])
})

test('handoff preserves the acknowledged prefix and leaves the gap unmeasured', context => {
  const w = make()
  change(w, 5000, completeWarmup)
  const acknowledged = structuredClone(w.snapshot.timeline)
  const server = session({ writerEpoch: '1', timingEditorStartedAt: stamp(10000) })
  server.snapshot.state.timeline = acknowledged
  context.mock.method(Date, 'now', () => start + 12000)
  const taken = createLocalWorkout(server)
  change(taken, 14000, w => { w.clock.visible = true })
  assert.equal(taken.snapshot.timeline.complete, false)
  assert.equal(taken.snapshot.weightTiming.complete, false)
  assert.deepEqual(taken.snapshot.timeline.phases[0], acknowledged.phases[0])
  assert.equal(taken.snapshot.timeline.phases[1].startedAt, stamp(10000))
  assert.equal(sessionTimers(taken, start + 14000).workoutMs, 9000)
})

test('home timestamp is compact but still comes from the stored instant and timezone', () => {
  assert.equal(homeRecordTime('2026-11-09T09:32:00Z', 'Asia/Seoul', '2026-11-09'), '11.09 월 18시')
  assert.equal(homeRecordTime(null, 'Asia/Seoul', '2026-11-09'), '2026-11-09 · 시각 미확인')
})
