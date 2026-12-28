import React from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { LocalWorkoutScreen } from '../../src/features/workout-local/LocalWorkoutScreen.tsx'
import { LocalWorkoutController } from '../../src/features/workout-local/controller.ts'
import { addCardio, addWeight, applyLocalChange, completeSet, editDraft, startExercise, updateTargets } from '../../src/features/workout-local/model.ts'
import { WorkoutStore } from '../../src/features/workout-online/storage.ts'
import { acceptSnapshot, sealSnapshot } from '../../src/features/workout-local/sync-state.ts'
import { roundedDurationMs } from '../../src/components/duration.ts'
import { useRecentPerformance } from '../../src/features/workout-online/useRecentPerformance.ts'
import { suggestedWeight } from '../../src/features/workout-online/recent-performance.ts'
import { EquipmentFields } from '../../src/features/workout-online/EquipmentFields.tsx'
import { CardioSearch } from '../../src/features/workout-online/CardioSearch.tsx'
import { ExerciseSearch } from '../../src/features/workout-online/ExerciseSearch.tsx'
import { CardioPlanFields } from '../../src/features/workout-online/CardioPlanFields.tsx'
import { averageBpmEnabled } from '../../src/features/workout-online/average-bpm.ts'
import { AppUpdateView } from '../../src/pwa/AppUpdateBoundary.tsx'
import { CardioFocus } from '../../src/features/workout-flow/CardioFocus.tsx'
import { emptyCardio, selectCardio } from '../../src/features/workout-online/cardio-draft.ts'
import { cardioMeasurementDraft } from '../../src/features/workout-online/cardio-measurement.ts'
import { bootstrap, EXERCISE, OTHER, scope, session, SESSION_EXERCISE as id } from './workout-online-data.mjs'
import '../../src/index.css'
import '../../src/App.css'

const results = []
const tick = () => new Promise(resolve => setTimeout(resolve, 10))
async function until(check, label) {
  const end = performance.now() + 3000
  for (;;) {
    const result = check()
    if (result) return result
    if (performance.now() > end) throw Error('Timed out waiting for ' + label)
    await tick()
  }
}
const button = name => document.querySelector('[data-swipe-current] button[aria-label="' + name + '"]')
const reps = ordinal => button(ordinal + '세트 이번 반복 횟수')?.textContent
const check = (name, actual, expected) => results.push({ name, actual, expected })
const footerButton = text => [...document.querySelectorAll('footer button')].find(button => button.textContent === text)
const reviewVisible = () => [...document.querySelectorAll('h2')].some(heading => heading.textContent === '완료 기록 확인')
function trace(read) {
  const values = []
  let frame
  const sample = () => {
    const value = read()
    if (JSON.stringify(values.at(-1)) !== JSON.stringify(value)) values.push(value)
  }
  const observer = new MutationObserver(sample)
  observer.observe(document.querySelector('#root'), { childList: true, characterData: true, attributes: true, subtree: true })
  const tick = () => { sample(); frame = requestAnimationFrame(tick) }
  tick()
  return () => { observer.disconnect(); cancelAnimationFrame(frame); sample(); return values }
}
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

