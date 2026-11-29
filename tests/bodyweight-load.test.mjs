import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as model from '../src/features/workout-local/model.ts'
import * as sync from '../src/features/workout-local/sync-state.ts'
import { localWorkout } from '../src/features/workout-local/validation.ts'
import { snapshot } from '../src/features/workout-online/validation.ts'
import { closedWriteFact } from '../src/features/workout-online/closed-model.ts'
import { correctionRequest, newCorrection } from '../src/features/workout-online/record-correction.ts'
import { session, bootstrap, SESSION_EXERCISE as E, scope } from './fixtures/workout-online-data.mjs'

const at=Date.parse('2026-10-31T12:10:00Z')
const server=()=>{const s=session();Object.assign(s.initialPlan.weightExercises[0],{loadType:'BODYWEIGHT',approvedWeightKg:'0'});s.snapshot.state.appliedPlan.weightExercises[0].loadType='BODYWEIGHT';return s}
const local=()=>model.createLocalWorkout(server(),bootstrap.settings)
const complete=(w,weight)=>model.applyLocalChange(w,x=>{if(weight!==undefined)model.changeWeight(x,E,weight,false,at);model.editDraft(x,E,1,{reps:'8'});model.completeSet(x,E,1,at)})

test('new BODYWEIGHT completion saves explicit zero and cannot restore a completed set without it',()=>{
  const w=complete(local()), p=w.snapshot.performedSets[0]
  assert.equal(p.weightKg,'0');assert.deepEqual(p.bodyweightLoad,{additionalWeightKg:'0'});assert.ok(localWorkout(w))
  assert.doesNotMatch(JSON.stringify(p),/bodyMass/)
  delete p.bodyweightLoad
  assert.equal(snapshot(w.snapshot),false);assert.equal(localWorkout(w),false)
})
test('working weight keeps decimal precision and an explicit today-only context',()=>{
  const base=local(), initial=structuredClone(base.initialPlan), w=complete(base,'00010.000001'), p=w.snapshot.performedSets[0]
  assert.deepEqual(p.bodyweightLoad,{additionalWeightKg:'10.000001'});assert.equal(p.weightKg,'10.000001');assert.equal(p.reps,8)
  assert.deepEqual(w.initialPlan,initial);assert.deepEqual(w.snapshot.approvalRequests,[]);assert.equal(p.weightContext.kind,'TODAY_ONLY')
  assert.equal(w.drafts[E+':1'].weight,'00010.000001');assert.ok(localWorkout(w))
  assert.equal(complete(base,'0').snapshot.performedSets[0].bodyweightLoad.additionalWeightKg,'0')
  for(const value of ['-1','1e2','1000.000001','0.0000001'])assert.throws(()=>complete(base,value))
})
test('undo and re-completion retain explicit input and original UUID evidence without overwriting cancelled facts',()=>{
  let w=complete(local(),'12.500000'), original=structuredClone(w.snapshot.performedSets[0])
  w=model.applyLocalChange(w,x=>model.undoSet(x,original.id));assert.deepEqual(w.cancelled.sets,[original]);assert.equal(w.drafts[E+':1'].weight,'12.500000')
  w=model.applyLocalChange(w,x=>model.completeSet(x,E,1,at+1));assert.notEqual(w.snapshot.performedSets[0].id,original.id);assert.deepEqual(w.snapshot.performedSets[0].bodyweightLoad,original.bodyweightLoad)
  assert.deepEqual(w.cancelled.sets,[original]);assert.ok(localWorkout(w))
})
test('fixed requests remain byte-identical with zero or positive extra weight',()=>{
  for(const extra of ['0','10','1000']){
    let w=complete(local(),extra)
    w=model.applyLocalChange(w,sync.sealSnapshot);const frozen=w.pendingSnapshot.requestJson
    assert.ok(localWorkout(w));assert.equal(frozen,JSON.stringify(w.pendingSnapshot.request))
    assert.equal(w.pendingSnapshot.request.snapshot.performedSets[0].bodyweightLoad?.additionalWeightKg,extra)
    const roundTrip=JSON.parse(JSON.stringify(w));assert.ok(localWorkout(roundTrip));assert.equal(roundTrip.pendingSnapshot.requestJson,frozen)
    w=model.applyLocalChange(w,x=>sync.intendFinish(x,at+1));assert.deepEqual(w.finish.snapshot.performedSets[0].bodyweightLoad,w.snapshot.performedSets[0].bodyweightLoad)
  }
})
test('guards reject malformed or non-bodyweight evidence',()=>{
  const valid=complete(local(),'10');assert.ok(snapshot(valid.snapshot))
  for(const extra of [null,{},[],{additionalWeightKg:10},{additionalWeightKg:'-1'},{additionalWeightKg:'10',bodyMass:'80'}]){
    const bad=structuredClone(valid);bad.snapshot.performedSets[0].bodyweightLoad=extra;assert.equal(localWorkout(bad),false)
  }
  for(const load of [null,'PLATE','STACK','DUMBBELL']){const bad=structuredClone(valid);bad.snapshot.performedSets[0].loadType=load;assert.equal(snapshot(bad.snapshot),false)}
  const clear=structuredClone(valid);clear.snapshot.performedSets[0].bodyweightLoad={additionalWeightKg:null};assert.equal(localWorkout(clear),false)
})
test('explicit correction and zero are preserved and a lost ACK is verified from structured audit evidence',()=>{
  for(const additionalWeightKg of ['10','0']){
    const w=complete(local(),'5'), p=w.snapshot.performedSets[0]
    const draft=newCorrection(server(),p)
    assert.throws(()=>correctionRequest({...draft,weight:''}))
    assert.deepEqual(correctionRequest({...draft,reps:'9'}).setCorrections,[{id:p.id,weightKg:'5',reps:9}])
    const request=correctionRequest({...draft,weight:additionalWeightKg})
    const [correction]=request.setCorrections
    assert.deepEqual(correction,{id:p.id,weightKg:'5',reps:8,bodyweightLoad:{additionalWeightKg}})
    const body={dataGeneration:scope.dataGeneration,expectedVersion:'2',setCorrections:[correction],cardioCorrections:[],deletedPerformedSetIds:[],deletedCardioResultIds:[]}
    const write={...scope,sessionId:w.sessionId,kind:'records',body,requestJson:JSON.stringify(body),status:'PENDING'}
    const event={recordKind:'SET',recordId:p.id,changeKind:'CORRECTED',after:{...p,...structuredClone(correction)},changeContext:{sessionVersion:'3'}}
    assert.equal(closedWriteFact(write,session(),{events:[event]}),true)
    event.after.bodyweightLoad={additionalWeightKg:'99'};assert.equal(closedWriteFact(write,session(),{events:[event]}),false)
    assert.equal(write.requestJson,JSON.stringify(body))
  }
})
