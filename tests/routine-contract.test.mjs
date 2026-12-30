import assert from 'node:assert/strict'
import {test} from 'node:test'
import {cardioPlan,draftCardio,emptyCardio,parseCardioPlan,selectCardio} from '../src/features/workout-online/cardio-draft.ts'
import { adjustApproval } from '../src/features/workout-online/approval-weight.ts'
import { weightDraft } from '../src/features/workout-online/validation.ts'
import { changeWeightCombination, newWeights, savedWeightDraft, updatedWeights } from '../src/features/workout-online/routine-weights.ts'
import { searchExercises } from '../src/features/workout-online/catalog.ts'
import { cardioCategory } from '../src/features/workout-online/catalog-label.ts'
import {routineMatches} from '../src/features/workout-online/routine-match.ts'
import { copyName, copyRequest, copyRoutine, placeCopies } from '../src/features/workout-online/routine-copy.ts'
import {newestRoutines} from '../src/features/workout-online/routine-order.ts'
import {routine,session,bootstrap} from './fixtures/workout-online-data.mjs'
import * as model from '../src/features/workout-local/model.ts'

test('weight steps keep six decimal places and cannot confirm past the maximum', () => {
  assert.equal(weightDraft(adjustApproval('997.123456', 1, '2.5')), '999.623456')
  assert.equal(weightDraft(adjustApproval('0.1', -1, '1')), '0')
  assert.throws(() => weightDraft(adjustApproval('999', 1, '2.5')))
})
test('routine weight payloads preserve fixed placement modes and reject oversized plans', () => {
  const original = routine.weightPlacements[0]
  const draft = { ...original, setCount: '100', minReps: '1', maxReps: '999', approve: false, nextWeightKg: original.approvedWeightKg }
  assert.equal(updatedWeights([draft])[0].mode, 'EXISTING')
  assert.equal(updatedWeights([{ ...draft, restore: true }])[0].mode, 'RESTORE')
  const replacement = { ...draft, id: crypto.randomUUID(), approvedWeightKg: null, initialWeightKg: '999.999999', loadType: 'BODYWEIGHT' }
  assert.deepEqual(updatedWeights([replacement])[0], { mode: 'NEW', ...newWeights([replacement])[0] })
  for (const patch of [{ setCount: '101' }, { maxReps: '1000' }, { minReps: '0' }, { initialWeightKg: '1000.000001' }]) {
    assert.throws(() => newWeights([{ ...replacement, ...patch }]))
  }
})

test('a weight combination round trip restores only the original row and keeps target edits', () => {
  const placement = { ...routine.weightPlacements[0], manufacturerId: null, loadType: null, approvedWeightKg: '85.125001' }
  const original = savedWeightDraft(placement)
  const temporary = changeWeightCombination(original, { ...original, loadType: 'STACK' }, 'new-1')
  assert.equal(temporary.id, 'new-1')
  assert.equal(temporary.approvedWeightKg, null)
  assert.deepEqual(changeWeightCombination(temporary, original, 'unused'), original)

  const edited = { ...temporary, setCount: '4', initialWeightKg: '35' }
  const otherExercise = { ...original, standardExerciseId: 'other', exerciseName: 'Other', loadType: null }
  const changedExercise = changeWeightCombination(edited, otherExercise, 'new-2')
  assert.equal(changedExercise.id, 'new-2')
  assert.equal(changedExercise.initialWeightKg, '')
  const restored = changeWeightCombination(changedExercise, original, 'unused')
  assert.deepEqual(restored, { ...original, setCount: '4' })
  assert.deepEqual(updatedWeights([restored]), [{ mode: 'EXISTING', id: original.id, manufacturerId: null, loadType: null,
    setCount: 4, minReps: placement.minReps, maxReps: placement.maxReps }])
})

