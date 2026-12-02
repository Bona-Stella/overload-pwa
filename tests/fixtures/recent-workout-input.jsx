import React from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { LocalWorkoutScreen } from '../../src/features/workout-local/LocalWorkoutScreen.tsx'
import { LocalWorkoutController } from '../../src/features/workout-local/controller.ts'
import { addCardio, addWeight, reviewCardio, startExercise } from '../../src/features/workout-local/model.ts'
import { WorkoutStore } from '../../src/features/workout-online/storage.ts'
import { sealSnapshot } from '../../src/features/workout-local/sync-state.ts'
import { useRecentPerformance } from '../../src/features/workout-online/useRecentPerformance.ts'
import { suggestedWeight } from '../../src/features/workout-online/recent-performance.ts'
import { bootstrap, EXERCISE, OTHER, scope, session, SESSION_EXERCISE as id } from './workout-online-data.mjs'

const results = []
const tick = () => new Promise(resolve => setTimeout(resolve, 10))
async function until(check, label) {
  const end = performance.now() + 3000
  while (!check()) {
    if (performance.now() > end) throw Error('Timed out waiting for ' + label)
    await tick()
  }
}
const button = name => document.querySelector('[data-swipe-current] button[aria-label="' + name + '"]')
const reps = ordinal => button(ordinal + '세트 이번 반복 횟수')?.textContent
const check = (name, actual, expected) => results.push({ name, actual, expected })
function pendingReads() {
  const requests = []
  const read = (scope, items, signal) => {
    const { promise, resolve, reject } = Promise.withResolvers()
    requests.push({ scope, signal, reject, answer: factory => resolve({ ...scope, items: items.map(factory) }) })
    return promise
  }
  return { requests, read }
}
function weightResponse(repetitions, weightKg = '42.123456') {
  const ended = { sessionId: OTHER, endedAt: '2026-10-30T10:00:00Z' }
  return ({ key, sourcePlacementId }) => ({ key, latestWeight: repetitions === null ? null : { ...ended, performedSetId: OTHER, weightKg },
    previousRepetitions: repetitions === null ? null : { ...ended, sessionExerciseId: id, sourcePlacementId,
      sets: [1, 2, 3].map(ordinal => ({ ordinal, reps: repetitions })) } })
}
const root = createRoot(document.querySelector('#root'))
const authorized = () => true

