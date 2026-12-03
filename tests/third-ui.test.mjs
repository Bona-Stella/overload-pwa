import assert from 'node:assert/strict'
import { test } from 'node:test'
import { durationParts, durationSeconds } from '../src/components/duration.ts'
import { benchmarkIncrease } from '../src/features/workout-local/benchmark-reference.ts'
import { createLocalWorkout } from '../src/features/workout-local/model.ts'
import { reviewIncreaseReminder, startReview, sessionAdvice } from './fixtures/review/workout-model.ts'
import { routine, session, scope, SESSION_EXERCISE, OTHER } from './fixtures/workout-online-data.mjs'

test('duration wheels round-trip seconds, zero, minutes, hours and the existing 24-hour limit',()=>{
  for(const value of ['0','1','59','1230','3600','86399','86400'])assert.equal(durationSeconds(durationParts(value)),value)
  assert.deepEqual(durationParts('1230'),{hours:'0',minutes:'20',seconds:'30'})
  for(const parts of [{hours:'0',minutes:'60',seconds:'0'},{hours:'0',minutes:'0',seconds:'60'},{hours:'24',minutes:'0',seconds:'0.001'},{hours:'1.5',minutes:'0',seconds:'0'}])assert.throws(()=>durationSeconds(parts))
})

test('progress advice reads the server winner for the exact local plan and approval', () => {
  const active=session(), workout=createLocalWorkout(active,{}), slot=routine.weightPlacements[0]
  const context={routineId:routine.id,sourcePlacementId:slot.id,standardExerciseId:slot.standardExerciseId,
    manufacturerId:slot.manufacturerId,loadType:slot.loadType,plannedSetCount:slot.setCount,minReps:slot.minReps,
    maxReps:slot.maxReps,approvedWeightKg:slot.approvedWeightKg,unit:'KG'}
  const benchmark={sessionId:OTHER,sessionVersion:'2',endedAt:active.startedAt,performedSetIds:[OTHER,OTHER,OTHER],reps:[10,10,10],repsSum:'30',ruleVersion:'task009-completion-v2'}
  const item={sessionExerciseId:SESSION_EXERCISE,context,benchmark,reasonCode:null}
  const reply={...scope,sessionId:active.id,version:active.version,writerEpoch:active.writerEpoch,items:[item]}
  const read=()=>benchmarkIncrease(workout,SESSION_EXERCISE,slot.approvedWeightKg,reply)
  assert.equal(read()?.kg,slot.approvedWeightKg)
  assert.equal(benchmarkIncrease({...workout, serverVersion:'2'},SESSION_EXERCISE,slot.approvedWeightKg,reply)?.kg,slot.approvedWeightKg)
  for(const patch of [{writerEpoch:'1'},{dataGeneration:'1'},{sessionId:OTHER}]) {
    assert.equal(benchmarkIncrease(workout,SESSION_EXERCISE,slot.approvedWeightKg,{...reply,...patch}),null)
  }
  assert.equal(benchmarkIncrease(workout,SESSION_EXERCISE,'25',reply),null)
  item.benchmark={...benchmark,reps:[20,9,9],repsSum:'38'}
  assert.equal(read(),null)
  item.benchmark=benchmark
  workout.snapshot.appliedPlan.weightExercises[0].loadType='PLATE'
  assert.equal(read(),null)
})

test('review-only reminder uses the same routine placement and does not change its session assessment or approval',()=>{
  const r=structuredClone(routine);r.weightPlacements[0].approvedWeightKg='25'
  const old=startReview(r,false,1,[]);old.warmup=false
  old.weights[0].sets.forEach(s=>s.result={kg:'25',reps:10,mode:'approved',manufacturerId:null,loadType:null})
  const next=startReview(r,false,3,[]),records=[{session:old,endedAt:2}],before=structuredClone({next,records})
  assert.equal(reviewIncreaseReminder(next,next.weights[0],records).kg,'25')
  assert.equal(sessionAdvice(old,old.weights[0],true).advice,'increase')
  assert.deepEqual({next,records},before)
  next.weights[0].approved='30';assert.equal(reviewIncreaseReminder(next,next.weights[0],records),null)
})
