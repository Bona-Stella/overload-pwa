import assert from 'node:assert/strict'
import { test } from 'node:test'
import { actualCardioMeasurement, calculatedDistance, calculatedSpeed, cardioMeasurementDraft, cardioMotionValue, editCardioSpeed, estimatedCardioDistance, projectCardioCorrection, projectCardioResult, distanceSourceLabel } from '../src/features/workout-online/cardio-measurement.ts'
import * as m from '../src/features/workout-local/model.ts'
import * as sync from '../src/features/workout-local/sync-state.ts'
import { localWorkout } from '../src/features/workout-local/validation.ts'
import { session, bootstrap } from './fixtures/workout-online-data.mjs'
const at=Date.parse('2026-10-31T14:55:00.000Z')
const plan={kind:'TREADMILL',name:'actual run',targetSeconds:1800,targetDistanceKm:null,intensity:{mode:'SPEED',value:'20'},inclinePercent:null,resistance:null}
const local=()=>m.applyLocalChange(m.createLocalWorkout(session(),bootstrap.settings),w=>m.addCardio(w,plan))
const complete=(speed='',distance='')=>{
  let w=local(),id=w.currentExerciseId
  w=m.applyLocalChange(w,x=>m.timerAction(x,id,'start',at))
  return m.applyLocalChange(w,x=>{x.timers[id].speed=speed;x.timers[id].distance=distance;m.completeCardio(x,id,at+1800000)})
}
test('actual speed uses active milliseconds and rounds exact distance to six decimals',()=>{
  assert.equal(calculatedDistance('8',1800000),'4');assert.equal(calculatedDistance('1',1200000),'0.333333')
  assert.equal(calculatedDistance('1.8',1),'0.000001');assert.equal(calculatedDistance('0',1800000),'0')
  assert.equal(calculatedDistance('100',18000000),'500');assert.throws(()=>calculatedDistance('100',18000001),/500 km/)
})
function measuredCardio(speed, distance, activeMs, incline = '', autoEstimate = true) {
  return { activeMs, ...actualCardioMeasurement({ speed, distance, incline }, activeMs, autoEstimate) }
}

test('only explicit distance goes on the wire, including exact manual precision', () => {
  assert.equal(measuredCardio('8', '3.8', 1800000).measurement.distanceSource, 'MANUAL')
  const raw = measuredCardio('10', '', 3600000, '3.512345')
  assert.equal(raw.distanceKm, null)
  assert.deepEqual(raw.measurement, { actualSpeedKmh: '10', distanceSource: 'CALCULATED', actualInclinePercent: '3.512345' })
  assert.equal(projectCardioResult(raw).distanceKm, '10')
  assert.equal(projectCardioResult(measuredCardio('10', '', 3600000, '', false)).distanceKm, null)
})
test('missing actual speed or valid active time never guesses a distance from targets',()=>{
  assert.equal(calculatedDistance(null,1800000),null);assert.equal(calculatedDistance('8',0),null);assert.equal(calculatedDistance('8',NaN),null)
  const w=complete(),r=w.snapshot.cardioResults[0]
  assert.equal(r.result.distanceKm,null);assert.equal(r.result.measurement,undefined);assert.equal(w.snapshot.appliedPlan.cardioActivities[0].plan.intensity.value,'20')
})
test('pause intervals and midnight do not become active time or change the session origin',()=>{
  let w=local(),id=w.currentExerciseId,initial=structuredClone(w.initialPlan)
  for(const [action,delta] of [['start',0],['pause',600000],['start',1800000]])w=m.applyLocalChange(w,x=>m.timerAction(x,id,action,at+delta))
  w=m.applyLocalChange(w,x=>{x.timers[id].speed='8';m.completeCardio(x,id,at+3000000,undefined,true)})
  const r=w.snapshot.cardioResults[0];assert.equal(r.result.activeMs,1800000);assert.equal(r.result.distanceKm,null);assert.equal(projectCardioResult(r.result).distanceKm,'4');assert.equal(projectCardioResult(r.result).measurement.distanceSource,'CALCULATED')
  assert.equal(r.startedAt,new Date(at).toISOString());assert.equal(r.occurredAt,new Date(at+3000000).toISOString());assert.deepEqual(w.initialPlan,initial);assert.equal(w.startedAt,session().startedAt)
})
test('legacy and extended frozen snapshot bytes survive reload and subsequent input changes',()=>{
  for(const legacy of [true,false]){
    let w=complete('8')
    if(legacy){delete w.snapshot.cardioResults[0].result.measurement;for(const timer of Object.values(w.timers))delete timer.speed}
    w=m.applyLocalChange(w,sync.sealSnapshot);const frozen=w.pendingSnapshot.requestJson,copy=structuredClone(w)
    assert.ok(localWorkout(copy));assert.equal(copy.pendingSnapshot.requestJson,frozen);assert.equal(JSON.stringify(copy.pendingSnapshot.request),frozen)
    const next=m.applyLocalChange(copy,x=>{x.timers[x.currentExerciseId].speed='10'})
    assert.equal(next.pendingSnapshot.requestJson,frozen);assert.equal(next.pendingSnapshot.request.snapshot.cardioResults[0].result.distanceKm,null)
    if(legacy)assert.doesNotMatch(frozen,/measurement|actualSpeed/);else assert.match(frozen,/"actualSpeedKmh":"8"/)
  }
})
test('extended finish is sealed once with the original measurements',()=>{
  let w=complete('8');w=m.applyLocalChange(w,x=>sync.intendFinish(x,at+1800000));w=m.applyLocalChange(w,sync.sealFinish)
  const raw=w.finish.requestJson,copy=structuredClone(w);assert.ok(localWorkout(copy));sync.sealFinish(copy);assert.equal(copy.finish.requestJson,raw)
  assert.deepEqual(JSON.parse(raw).snapshot.cardioResults[0].result.measurement,copy.snapshot.cardioResults[0].result.measurement)
})
test('record labels distinguish manual, calculated and unknown distance sources', () => {
  assert.equal(distanceSourceLabel('CALCULATED'), '계산 거리')
  assert.equal(distanceSourceLabel('MANUAL'), '직접 입력 거리')
  assert.equal(distanceSourceLabel(null), '거리 · 출처 미확인')
})
test('display rounds to one decimal without replacing the stored measurement', () => {
  const result = measuredCardio('8.123456', '3.249999', 1800125)
  assert.equal(cardioMotionValue('1.15'), '1.2')
  assert.equal(cardioMotionValue(result.measurement.actualSpeedKmh), '8.1')
  assert.equal(cardioMotionValue(result.distanceKm), '3.2')
  assert.deepEqual(result, { activeMs: 1800125, distanceKm: '3.249999', measurement: { actualSpeedKmh: '8.123456', distanceSource: 'MANUAL', actualInclinePercent: null } })
})