async function workoutCases() {
  const startedAt = new Date(Date.now() - 120000).toISOString()
  const server = session({ startedAt, lastWorkoutSyncedAt: startedAt })
  const store = new WorkoutStore(indexedDB, () => crypto.randomUUID(), 'recent-workout-fixture')
  await store.saveSession(scope, server)
  let local = await store.openLocal(server, authorized)
  let gate, failWrite = false, canEdit = true
  const editorAuthorized = () => canEdit
  const controller = new LocalWorkoutController({
    readLocal: key => store.readLocal(key), openLocal: (server, guard) => store.openLocal(server, guard),
    async saveLocal(next, version, guard) {
      if (gate) await gate.promise
      if (failWrite) throw Error('fixture storage unavailable')
      await store.saveLocal(next, version, guard)
      local = await store.readLocal(next)
    },
  }, editorAuthorized, async () => ({ held: authorized, release() {} }))
  const weights = pendingReads()
  const cardio = pendingReads()
  const api = { recentPerformance: weights.read, recentCardio: cardio.read }
  const render = (revision, settings = bootstrap.settings) => flushSync(() => root.render(<LocalWorkoutScreen server={server}
    settings={settings} definitions={bootstrap.exercises} editor={controller}
    authorized={editorAuthorized} authenticated recentApi={api} recordsRevision={revision} />))
  const answer = async (request, value) => { request.answer(weightResponse(value)); await tick() }
  render(0)
  await until(() => weights.requests.length === 1, 'first lookup')
  await controller.change((w, at) => {
    w.warmupCompleted = true
    startExercise(w, id, at)
  })
  await until(() => reps(1), 'first set input')
  check('first lookup keeps the approved plan midpoint', reps(1), '8회')
  await answer(weights.requests[0], 6)
  await until(() => reps(1) === '6회', 'previous repetitions')
  button('2세트 이번 반복 횟수').click()
  const dialogButton = text => [...document.querySelectorAll('dialog[open] button')].find(b => b.textContent === text)
  await until(() => dialogButton('직접 입력'), 'manual repetitions dialog')
  dialogButton('직접 입력').click()
  await until(() => document.querySelector('dialog[open] input'), 'manual repetitions field')
  const field = document.querySelector('dialog[open] input')
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, '11')
  field.dispatchEvent(new Event('input', { bubbles: true }))
  await tick()
  dialogButton('확인').click()
  await until(() => reps(2) === '11회', 'confirmed manual reps')
  const before = [reps(1), reps(2)]
  render(1)
  await until(() => weights.requests.length === 2, 'revision')
  const pending = [reps(1), reps(2)]
  await answer(weights.requests[1], 6)
  const after = [reps(1), reps(2)]
  check('same lookup before, during and after refresh', [before, pending, after],
    [['6회', '11회'], ['6회', '11회'], ['6회', '11회']])
  window.dispatchEvent(new Event('online'))
  await until(() => weights.requests.length === 3, 'delayed revalidation')
  button('1세트 완료').click()
  await until(() => local.snapshot.performedSets.length === 1, 'durable set')
  const frozen = structuredClone(local)
  sealSnapshot(frozen)
  const whilePending = local.snapshot.performedSets[0].reps
  await answer(weights.requests.at(-1), 6)
  const afterResponse = await store.readLocal(local)
  check('click during refresh freezes the visible reps in local storage and the snapshot',
    [whilePending, afterResponse.snapshot.performedSets[0].reps, JSON.parse(frozen.pendingSnapshot.requestJson).snapshot.performedSets[0].reps], [6, 6, 6])
  render(2)
  weights.requests.at(-1).reject(new TypeError('network unavailable'))
  await tick()
  check('transient failure retains untouched and edited slots', [reps(3), reps(2)], ['6회', '11회'])
  window.dispatchEvent(new Event('online'))
  await until(() => weights.requests.length === 5, 'reconnect')
  await answer(weights.requests.at(-1), 9)
  check('recovery updates untouched slots and preserves completed and edited slots',
    [local.snapshot.performedSets[0].reps, reps(2), reps(3)], [6, '11회', '9회'])
  button('1세트 완료 취소').click()
  await until(() => document.querySelector('dialog[open]'), 'undo dialog')
  const confirmUndo = [...document.querySelectorAll('dialog[open] button')].find(b => b.textContent === '완료 취소 확인')
  confirmUndo.click()
  await until(() => reps(1), 'undo restoration')
  check('undo restores the confirmed input', reps(1), '6회')
  button('1세트 완료').click()
  await until(() => local.snapshot.performedSets.length === 1, 'recompletion')
  check('recompletion keeps restored reps', local.snapshot.performedSets[0].reps, 6)
  // End the generated rest through the same controller queue, then exercise the edited set.
  await controller.change(w => { delete w.rests[id] })
  await until(() => button('2세트 완료') && !button('2세트 완료').disabled, 'second set enabled')
  document.dispatchEvent(new Event('visibilitychange'))
  await controller.settled()
  check('visibility return preserves manual reps', reps(2), '11회')
  render(2, { ...bootstrap.settings, version: '1' })
  check('settings refresh preserves manual reps', reps(2), '11회')
  button('2세트 완료').click()
  await until(() => local.snapshot.performedSets.length === 2, 'manual completion')
  check('directly entered reps are durable', local.snapshot.performedSets[1].reps, 11)
  await controller.change(w => { delete w.rests[id] })
  await until(() => !button('3세트 완료').disabled, 'third set enabled')
  failWrite = true
  controller.draft(id, 3, { reps: '12' })
  await controller.settled()
  button('3세트 완료').click()
  await tick()
  await controller.settled()
  check('failed draft and retry cannot commit an older reference', [reps(3), local.snapshot.performedSets.length,
    controller.getSnapshot().unsavedDrafts], ['12회', 2, true])
  failWrite = false
  gate = Promise.withResolvers()
  controller.draft(id, 3, { reps: '13' })
  await until(() => reps(3) === '13회', 'optimistic draft')
  button('3세트 완료').click()
  controller.draft(id, 3, { reps: '14' })
  gate.resolve()
  gate = undefined
  await controller.settled()
  await tick()
  check('changed draft during the save queue stays editable for confirmation',
    [reps(3), local.drafts[id + ':3'].reps, local.snapshot.performedSets.length], ['14회', '14', 2])
  await controller.change((w, at) => {
    addWeight(w, OTHER, '추가 부하', undefined, { manufacturerId: null, loadType: 'BODYWEIGHT' })
    startExercise(w, w.currentExerciseId, at)
  })
  await until(() => weights.requests.length === 6, 'new exercise')
  check('a new combination starts without the old reference', reps(1), '8회')
  weights.requests.at(-1).answer(weightResponse(7, '2.500001'))
  await until(() => reps(1) === '7회', 'bodyweight reference')
  render(3)
  const working = document.querySelector('[data-swipe-current] [aria-label="2.500001 kg 초기값"]')
  check('working load remains visible while revalidating', working?.textContent, '2.500001')
  const bodyweightId = local.currentExerciseId
  button('1세트 완료').click()
  await tick()
  await controller.settled()
  const last = local.snapshot.performedSets.find(set => set.sessionExerciseId === bodyweightId)
  check('actual and additional weight retain reference precision', [last?.weightKg, last?.bodyweightLoad?.additionalWeightKg, last?.reps],
    ['2.500001', '2.500001', 7])

  await controller.change((w, at) => {
    addCardio(w, { standardExerciseId: OTHER, activityId: EXERCISE, kind: 'TREADMILL', name: '러닝',
      targetSeconds: 600, targetDistanceKm: null, inclinePercent: null, resistance: null, intensity: null })
    startExercise(w, w.currentExerciseId, at - 60000)
    reviewCardio(w, w.currentExerciseId, at)
  })
  await until(() => cardio.requests.length === 1, 'cardio query')
  const cardioResponse = (distanceKm, actualSpeedKmh, averageBpm) => ({ key }) =>
    ({ key, previous: { distanceKm, actualSpeedKmh, averageBpm } })
  const cardioFields = () => [button('실제 거리 수정')?.previousElementSibling.textContent,
    button('실제 평균 속도 (km/h)')?.textContent, button('평균 심박수 (BPM)')?.textContent]
  cardio.requests[0].answer(cardioResponse('2.5', '6', 140))
  await until(() => cardioFields()[2]?.includes('140'), 'cardio reference')
  const initial = ['2.5 km', '6.0 km/h', '140 BPM']
  check('cardio history supplies the initial candidates', cardioFields(), initial)
  render(4)
  check('cardio distance, speed and heart rate keep confirmed reference candidates',
    cardioFields(), initial)
  controller.cardioDraft(local.currentExerciseId, { bpm: '121', bpmConfirmed: true, incline: '0' })
  await controller.settled()
  cardio.requests.at(-1).answer(cardioResponse('4', '8', 150))
  await until(() => cardioFields()[0]?.includes('4.0'), 'updated cardio reference')
  check('changed cardio reference preserves manually confirmed heart rate and zero incline',
    [cardioFields()[2], button('실제 경사도 (%)')?.textContent], ['121 BPM', '0.0 %'])
  const confirmCardio = [...document.querySelectorAll('footer button')].find(b => b.textContent === '유산소 기록 확정')
  confirmCardio.click()
  await until(() => local.snapshot.cardioResults.length === 1, 'cardio completion')
  const actual = local.snapshot.cardioResults[0].result
  check('cardio saves time and manual fields, leaves candidates unconfirmed',
    [actual.activeMs, actual.distanceKm, actual.measurement.actualSpeedKmh, actual.averageBpm, actual.measurement.actualInclinePercent],
    [60000, null, null, 121, '0'])
  canEdit = false
  render(5)
  check('losing editor authorization aborts reads and blocks the local write',
    [weights.requests.at(-1).signal.aborted, await controller.change(w => { w.currentExerciseId = id })], [true, false])
  flushSync(() => root.render(null))
  await controller.settled()
  await store.close()
}

