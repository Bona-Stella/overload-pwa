import assert from 'node:assert/strict'
import { test } from 'node:test'
import { memoryMemoStore } from '../src/features/demo/demo-memos.ts'
import { startTrial, trialExercises, trialResult, trialSession, trialSummary } from '../src/features/demo/demo-workout.ts'
import { deviceValues } from '../src/features/settings/device-values.ts'
import { addCardio, addWeight, completeCardio, completeSet, completeWarmup, createLocalWorkout, editDraft, removeExercise, replaceCardio, replaceWeight,
  reviewCardio, startExercise, timerAction, updateTargets } from '../src/features/workout-local/model.ts'
import { localWorkout } from '../src/features/workout-local/validation.ts'
import { workoutTiming } from '../src/features/workout-online/validation.ts'
import { bootstrap, DEVICE, EXERCISE, OTHER, routine, scope } from './fixtures/workout-online-data.mjs'

const combination = { exerciseId: EXERCISE, manufacturerId: null, loadType: null }
const memo = text => ({ ...scope, text, version: '4', updatedAt: '2026-12-01T00:00:00.000Z' })
const signal = new AbortController().signal
const cardio = { id: OTHER, deletedAt: null, plan: { kind: 'TREADMILL', name: '러닝머신', targetSeconds: 600,
  targetDistanceKm: null, inclinePercent: null, intensity: { mode: 'SPEED', value: '7.5' }, resistance: null } }

/** Everything a trial must not touch throws and is counted. */
function sealed(t) {
  const touched = []
  for (const name of ['fetch', 'localStorage', 'sessionStorage', 'indexedDB']) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, get() { touched.push(name); throw Error(name) } })
    t.after(() => { if (prior) Object.defineProperty(globalThis, name, prior); else delete globalThis[name] })
  }
  return touched
}

test('a trial start copies the sample routine into a valid workout of this page', () => {
  const source = { ...routine, cardioPlacements: [cardio] }
  const now = new Date('2026-12-30T15:30:00.000Z')
  const server = trialSession(source, DEVICE, now, 'Asia/Seoul')
  assert.deepEqual([server.status, server.workoutDate, server.startedAt, server.editorDeviceId, server.initialPlan.routineName],
    ['ACTIVE', '2026-12-31', now.toISOString(), DEVICE, routine.name])
  const [planned] = server.initialPlan.weightExercises
  assert.deepEqual([planned.sourcePlacementId, planned.setCount, planned.approvedWeightKg], [routine.weightPlacements[0].id, 3, '999.999999'])
  assert.deepEqual(server.snapshot.state.sessionExercises.map(({ kind }) => kind), ['WEIGHT', 'CARDIO'])
  assert.ok(localWorkout(createLocalWorkout(server, bootstrap.settings)))
  assert.notEqual(trialSession(source, DEVICE).id, server.id)
})

test('a trial finishes in memory and gives its result without storage or a request', async t => {
  const touched = sealed(t)
  const trial = startTrial(routine, DEVICE, { combinationMemo: async () => memo('안전바 5번') }, () => assert.fail('not cancelled'))
  await trial.controller.open(trial.server, bootstrap.settings)
  assert.equal(trial.controller.getSnapshot().writable, true)
  const id = trial.server.initialPlan.weightExercises[0].sessionExerciseId
  assert.equal(await trial.controller.update(w => { w.warmupCompleted = true }), true)
  assert.equal(await trial.controller.update(w => editDraft(w, id, 1, { weight: '60', reps: '8' })), true)
  assert.equal(await trial.controller.complete((w, at) => completeSet(w, id, 1, at)), true)
  assert.equal(await trial.controller.finish(Date.now()), true)
  const { workout } = trial.controller.getSnapshot()
  const result = trialResult(trial.server, workout)
  assert.deepEqual([result.status, result.endedAt, result.completionAssessment, result.achievement],
    ['FINISHED', workout.finish.endedAt, null, null])
  assert.deepEqual(result.snapshot.state.performedSets.map(({ ordinal, weightKg, reps }) => [ordinal, weightKg, reps]), [[1, '60', 8]])
  assert.deepEqual(result.snapshot.approvalResults, [])
  assert.deepEqual(trialExercises(workout).map(({ id, name }) => [id, name]), [[EXERCISE, '벤치프레스']])
  assert.deepEqual(touched, [])
})