test('weight replacement keeps explicit RESTORE intent but cannot revive a placement from a previous save', () => {
  const placement = { ...routine.weightPlacements[0], manufacturerId: 'maker', loadType: 'PLATE', approvedWeightKg: '85.125001' }
  const restored = { ...savedWeightDraft(placement, true), approve: true, nextWeightKg: '86.125001' }
  const other = { ...restored, manufacturerId: null }
  const draft = changeWeightCombination(restored, other, 'new-1')
  assert.equal(draft.restore, undefined)
  assert.equal(draft.approve, false)
  const roundTrip = changeWeightCombination(draft, placement, 'unused')
  assert.deepEqual(roundTrip, restored)
  assert.equal(updatedWeights([roundTrip])[0].mode, 'RESTORE')

  const savedReplacement = savedWeightDraft({ ...placement, id: draft.id, manufacturerId: null, initialWeightKg: '25', approvedWeightKg: '25' })
  const reselected = changeWeightCombination(savedReplacement, placement, 'new-2')
  const [payload] = updatedWeights([{ ...reselected, initialWeightKg: '30' }])
  assert.equal(payload.mode, 'NEW')
  assert.equal(payload.id, 'new-2')
  assert.equal(payload.initialWeightKg, '30')
})
test('shared cardio draft preserves the existing plan and exact seconds without catalog inference',()=>{const p={kind:'TREADMILL',name:'과거 러닝',targetSeconds:61,targetDistanceKm:null,intensity:null,inclinePercent:null,resistance:null};assert.deepEqual(cardioPlan(draftCardio(p)),p);assert.equal(Object.hasOwn(cardioPlan(draftCardio(p)),'activityId'),false);const q=cardioPlan({...emptyCardio(),kind:'BIKE',name:'실내 자전거',activityId:'ca000000-0000-4000-8000-000000000007',seconds:'150',resistance:'1.5',incline:'9'});assert.equal(q.targetSeconds,150);assert.equal(q.inclinePercent,null);assert.equal(q.resistance,'1.5');assert.equal(typeof model.addCardio,'function')})
test('fixed creation confirmation rejects another composition with the same UUID',()=>{assert.equal(routineMatches(routine,{name:routine.name,weightPlacements:[],cardioPlacements:[]}),false)})

test('newest creation ordering preserves microseconds, whole-second timestamps and stable ties',()=>{const r=(id,createdAt)=>({id,createdAt,name:'routine',version:'9'});assert.deepEqual(newestRoutines([r('a','2026-11-06T00:00:00Z'),r('b','2026-11-06T00:00:00.000001Z'),r('c','2026-11-06T00:00:00.000001Z')]).map(r=>r.id),['c','b','a'])})
test('classified shared cardio input reuses session add/update interfaces without modifying the sealed plan or frozen request',()=>{const w=model.createLocalWorkout(session(),bootstrap.settings),initial=structuredClone(w.initialPlan);const fixed={request:{unchanged:true},requestJson:'fixed-byte-payload',localOnlyIds:[]};w.pendingSnapshot=structuredClone(fixed);const plan=cardioPlan({...emptyCardio(),kind:'BIKE',name:'실내 자전거',activityId:'ca000000-0000-4000-8000-000000000007',seconds:'150',resistance:'1.5'});const id='d0000000-0000-4000-8000-000000000001';model.addCardio(w,plan,()=>id);model.updateCardioPlan(w,id,{...plan,targetSeconds:180});assert.equal(w.snapshot.appliedPlan.cardioActivities[0].plan.activityId,plan.activityId);assert.equal(w.snapshot.appliedPlan.cardioActivities[0].plan.targetSeconds,180);assert.deepEqual(w.initialPlan,initial);assert.deepEqual(w.pendingSnapshot,fixed)})
test('standard cardio filtering uses catalog metadata and composes with shared alias search', () => {
  const activities = [
    { id: 'runner', name: '야외 달리기', aliases: ['러닝'], kind: 'OUTDOOR', category: 'RUNNING' },
    { id: 'walker', name: '실내 걷기', aliases: ['러닝머신 걷기'], kind: 'TREADMILL', category: 'WALKING' },
    { id: 'stairs', name: '계단 오르기', aliases: ['stairs'], kind: 'STAIRS', category: 'WALKING' },
    { id: 'stepmill', name: '스텝밀', aliases: ['stair mill'], kind: 'STAIRS', category: 'WALKING' },
    { id: 'other', name: '기타 유산소', aliases: [], kind: 'OTHER', category: 'WALKING' },
  ]
  assert.deepEqual(searchExercises(activities, '러 닝').map(a => a.id), ['runner', 'walker'])
  assert.deepEqual(searchExercises(activities.filter(a => cardioCategory(a) === 'RUNNING'), '러닝').map(a => a.id), ['runner'])
  assert.deepEqual(activities.filter(a => cardioCategory(a) === 'WALKING').map(a => a.id), ['walker', 'stairs', 'stepmill'])
  assert.deepEqual(activities.filter(a => cardioCategory(a) === 'OTHER').map(a => a.id), ['other'])
  const activityId = 'ca000000-0000-4000-8000-000000000009'
  for (const a of activities.filter(a => a.kind === 'STAIRS')) {
    const selected = selectCardio(emptyCardio(), { ...a, activityId })
    const plan = cardioPlan({ ...selected, seconds: '60', distance: '1', intensity: '3', incline: '7', resistance: '2',
      heartRateBpm: { min: '120', max: '' }, cadence: { min: '90', max: '' } })
    assert.deepEqual(plan, { kind: 'STAIRS', name: a.name, activityId, standardExerciseId: a.id, targetSeconds: 60,
      targetDistanceKm: null, intensity: null, inclinePercent: null, resistance: null })
  }
})