async function staleDetailCase() {
  const store = new WorkoutStore(indexedDB, () => crypto.randomUUID(), 'late-session-reply-fixture')
  try {
    const server = session({ version: '1' })
    await store.saveSession(scope, server)
    const original = await store.openLocal(server, authorized)
    const at = Date.parse(server.startedAt) + 1000
    const completed = applyLocalChange(original, w => {
      editDraft(w, id, 1, { weight: '25', reps: '8' })
      completeSet(w, id, 1, at)
    })
    await store.saveLocal(completed, original.editVersion, authorized)
    const sealed = applyLocalChange(completed, sealSnapshot, false)
    await store.saveSyncLocal(sealed, completed.editVersion, authorized)
    const accepted = applyLocalChange(sealed, w => acceptSnapshot(w, { ...scope, sessionId: server.id, writerEpoch: server.writerEpoch,
      acceptedLocalRevision: w.localRevision, version: '2', snapshotSavedAt: new Date(at).toISOString(), lastWorkoutSyncedAt: new Date(at).toISOString(),
      duplicate: false, approvalResults: [] }), false)
    await store.saveSyncLocal(accepted, sealed.editVersion, authorized)

    const closed = { ...server, status: 'AUTO_CLOSED', closedAt: new Date(at + 1000).toISOString() }
    const stale = await store.saveSession(scope, closed)
    check('a stale terminal detail cannot discard a workout with a newer durable ACK',
      [stale, (await store.readLocal(accepted)).snapshot.performedSets[0].id], [false, accepted.snapshot.performedSets[0].id])
    const fresh = await store.saveSession(scope, { ...closed, version: '3' })
    check('a confirmed terminal response still clears the editor and local copy', [fresh, await store.readLocal(accepted)], [true, null])
  } finally { await store.close() }
}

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
  await until(() => footerButton('준비운동 완료'), 'warmup')
  const weightFields = () => [document.querySelector('[data-swipe-current] [role="table"] [role="row"]:nth-child(2) [role="cell"]:nth-child(2)')?.textContent ?? null, reps(1) ?? null]
  const firstTrace = trace(weightFields)
  footerButton('준비운동 완료').click()
  await until(() => local.warmupCompleted, 'durable warmup')
  await until(() => footerButton('운동 시작하기'), 'first exercise with lookup still pending')
  check('cold first exercise allows input before the reference arrives',
    [!!footerButton('준비운동 완료'), reps(1), document.querySelector('footer').inert], [false, '8회', false])
  const warmupAt = local.warmupCompletedAt
  await answer(weights.requests[0], 6)
  await until(() => reps(1) === '6회', 'previous repetitions')
  check('first visible exercise uses the plan and refreshes the untouched repeats', firstTrace().at(-1), ['6회', '6회'])
  footerButton('운동 시작하기').click()
  await until(() => footerButton('1세트 완료'), 'first exercise started')
  check('reference publication preserves the durable warmup timestamp', local.warmupCompletedAt, warmupAt)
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
  await until(() => [...document.querySelectorAll('[role="status"], [role="alert"]')].some(node =>
    node.textContent.includes('입력값이 변경됐어요.')), 'changed input feedback')
  await controller.settled()
  check('changed draft during the save queue stays editable for confirmation',
    [reps(3), local.drafts[id + ':3'].reps, local.snapshot.performedSets.length], ['14회', '14', 2])
  await controller.change(w => {
    addWeight(w, OTHER, '추가 부하', undefined, { manufacturerId: null, loadType: 'BODYWEIGHT' })
    w.currentExerciseId = id
  })
  await until(() => weights.requests.length === 6, 'new exercise')
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  const next = await until(() => {
    const control = document.querySelector('[aria-label="운동 종목 이동"] button[aria-label="다음 운동 · 추가 부하"]')
    return control?.checkVisibility() && !control.disabled && !control.closest('[inert]') && control
  }, 'next exercise is actionable after the save queue settles')
  const moveTrace = trace(() => [document.querySelector('[data-swipe-current] h1')?.textContent, ...weightFields()])
  next.click()
  await until(() => local.currentExerciseId !== id, 'durable move')
  await until(() => document.querySelector('[data-swipe-current] h1')?.textContent.includes('추가 부하'), 'editable destination with pending lookup')
  check('a pending combination opens with its own plan', reps(1), '8회')
  weights.requests.at(-1).answer(weightResponse(7, '2.500001'))
  await until(() => reps(1) === '7회', 'bodyweight reference')
  const moved = moveTrace()
  check('the destination accepts late candidates for untouched fields', moved.at(-1).slice(1), ['7회', '7회'])
  footerButton('운동 시작하기').click()
  await until(() => footerButton('1세트 완료'), 'bodyweight started')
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
  })
  await until(() => cardio.requests.length === 1, 'cardio query')
  const cardioResponse = (distanceKm, actualSpeedKmh, averageBpm) => ({ key }) =>
    ({ key, previous: { distanceKm, actualSpeedKmh, averageBpm } })
  const cardioFields = () => [button('실제 거리 수정')?.previousElementSibling.textContent,
    button('실제 평균 속도 (km/h)')?.textContent,
    [...document.querySelectorAll('span')].find(label => label.textContent === '평균 심박수' && label.closest('[data-swipe-current]'))?.nextElementSibling.textContent]
  const later = '정식 버전에서 제공'
  const cardioTrace = trace(() => reviewVisible() ? cardioFields() : null)
  footerButton('유산소 완료').click()
  await until(() => local.timers[local.currentExerciseId]?.reviewing, 'durable cardio stop')
  const cardioId = local.currentExerciseId
  const measured = structuredClone(local.timers[cardioId])
  await until(reviewVisible, 'editable cardio review before history')
  check('pending cardio lookup opens the review with measured time and optional values blank',
    [cardioFields(), document.querySelector('footer').inert], [['— km', '— km/h', later], false])
  cardio.requests[0].answer(cardioResponse('2.5', '6', 140))
  await tick()
  check('late history leaves the open cardio review alone', cardioTrace(), [null, ['— km', '— km/h', later]])
  await controller.change(w => { w.timers[cardioId].reviewing = false })
  await until(() => !!footerButton('유산소 완료'), 'cardio review cancelled')
  footerButton('유산소 완료').click()
  await until(() => cardioFields()[0]?.includes('2.5'), 'cardio reference')
  const initial = ['2.5 km', '6.0 km/h', later]
  check('opening a new review uses the available history without adding to measured time', local.timers[cardioId], { ...measured, reviewing: false })
  render(4)
  check('cardio distance and speed keep the published candidates while heart rate stays disabled',
    cardioFields(), initial)
  controller.cardioDraft(cardioId, { incline: '0' })
  await controller.settled()
  cardio.requests.at(-1).answer(cardioResponse('4', '8', 150))
  await tick()
  check('late cardio reference leaves the open candidates and confirmed fields intact',
    [cardioFields(), button('실제 경사도 (%)')?.textContent], [['2.5 km', '6.0 km/h', later], '0.0 %'])
  const cancelReview = [...document.querySelectorAll('[data-swipe-current] button')].find(button => button.textContent === '완료 취소 · 일시정지로 돌아가기')
  cancelReview.click()
  await until(() => !reviewVisible() && !!footerButton('유산소 완료'), 'cancel completed review')
  footerButton('유산소 완료').click()
  await until(() => cardioFields()[0]?.includes('4.0'), 'review with latest reference')
  check('confirming again uses the latest valid candidates and keeps heart rate empty', cardioFields(), ['4.0 km', '8.0 km/h', later])
  footerButton('유산소 기록 확정').click()
  await until(() => local.snapshot.cardioResults.length === 1, 'cardio completion')
  const actual = local.snapshot.cardioResults[0].result
  const completed = structuredClone(local)
  sealSnapshot(completed)
  check('cardio saves time and manual fields, leaves candidates unconfirmed',
    [actual.activeMs, actual.distanceKm, actual.measurement.actualSpeedKmh, actual.averageBpm, actual.measurement.actualInclinePercent],
    [Number(roundedDurationMs(measured.accumulatedMs)) * 1000, null, null, null, '0'])
  check('the outgoing snapshot uses the same completed cardio values',
    JSON.parse(completed.pendingSnapshot.requestJson).snapshot.cardioResults[0].result, actual)
  for (const [caseName, finishRead, expected] of [
    ['partial cardio record', request => request.answer(cardioResponse(null, null, 148)), ['— km', '— km/h', later]],
    ['no cardio record', request => request.answer(({ key }) => ({ key, previous: null })), ['— km', '— km/h', later]],
    ['failed cardio lookup', request => request.reject(Object.assign(Error('unavailable'), { status: 503 })), ['— km', '— km/h', later]],
  ]) {
    const requestIndex = cardio.requests.length
    await controller.change((w, at) => {
      addCardio(w, { ...w.snapshot.appliedPlan.cardioActivities[0].plan, name: caseName })
      startExercise(w, w.currentExerciseId, at - 3000)
    })
    await until(() => cardio.requests.length > requestIndex && !!footerButton('유산소 완료'), caseName)
    const nextId = local.currentExerciseId
    const transitions = trace(() => reviewVisible() ? cardioFields() : null)
    finishRead(cardio.requests.at(-1))
    await tick()
    footerButton('유산소 완료').click()
    await until(() => local.timers[nextId]?.reviewing, caseName + ' durable timer stop')
    await until(reviewVisible, caseName + ' review ready')
    await tick()
    const visibleValues = transitions().filter(values => values?.some(value => value != null))
    check(caseName + ' has no temporary values', visibleValues, [expected])
    check(caseName + ' allows explicit entry without an automatic toast',
      document.body.textContent.includes('이전 유산소 기록을 확인하지 못했어요'), false)
    const cancel = [...document.querySelectorAll('[data-swipe-current] button')].find(button => button.textContent === '완료 취소 · 일시정지로 돌아가기')
    cancel.click()
    await until(() => !reviewVisible(), 'cancel ' + caseName)
  }
  const weightFallback = async (name, finishRead) => {
    const requestIndex = weights.requests.length
    await controller.change(w => { addWeight(w, EXERCISE, name) })
    await until(() => weights.requests.length > requestIndex, name)
    const frames = trace(() => document.querySelector('[data-swipe-current] h1')?.textContent.includes(name) ? weightFields() : null)
    await tick()
    finishRead(weights.requests.at(-1))
    await until(() => reps(1) === '8회' && document.querySelector('[data-swipe-current] h1')?.textContent.includes(name), name + ' midpoint')
    await tick()
    check(name + ' keeps the midpoint on lookup settlement', frames().at(-1), ['—', '8회'])
    check(name + ' does not treat a failure as a verified zero',
      [document.querySelector('[aria-label="진행 중량 미입력"]')?.textContent ?? null,
        document.body.textContent.includes('이전 운동 기록을 확인하지 못했어요')], ['—', false])
  }
  await weightFallback('조회 실패 웨이트', request => request.reject(Object.assign(Error('unavailable'), { status: 503 })))
  await weightFallback('이전 기록 없는 웨이트', request => request.answer(weightResponse(null)))
  const finalSetId = local.currentExerciseId
  await controller.change((w, at) => {
    updateTargets(w, finalSetId, 1, 6, 10)
    startExercise(w, finalSetId, at)
    addWeight(w, EXERCISE, '자동 이동 대상')
    w.currentExerciseId = finalSetId
  })
  const previousRequests = weights.requests.length
  await until(() => !!footerButton('1세트 완료'), 'the final set is ready')
  footerButton('1세트 완료').click()
  await until(() => local.currentExerciseId !== finalSetId, 'durable automatic move')
  const savedFinal = local.snapshot.performedSets.find(set => set.sessionExerciseId === finalSetId)
  await until(() => document.querySelector('[data-swipe-current] h1')?.textContent.includes('자동 이동 대상'), 'automatic move without history')
  check('automatic move opens the destination while the completed set is already durable', savedFinal.reps, 8)
  weights.requests.at(-1).answer(weightResponse(5, '25'))
  await until(() => reps(1) === '5회', 'automatic destination reference')
  check('the ready destination preserves the completed set exactly once', [
    document.querySelector('[data-swipe-current] h1').textContent.includes('자동 이동 대상'),
    local.snapshot.performedSets.filter(set => set.id === savedFinal.id).length, local.rests[finalSetId] ?? null,
    weights.requests.length,
  ], [true, 1, null, previousRequests])
  canEdit = false
  render(5)
  check('losing editor authorization aborts reads and blocks the local write',
    [weights.requests.at(-1).signal.aborted, await controller.change(w => { w.currentExerciseId = id })], [true, false])
  flushSync(() => root.render(null))
  await controller.settled()
  await store.close()
}