const standardCardio = { ...cardio, plan: { ...cardio.plan, standardExerciseId: OTHER, activityId: DEVICE } }
const catalog = [{ id: EXERCISE, name: '벤치프레스', aliases: [] }, { id: OTHER, name: '덤벨프레스', aliases: [] }]
async function trialOf(t, weightPlacements, cardioPlacements = []) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-30T01:00:00.000Z') })
  const trial = startTrial({ ...routine, weightPlacements, cardioPlacements }, DEVICE, { combinationMemo: async () => memo('') }, () => {})
  await trial.controller.open(trial.server, bootstrap.settings)
  const act = async (change, seconds = 0) => {
    t.mock.timers.tick(seconds * 1000)
    assert.equal(await trial.controller.change(change), true)
  }
  await act((w, at) => { w.clock.visible = true; completeWarmup(w, at) })
  const finish = async (seconds = 0) => {
    t.mock.timers.tick(seconds * 1000)
    assert.equal(await trial.controller.finish(Date.now()), true)
    const { workout } = trial.controller.getSnapshot()
    return { result: trialResult(trial.server, workout), workout }
  }
  return { trial, act, finish, current: () => trial.controller.getSnapshot().workout }
}
const oneSet = { ...routine.weightPlacements[0], setCount: 1 }

for (const wait of [0, 30]) {
  test(`the trial time leaves out ${wait} seconds of waiting after the last exercise`, async t => {
    const weight = await trialOf(t, [oneSet])
    const id = weight.current().currentExerciseId
    await weight.act((w, at) => startExercise(w, id, at))
    await weight.act((w, at) => { editDraft(w, id, 1, { weight: '60', reps: '8' }); completeSet(w, id, 1, at) }, 60)
    const { timing } = (await weight.finish(wait)).result
    assert.deepEqual(timing, { officialWorkoutMs: '60000', knownWorkoutMs: '60000', timingStatus: 'COMPLETE', observedWeightMs: '60000', cardioActiveMs: '0', nonPerformingMs: null })
    assert.equal(workoutTiming(timing), true)
    t.mock.timers.reset()

    const run = await trialOf(t, [], [standardCardio])
    const activity = run.current().currentExerciseId
    await run.act((w, at) => timerAction(w, activity, 'start', at))
    await run.act((w, at) => { reviewCardio(w, activity, at, true); completeCardio(w, activity, at, undefined, true) }, 60)
    const cardioTiming = (await run.finish(wait)).result.timing
    assert.deepEqual([cardioTiming.officialWorkoutMs, cardioTiming.observedWeightMs, cardioTiming.cardioActiveMs], ['60000', '0', '60000'])
    assert.equal(workoutTiming(cardioTiming), true)
  })
}

test('a trial result counts by the plan at the finish', async t => {
  const second = { ...oneSet, id: DEVICE, standardExerciseId: OTHER, exerciseName: '덤벨프레스' }
  const summary = ({ result, workout }) => {
    const { weights, cardio, recordFacts, plannedSets } = trialSummary(result, [...catalog, ...trialExercises(workout)])
    return { weights: weights.map(({ name, planned, results }) => [name, results.length, planned]), cardio: cardio.map(({ plan, phase }) => [plan.name, phase]),
      sets: [recordFacts.completedSets, recordFacts.plannedSets, plannedSets] }
  }
  const lift = (w, at) => { const id = w.currentExerciseId; startExercise(w, id, at); editDraft(w, id, 1, { weight: '20', reps: '8' }); completeSet(w, id, 1, at) }

  const swapped = await trialOf(t, [oneSet])
  await swapped.act(w => replaceWeight(w, w.currentExerciseId, OTHER, '덤벨프레스'))
  await swapped.act(lift, 10)
  assert.deepEqual(summary(await swapped.finish()), { weights: [['덤벨프레스', 1, 1]], cardio: [], sets: [1, 1, 1] })
  t.mock.timers.reset()

  const added = await trialOf(t, [oneSet])
  await added.act(w => { addWeight(w, OTHER, '덤벨프레스'); updateTargets(w, w.currentExerciseId, 2, 6, 10) })
  await added.act(lift, 10)
  assert.deepEqual(summary(await added.finish()), { weights: [['벤치프레스', 0, 1], ['덤벨프레스', 1, 2]], cardio: [], sets: [1, 3, 3] })
  t.mock.timers.reset()

  const excluded = await trialOf(t, [oneSet, second])
  await excluded.act(w => removeExercise(w, w.snapshot.appliedPlan.weightExercises[1].sessionExerciseId))
  await excluded.act(lift, 10)
  assert.deepEqual(summary(await excluded.finish()), { weights: [['벤치프레스', 1, 1]], cardio: [], sets: [1, 1, 1] })
  t.mock.timers.reset()

  const machine = { ...standardCardio.plan, name: '경사 걷기', standardExerciseId: EXERCISE }
  const run = await trialOf(t, [oneSet], [standardCardio])
  await run.act(w => replaceCardio(w, w.snapshot.appliedPlan.cardioActivities[0].sessionActivityId, machine))
  await run.act(w => addCardio(w, standardCardio.plan))
  assert.deepEqual(summary(await run.finish()), { weights: [['벤치프레스', 0, 1]], cardio: [['경사 걷기', 'ready'], ['러닝머신', 'ready']], sets: [0, 1, 1] })
})