test('optional goals stay blank in drafts and the current write contract rejects missing time', () => {
  const treadmill = { id: 'runner', activityId: 'activity', kind: 'TREADMILL', name: '트레드밀 달리기' }
  const empty = selectCardio(emptyCardio(), treadmill)
  assert.equal(empty.seconds, '')
  assert.equal(parseCardioPlan(empty).targetSeconds, null)
  assert.equal(parseCardioPlan(empty).targetDistanceKm, null)
  assert.equal(parseCardioPlan({ ...empty, distance: '5' }).targetDistanceKm, '5')
  assert.equal(parseCardioPlan({ ...empty, intensity: '8' }).targetDistanceKm, null)
  assert.throws(() => cardioPlan(empty), /유산소 목표 시간을 입력해 주세요/)
  assert.throws(() => parseCardioPlan({ ...empty, seconds: '0' }))
  assert.throws(() => parseCardioPlan({ ...empty, seconds: '-3' }))
  assert.throws(() => parseCardioPlan({ ...empty, seconds: '1.5' }))
  assert.throws(() => parseCardioPlan({ ...empty, seconds: '86401' }))
  assert.equal(cardioPlan({ ...empty, seconds: '86400' }).targetSeconds, 86400)
  assert.throws(() => parseCardioPlan({ ...empty, distance: 'NaN' }))
  assert.equal(cardioPlan({ ...empty, seconds: '61' }).targetSeconds, 61)
  assert.equal(cardioPlan({ ...empty, seconds: '2400' }).targetDistanceKm, null)
  assert.equal(parseCardioPlan({ ...draftCardio(cardioPlan({ ...empty, seconds: '60' })), seconds: '' }).targetSeconds, null)
  const bike = selectCardio({ ...empty, seconds: '2400', distance: '5', incline: '4', intensityMode: 'PACE', intensity: '6' },
    { id: 'bike', activityId: 'bike-activity', kind: 'BIKE', name: '실내 사이클' })
  assert.equal(bike.seconds, '2400')
  assert.equal(bike.distance, '5')
  assert.equal(bike.incline, '')
  assert.equal(bike.intensity, '6')
  assert.equal(bike.intensityMode, 'PACE')
})

test('ACTIVE replacement gets a new registered ID in place and protects measured or original plans', () => {
  const workout = model.createLocalWorkout(session(), bootstrap.settings)
  const original = structuredClone(workout.initialPlan)
  const run = { ...cardioPlan({ ...emptyCardio(), name: '달리기', kind: 'OUTDOOR', seconds: '2400' }),
    standardExerciseId: crypto.randomUUID(), activityId: crypto.randomUUID() }
  const bike = { ...run, name: '사이클', kind: 'BIKE', standardExerciseId: crypto.randomUUID(), activityId: crypto.randomUUID() }
  model.addCardio(workout, run)
  const first = workout.currentExerciseId
  model.addCardio(workout, run)
  const second = workout.currentExerciseId
  model.replaceCardio(workout, first, bike)
  const next = workout.currentExerciseId
  assert.notEqual(next, first)
  assert.deepEqual(workout.snapshot.appliedPlan.cardioActivities.map(row => row.sessionActivityId), [next, second])
  assert.equal(workout.snapshot.sessionExercises.find(row => row.id === next).standardExerciseId, bike.standardExerciseId)
  assert.equal(workout.snapshot.sessionExercises.find(row => row.id === first).standardExerciseId, run.standardExerciseId)
  assert.deepEqual(workout.initialPlan, original)
  const at = Date.parse(workout.startedAt) + 1000
  model.timerAction(workout, next, 'start', at)
  model.timerAction(workout, next, 'pause', at + 500)
  assert.throws(() => model.replaceCardio(workout, next, run), /측정 시작 전/)
  assert.throws(() => model.updateCardioPlan(workout, next, run), /종목 교체/)
  assert.equal(workout.timers[next].accumulatedMs, 500)
})