function Lookup({ api, owner, item, items = [item], revision, editor, invalid }) {
  const values = useRecentPerformance(api, owner, items, revision, invalid, editor)
  const value = values.get(item.key)
  return <output>{JSON.stringify([value?.status ?? 'idle', suggestedWeight(value)])}</output>
}
async function lookupCases() {
  const { requests, read } = pendingReads()
  const api = { recentPerformance: read }
  const invalidations = []
  const invalid = e => invalidations.push(e.code)
  const props = { owner: scope, item: { key: 'slot', standardExerciseId: EXERCISE, manufacturerId: null, loadType: 'PLATE', sourcePlacementId: null },
    revision: 0, editor: 'session-1:device-1:epoch-0', invalid }
  const render = patch => {
    Object.assign(props, patch)
    flushSync(() => root.render(<Lookup {...props} />))
  }
  const view = () => JSON.parse(document.querySelector('output').textContent)
  const ready = async (reps, kg) => {
    requests.at(-1).answer(weightResponse(reps, kg))
    await until(() => view()[0] === 'ready', 'ready lookup')
  }
  render({})
  check('disabled lookup is idle', view(), ['idle', ''])
  render({ api })
  check('first lookup has no usable weight', view(), ['pending', ''])
  await ready(null)
  check('normal no-record response enables initial zero', view(), ['ready', '0'])
  render({ revision: 1 })
  check('confirmed absence remains distinct from unknown', view(), ['pending', '0'])
  await ready(6, '12')
  for (const [name, patch] of [
    ['equipment', { item: { ...props.item, manufacturerId: OTHER } }],
    ['exercise', { item: { ...props.item, standardExerciseId: OTHER } }],
    ['account', { owner: { ...scope, userId: OTHER } }],
    ['generation', { owner: { ...scope, userId: OTHER, dataGeneration: '2' } }],
    ['session', { editor: 'session-2:device-1:epoch-0' }],
    ['writer epoch', { editor: 'session-2:device-1:epoch-1' }],
    ['device', { editor: 'session-2:device-2:epoch-1' }],
  ]) {
    render({ revision: props.revision + 1 })
    const old = requests.at(-1)
    render(patch)
    check('changed ' + name + ' drops prior data', [old.signal.aborted, ...view()], [true, 'pending', ''])
    await ready(6, '12')
    old.answer(weightResponse(8, '90'))
    await tick()
    check('late response after changing ' + name + ' stays discarded', view(), ['ready', '12'])
  }
  render({ revision: props.revision + 1 })
  const obsolete = requests.at(-1)
  render({ revision: props.revision + 1 })
  await ready(10, '0')
  obsolete.answer(weightResponse(7, '18'))
  await tick()
  check('out-of-order retry preserves the latest measured zero', view(), ['ready', '0'])
  for (const [code, status] of [['ACCESS_DENIED', 403], ['RESPONSE_INVALID', 200], ['DATA_GENERATION_MISMATCH', 409]]) {
    render({ revision: props.revision + 1 })
    requests.at(-1).reject(Object.assign(Error(code), { code, status }))
    await until(() => view()[0] === 'failed', code)
    check('invalidated reference is unavailable: ' + code, view(), ['failed', ''])
    render({ revision: props.revision + 1 })
    check('retry cannot resurrect invalid data: ' + code, view(), ['pending', ''])
    await ready(6, '12')
  }
  check('scope invalidation uses the existing handler', [...invalidations], ['DATA_GENERATION_MISMATCH'])
  render({ revision: props.revision + 1 })
  const prior = requests.at(-1)
  render({ api: undefined })
  prior.answer(weightResponse(6))
  render({ api })
  check('regaining edit access starts without the old reference', [prior.signal.aborted, ...view()], [true, 'pending', ''])
  await ready(6, '12')
  render({ revision: props.revision + 1 })
  await ready(null)
  check('a valid empty response replaces a previous record', view(), ['ready', '0'])
  const extra = Array.from({ length: 50 }, (_, i) => ({ ...props.item, key: String(i) }))
  render({ items: [props.item, ...extra] })
  check('unchanged row survives a changed batch', view(), ['pending', '0'])
  requests.at(-2).reject(new TypeError('network'))
  await until(() => view()[0] === 'failed', 'batch failure')
  requests.at(-1).reject(Object.assign(Error('invalid owner'), { code: 'OWNER_MISMATCH' }))
  await tick()
  check('later scope failure clears retained data across batches', [view(), invalidations.at(-1)], [['failed', ''], 'OWNER_MISMATCH'])
}
try {
  await workoutCases()
  await lookupCases()
} catch (error) {
  results.push({ name: 'fixture execution', error: error.stack + '\n' + document.body.innerText.slice(-400) })
}
await fetch('/result', { method: 'POST', body: JSON.stringify(results) })