test('trial cardio keeps the standard exercise of its plan when there is one', () => {
  const ids = placement => trialSession({ ...routine, weightPlacements: [], cardioPlacements: [placement] }, DEVICE).snapshot.state.sessionExercises.map(item => item.standardExerciseId)
  assert.deepEqual([ids(standardCardio), ids(cardio)], [[OTHER], [null]])
})

test('a trial takes no entry past its time limit and continues when the login is still valid', async () => {
  let within = true
  const trial = startTrial(routine, DEVICE, { combinationMemo: async () => memo('') }, () => {}, () => within)
  await trial.controller.open(trial.server, bootstrap.settings)
  assert.equal(await trial.controller.change(completeWarmup), true)
  const before = trial.controller.getSnapshot().workout
  const id = before.currentExerciseId
  within = false
  trial.controller.draft(id, 1, { reps: '3' })
  assert.equal(await trial.controller.change((w, at) => startExercise(w, id, at)), false)
  assert.equal(await trial.controller.finish(Date.now()), false)
  assert.equal(trial.controller.getSnapshot().workout, before)
  within = true
  assert.equal(await trial.controller.change((w, at) => startExercise(w, id, at)), true)
})

test('a cancelled trial leaves nothing for the next one', async t => {
  const touched = sealed(t)
  let cancelled = 0
  const api = { combinationMemo: async () => memo('안전바 5번') }
  const first = startTrial(routine, DEVICE, api, () => { cancelled++ })
  await first.controller.open(first.server, bootstrap.settings)
  const id = first.server.initialPlan.weightExercises[0].sessionExerciseId
  await first.controller.update(w => { w.warmupCompleted = true; editDraft(w, id, 1, { weight: '60', reps: '8' }) })
  assert.equal(await first.controller.cancelWorkout(), 'cancelled')
  assert.equal(cancelled, 1)
  const second = startTrial(routine, DEVICE, api, () => {})
  await second.controller.open(second.server, bootstrap.settings)
  const { workout } = second.controller.getSnapshot()
  assert.notEqual(workout.sessionId, first.server.id)
  assert.deepEqual([workout.warmupCompleted, workout.snapshot.performedSets], [false, []])
  assert.deepEqual(touched, [])
})

test('trial memos begin from the sample and an edit is never sent', async t => {
  const touched = sealed(t)
  const reads = []
  const start = () => startTrial(routine, DEVICE, { combinationMemo: async (...args) => { reads.push(args[1]); return memo('안전바 5번') } }, () => {})
  const { memos } = start()
  await memos.prepareRead(combination, signal)
  assert.equal(memos.snapshot(combination).text, '안전바 5번')
  memos.change(combination, '벤치 4칸')
  await memos.stage(combination)
  await memos.flushLocal()
  await memos.prepareRead(combination, signal)
  assert.equal(memos.snapshot(combination).text, '벤치 4칸')
  assert.equal(reads.length, 1, 'an edited memo is not read again')
  const next = start().memos
  await next.prepareRead(combination, signal)
  assert.equal(next.snapshot(combination).text, '안전바 5번')
  assert.deepEqual(touched, [])

  const store = memoryMemoStore()
  assert.equal(await store.document(scope, combination, () => true), null)
  assert.equal(await store.document(scope, combination, () => false, doc => ({ ...doc, revision: '1' })), null)
  assert.deepEqual(await store.list(scope, () => true), [])
})

test('device settings of the public demo stay with one login and never reach the device', t => {
  const touched = sealed(t)
  deviceValues(DEVICE).setItem('overload.auto-start.v1:demo', 'on:3')
  assert.equal(deviceValues(DEVICE).getItem('overload.auto-start.v1:demo'), 'on:3')
  assert.equal(deviceValues(OTHER).getItem('overload.auto-start.v1:demo'), null, 'the next demo login starts from the defaults')
  assert.deepEqual(touched, [])
  assert.throws(() => deviceValues(undefined), /localStorage/, 'a member keeps using this device')
})