test('a routine copy starts at the approved weights and leaves out what can no longer be added', () => {
  const [placement] = routine.weightPlacements, exercises = bootstrap.exercises
  const run = { id: 'run', activityId: 'treadmill', kind: 'TREADMILL', name: '러닝머신', category: 'RUNNING', aliases: [] }
  const plan = { ...cardioPlan({ ...emptyCardio(), standardExerciseId: 'run', activityId: 'treadmill', kind: 'TREADMILL', name: '옛 러닝머신', seconds: '600', distance: '3' }) }
  const source = { ...routine, name: '가슴 A', tag: 'PUSH',
    weightPlacements: [
      { ...placement, id: 'kept', manufacturerId: null, initialWeightKg: '40', approvedWeightKg: '62.5', deletedAt: null },
      { ...placement, id: 'deleted', deletedAt: '2026-12-01T00:00:00Z' },
      { ...placement, id: 'closed', standardExerciseId: 'closed', deletedAt: null },
      { ...placement, id: 'maker', manufacturerId: 'closed-maker', deletedAt: null },
    ],
    cardioPlacements: [{ id: 'c1', plan, deletedAt: null }, { id: 'c2', plan: { ...plan, standardExerciseId: 'closed' }, deletedAt: null }] }
  let next = 0
  const newId = () => 'new-' + ++next, options = { names: ['가슴 A'], exercises, manufacturers: [], newId }
  const copy = copyRoutine(source, { ...options, activities: [run] })
  assert.equal(copy.omitted, 3)
  const body = copyRequest(copy, '1', newId)
  assert.deepEqual([body.name, body.tag, body.weightPlacements.length, body.cardioPlacements.length], ['가슴 A 복사본', 'PUSH', 1, 1])
  assert.deepEqual([body.weightPlacements[0].initialWeightKg, body.weightPlacements[0].setCount], ['62.5', placement.setCount])
  assert.deepEqual([body.cardioPlacements[0].plan.name, body.cardioPlacements[0].plan.targetDistanceKm], ['러닝머신', '3'])
  const ids = [body.id, ...body.weightPlacements.map(p => p.id), ...body.cardioPlacements.map(p => p.id)]
  assert.ok(new Set(ids).size === ids.length && ids.every(id => id.startsWith('new-')))
  assert.equal(copyRoutine(source, { ...options, activities: null }).cardio.length, 2, 'unknown cardio choices are left to the server')
})

test('copy names count up from the original name', () => {
  assert.equal(copyName('가슴 A', []), '가슴 A 복사본')
  assert.equal(copyName('가슴 A', ['가슴 A 복사본']), '가슴 A 복사본 2')
  assert.equal(copyName('가슴 A 복사본', ['가슴 A 복사본', '가슴 A 복사본 2']), '가슴 A 복사본 3')
})

test('placed copies follow their original even when a filter hides them', () => {
  const all = ['c', 'b', 'a', 'x'].map(id => ({ id }))
  const placed = (shown, copies) => placeCopies(shown.map(id => ({ id })), all, copies).map(item => item.id).join('')
  assert.equal(placed(['c', 'b', 'a', 'x'], [{ id: 'b', after: 'a' }]), 'cabx')
  assert.equal(placed(['a', 'x'], [{ id: 'b', after: 'a' }, { id: 'c', after: 'a' }]), 'acbx')
  assert.equal(placed(['x'], [{ id: 'b', after: 'a' }]), 'x')
  assert.equal(placed(['a', 'x'], [{ id: 'unsaved', after: 'a' }]), 'ax')
})