test('goal distance estimates use elapsed time only and stay inside the resumable draft', () => {
  let w = local(), id = w.currentExerciseId
  w = m.applyLocalChange(w, x => {
    m.updateCardioPlan(x, id, { ...plan, targetDistanceKm: '5', targetSeconds: 2400 })
    m.timerAction(x, id, 'start', at)
    m.reviewCardio(x, id, at + 1800000, true)
  })
  const restored = structuredClone(w)
  assert.ok(localWorkout(restored))
  assert.equal(restored.timers[id].distance, '5')
  assert.equal(restored.timers[id].distanceSource, 'estimated')
  assert.equal(calculatedSpeed(restored.timers[id].distance, 1800000), '10')
  const completed = m.applyLocalChange(restored, x => m.completeCardio(x, id, at + 1800000))
  assert.equal(completed.snapshot.cardioResults[0].result.distanceKm, null)
  assert.equal(completed.snapshot.cardioResults[0].result.measurement, undefined)
  assert.equal(completed.snapshot.cardioResults[0].result.activeMs, 1800000)
  sync.sealSnapshot(completed)
  assert.doesNotMatch(completed.pendingSnapshot.requestJson, /distanceSource|estimated|actualSpeedKmh/)
})

test('OFF, missing goals, invalid time and deliberate deletion never seed an estimate', () => {
  const blank = { distance: '', speed: '' }
  for (const [goal, time, enabled] of [['5', 1800000, false], [null, 1800000, true], ['5', 0, true], ['Infinity', 1800000, true]]) {
    assert.deepEqual(estimatedCardioDistance(blank, goal, time, enabled), {})
  }
  assert.deepEqual(estimatedCardioDistance({ ...blank, distanceSource: 'manual' }, '5', 1800000, true), {})
  assert.deepEqual(estimatedCardioDistance({ ...blank, distance: '5', distanceSource: 'estimated' }, '6', 1800000, true),
    { distance: '6', distanceSource: 'estimated' })
  assert.equal(calculatedSpeed('5', 0), '')
  assert.equal(calculatedSpeed('5', NaN), '')
  assert.equal(calculatedSpeed('invalid', 1800000), '')
  assert.equal(calculatedSpeed('0', 1800000), '0')
})

test('projection preserves manual and unknown distance and recalculates only derived distance', () => {
  const raw = { ...measuredCardio('8', '', 1800000, '3.512345'), corrected: false, timerMs: 1800000, averageBpm: 120 }
  const saved = projectCardioResult(raw)
  const time = { id: 'cardio', activeMs: 3600000, corrected: true }
  assert.equal(projectCardioCorrection(saved,{id:'cardio',averageBpm:125}).distanceKm,'4')
  assert.equal(projectCardioCorrection(saved,time).distanceKm,null)
  const derived = projectCardioCorrection(saved, {...time,distanceKm:null,measurement:{distanceSource:'CALCULATED'}})
  assert.equal(derived.distanceKm, '8')
  assert.equal(derived.timerMs, 1800000)
  assert.equal(derived.measurement.actualInclinePercent, '3.512345')
  assert.deepEqual(projectCardioCorrection(derived, { id: 'cardio', measurement: { actualSpeedKmh: null, actualInclinePercent: '0' } }),
    { ...derived, distanceKm: null, measurement: { actualSpeedKmh: null, distanceSource: null, actualInclinePercent: '0' } })
  const manual = projectCardioCorrection(saved, { id: 'cardio', distanceKm: '4' })
  assert.equal(projectCardioCorrection(manual, time).distanceKm, '4')
  const unknown = { ...manual, measurement: { ...manual.measurement, distanceSource: null } }
  assert.equal(projectCardioCorrection(unknown, time).measurement.distanceSource, null)
  assert.deepEqual(cardioMeasurementDraft(saved), { distance: '', speed: '8', incline: '3.512345', distanceSource: 'derived' })
})

test('estimated draft changes remain provisional and confirmed wheel inputs retain exact values', () => {
  const estimate = { distance: '5', speed: '', distanceSource: 'estimated' }
  const speed = { ...estimate, ...editCardioSpeed(estimate, '9.5') }
  assert.equal(speed.distance, '')
  assert.equal(actualCardioMeasurement(speed, 1800000, true).distanceKm, null)
  assert.equal(projectCardioResult({ activeMs: 1800000, ...actualCardioMeasurement(speed, 1800000, true) }).distanceKm, '4.75')
  const blank = { distance: '', speed: '', distanceSource: 'manual' }
  assert.equal(editCardioSpeed(blank, '').distanceSource, 'manual')
})