function Lookup({ api, owner, item, items = [item], revision, retryRevision, editor, invalid, independentBatches }) {
  const values = useRecentPerformance(api, owner, items, revision, invalid, editor, { independentBatches, retryRevision })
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
  const settled = requests.length
  render({ retryRevision: 1 })
  await tick()
  check('saving the open workout keeps a confirmed reference without another read', [requests.length, ...view()], [settled, 'ready', '12'])
  render({ revision: props.revision + 1 })
  requests.at(-1).reject(new TypeError('network unavailable'))
  await until(() => view()[0] === 'failed', 'transient lookup failure')
  render({ retryRevision: 2 })
  await until(() => requests.length === settled + 2, 'retry after a saved set')
  await ready(6, '12')
  check('a saved set repeats a failed reference once', [requests.length, ...view()], [settled + 2, 'ready', '12'])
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
  render({ independentBatches: true, revision: props.revision + 1 })
  const waitingBatch = requests.at(-2)
  requests.at(-1).answer(weightResponse(8, '17'))
  await until(() => view()[0] === 'ready', 'focused batch before unrelated batch')
  check('the workout can use its batch while an unrelated batch is pending', view(), ['ready', '17'])
  waitingBatch.reject(Object.assign(Error('invalid owner'), { code: 'OWNER_MISMATCH' }))
  await until(() => view()[0] === 'failed', 'invalidates all batches')
  check('a later permission failure clears an already published batch', view(), ['failed', ''])
}
async function assistanceCases() {
  const server = session({ loadSemanticsByExercise: { [id]: 'ASSISTANCE' } })
  server.initialPlan.weightExercises[0].loadType = 'STACK'
  server.snapshot.state.appliedPlan.weightExercises[0].loadType = 'STACK'
  const store = new WorkoutStore(indexedDB, () => crypto.randomUUID(), 'assistance-workout-fixture')
  await store.saveSession(scope, server)
  const local = await store.openLocal(server, authorized)
  check('assistance can be restored from IndexedDB without catalog data',
    [(await store.readLocal(local)).loadSemanticsByExercise[id], local.weights[id].value], ['ASSISTANCE', '999.999999'])
  const label = '부하 방식 · 선택'
  const show = (loadSemantics, loadType) => flushSync(() => root.render(<EquipmentFields
    value={{ loadType, manufacturerId: null }} manufacturers={[]} loadSemantics={loadSemantics} onChange={() => {}} />))
  const options = async () => {
    const trigger = await until(() => [...document.querySelectorAll('button')].find(b =>
      b.getAttribute('aria-label')?.includes(label) || b.getAttribute('aria-labelledby')?.split(' ').some(id =>
        document.getElementById(id)?.textContent?.includes(label))), 'load dropdown')
    trigger.click()
    const list = await until(() => document.querySelector('[role=listbox][aria-label="' + label + '"]'), 'load options')
    return [...list.querySelectorAll('[role=option]')].map(o => [o.dataset.value, o.getAttribute('aria-selected')])
  }
  show('ASSISTANCE', 'STACK')
  check('assistance uses the existing dropdown with only stack selected', await options(), [['STACK', 'true']])
  flushSync(() => root.render(null))
  show('RESISTANCE', null)
  check('resistance keeps the full original load options', (await options()).map(([key]) => key).sort(),
    ['', 'BODYWEIGHT', 'DUMBBELL', 'PLATE', 'STACK'])
}
async function stairsCases() {
  const badge = new URL('../../docs/product/assets/exercise-icons/stairs.png', import.meta.url).href
  const activityId = 'ca000000-0000-4000-8000-000000000009'
  const activities = ['계단 오르기', '스텝밀'].map(name =>
    ({ id: crypto.randomUUID(), activityId, name, kind: 'STAIRS', category: 'WALKING', aliases: [] }))
  activities.unshift({ id: crypto.randomUUID(), activityId: OTHER, name: '실내 달리기', kind: 'TREADMILL', category: 'RUNNING', aliases: [] })
  let selected
  flushSync(() => root.render(<CardioSearch activities={activities} onSelect={value => { selected = value }} />))
  const walk = await until(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '걷기'), 'walking filter')
  walk.click()
  const selector = '[aria-label="표준 유산소 목록"] li'
  const stairsRows = await until(() => {
    const rows = [...document.querySelectorAll(selector)]
    return rows.length === 2 && rows.every(row => row.querySelector('img')?.naturalWidth === 128) && rows
  }, 'both stairs icons')
  check('both walking choices share the same 32px stair badge',
    [stairsRows.some(row => row.textContent.includes('계단 오르기')), stairsRows.some(row => row.textContent.includes('스텝밀')),
      stairsRows.every(row => row.querySelector('img').src === badge && row.querySelector('img').width === 32)],
    [true, true, true])
  stairsRows.find(row => row.textContent.includes('스텝밀')).querySelector('button').click()
  check('selecting stepmill preserves the dedicated standard identity and shared stairs activity',
    [selected.name, selected.activityId, selected.kind], ['스텝밀', activityId, 'STAIRS'])
  const catalog = activities.slice(1).map(row => ({ ...row, exerciseType: 'CARDIO', cardioKind: row.kind }))
  flushSync(() => root.render(<ExerciseSearch exercises={catalog} defaultOpen onSelect={() => {}} />))
  const catalogBadges = await until(() => {
    const images = [...document.querySelectorAll('[aria-label="표준 운동 목록"] li img')]
    return images.length === 2 && images.every(img => img.naturalWidth === 128) && images
  }, 'both catalog icons')
  check('the settings catalog uses the stair badge without changing the cardio group',
    catalogBadges.every(img => img.src === badge && img.width === 32), true)
  const draft = { ...selectCardio(emptyCardio(), selected), seconds: '60', heartRateBpm: { min: '120', max: '' } }
  flushSync(() => root.render(<CardioPlanFields value={draft} onChange={() => {}} />))
  check('stairs goals show time with the current target heart rate policy',
    ['목표 시간', '심박수', '목표 거리', '목표 경사도', '목표 케이던스'].map(label => document.querySelector('#root').textContent.includes(label)),
    [true, false, false, false, false])
  const plan = { kind: 'STAIRS', name: selected.name, targetSeconds: 60, targetDistanceKm: null, intensity: null, inclinePercent: null, resistance: null }
  const result = { activeMs: 60000, timerMs: 60000, corrected: false, distanceKm: null, averageBpm: 141 }
  flushSync(() => root.render(<CardioFocus activeMs={60000} navigation={null} editing={false} editTools={null}
    onEdit={() => {}} onDraft={() => {}} onCancelReview={() => {}} onUndo={() => {}}
    cardio={{ id, plan, draft: { ...cardioMeasurementDraft(result), correctedSeconds: null }, phase: 'completed', result }} />))
  const metrics = document.querySelector('[aria-label="실제 완료 기록"]')
  check('stairs record displays actual time and hides obsolete heart rate',
    [...metrics.querySelectorAll('dt')].map(field => field.textContent), ['실제 활동 시간'])
}
async function cardioGoalHelpCase() {
  const draft = { ...emptyCardio(), kind: 'TREADMILL', seconds: '60', cadence: { min: '150', max: '' } }
  const rootNode = document.querySelector('#root')
  flushSync(() => root.render(<CardioPlanFields value={draft} onChange={() => {}} />))
  check('cadence precedes the disabled target heart rate',
    rootNode.textContent.indexOf('목표 케이던스') < rootNode.textContent.indexOf('목표 심박수'), true)
  const help = rootNode.querySelector('button[aria-label="목표 심박수 도움말"]')
  if (averageBpmEnabled) {
    check('the privacy message is absent when average BPM is enabled', help === null, true)
    return
  }
  help.click()
  const popover = await until(() => document.getElementById(help.getAttribute('aria-controls')), 'target heart rate help')
  const { left, right, top, bottom } = popover.getBoundingClientRect()
  const title = help.getBoundingClientRect()
  const row = help.parentElement.closest('div').getBoundingClientRect()
  check('the shared help opens with the privacy message inside the mobile viewport',
    [popover.textContent.trim(), left >= 0 && right <= innerWidth],
    ['정식 버전 출시 전까지는 개인정보 보호를 위해 심박수 관련 기능을 비활성화하고 있어요.', true])
  check('heart rate help opens below the title inside the same row',
    [top >= title.bottom - 1, bottom <= row.bottom + 1], [true, true])
  help.click()
  await until(() => !document.getElementById(help.getAttribute('aria-controls')), 'closed help')
  check('closing help restores the original goal fields', help.getAttribute('aria-expanded'), 'false')
}
function updateWindowNoticeCase() {
  const policy = { latestVersion: '0.15.23', minimumSupportedVersion: '0.13.0' }
  for (const [kind, issue, completed, total] of [
    ['current', undefined, 2, 2], ['optional', undefined, 1, 2],
    ['required', 'cooperation-blocked', 0, 1], ['required', 'activation', 0, 2],
  ]) {
    const state = { kind, policy, issue, version: issue ? 'failed' : 'current', applying: false,
      prompt: kind === 'optional', cooperationProgress: { completed, total } }
    flushSync(() => root.render(<AppUpdateView key={kind + issue} currentVersion="0.15.22" state={state} onApply={() => {}}>
      <span>실행 화면</span>
    </AppUpdateView>))
    const text = document.querySelector('#root').textContent
    check(`update diagnostic is absent for ${kind} ${completed}/${total}`,
      /개 창 중|개에서 업데이트를 확인했어요|나머지 창에서 앱 버전을 확인/.test(text), false)
    if (kind === 'required') check(`required action remains for ${issue}`,
      text.includes('업데이트가 필요해요.') && text.includes('업데이트 다시 시도'), true)
  }
  flushSync(() => root.render(null))
}
try {
  if (!averageBpmEnabled && !new URLSearchParams(location.search).has('goals-only')) {
    await staleDetailCase()
    await workoutCases()
    await lookupCases()
    await assistanceCases()
    await stairsCases()
    updateWindowNoticeCase()
  }
  await cardioGoalHelpCase()
} catch (error) {
  results.push({ name: 'fixture execution', error: error.stack + '\n' + document.body.innerText.slice(-400) })
}
await fetch('/result', { method: 'POST', body: JSON.stringify(results) })
