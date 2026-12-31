import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setVolume } from '../src/features/workout-online/record-summary.ts'
import { readFileSync } from 'node:fs'
import * as m from '../src/features/workout-local/model.ts'
import { adjustRepsDraft } from '../src/features/workout/reps.ts'
import { localWorkout } from '../src/features/workout-local/validation.ts'
import { LocalWorkoutController } from '../src/features/workout-local/controller.ts'
import { activeWorkoutProgress } from '../src/features/home/active-workout.ts'
import { allExercisesResolved, sessionTimers, checkpointSessionClock, transitionSessionClock } from '../src/features/workout-local/session-clock.ts'
import { intendFinish, sealFinish, sealSnapshot } from '../src/features/workout-local/sync-state.ts'
import { acquireEditor, editorLockName } from '../src/features/workout-local/lock.ts'
import { LocalStoreError, LocalWriteBlocked } from '../src/features/workout-online/storage.ts'
import { AuthController } from '../src/features/auth/controller.ts'
import { AuthError } from '../src/features/auth/api.ts'
import { session, bootstrap, SESSION_EXERCISE as E, EXERCISE, OTHER, USER } from './fixtures/workout-online-data.mjs'

const at=Date.parse('2026-10-31T12:10:00.000Z'), policy=bootstrap.settings
const local=()=>m.createLocalWorkout(session(),policy)
const syncRequest=w=>{const draft=structuredClone(w);sealSnapshot(draft);return JSON.stringify(draft.pendingSnapshot.request.snapshot)}
const change=(w,fn)=>m.applyLocalChange(w,fn)
const id=()=>crypto.randomUUID()
const set=(w,n=1,reps='8',weight='62.500000')=>change(w,x=>{m.editDraft(x,E,n,{weight,reps});m.completeSet(x,E,n,at+n)})
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve}}
const settle=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r))}

test('replacements retain only real initial-slot links, preserve target count and send the immutable root in the snapshot',()=>{
  const original=local(), before=structuredClone(original.initialPlan)
  const replaced=change(original,w=>m.replaceWeight(w,E,EXERCISE,'대체 운동'))
  const first=replaced.currentExerciseId
  assert.equal(replaced.snapshot.sessionExercises.find(e=>e.id===first).replacesInitialExerciseId,E);assert.deepEqual(replaced.initialPlan,before)
  assert.equal(replaced.snapshot.appliedPlan.weightExercises[0].setCount,before.weightExercises[0].setCount)
  assert.ok(localWorkout(replaced));assert.equal(JSON.parse(syncRequest(replaced)).sessionExercises.find(e=>e.id===first).replacesInitialExerciseId,E)
  const again=change(replaced,w=>m.replaceWeight(w,first,EXERCISE,'다시 대체'))
  assert.equal(again.snapshot.sessionExercises.find(e=>e.id===again.currentExerciseId).replacesInitialExerciseId,E);assert.ok(localWorkout(again))
  let temporary=change(local(),w=>m.addWeight(w,EXERCISE,'추가 운동'))
  const added=temporary.currentExerciseId
  temporary=change(temporary,w=>m.replaceWeight(w,added,EXERCISE,'추가 운동 교체'))
  assert.equal(temporary.snapshot.sessionExercises.find(e=>e.id===temporary.currentExerciseId).replacesInitialExerciseId,undefined);assert.ok(localWorkout(temporary))
  const completed=set(local()), preserved=structuredClone(completed)
  assert.throws(()=>m.replaceWeight(completed,E,EXERCISE,'교체'),/완료 기록/)
  assert.deepEqual(completed,preserved)
})

test('changing original equipment and returning sends the exclusion flag with the snapshot without changing initial facts',()=>{
  const original=local(), plan=structuredClone(original.initialPlan)
  const equipment={manufacturerId:original.snapshot.appliedPlan.weightExercises[0].manufacturerId,loadType:original.snapshot.appliedPlan.weightExercises[0].loadType}
  let w=change(original,x=>m.changeEquipment(x,E,{...equipment,manufacturerId:OTHER}))
  w=change(w,x=>m.changeEquipment(x,E,equipment))
  assert.equal(w.snapshot.originalCombinationChanged,true);assert.ok(localWorkout(w));assert.deepEqual(w.initialPlan,plan)
})

test('initial plan and server copy stay unchanged while applied plan and exact text are independent',()=>{
  const server=session(), original=structuredClone(server), w=m.createLocalWorkout(server,policy)
  const next=change(w,x=>{m.updateTargets(x,E,4,8,12);m.editDraft(x,E,1,{weight:'00062.500000',reps:'0009'})})
  assert.deepEqual(server,original);assert.deepEqual(next.initialPlan,w.initialPlan)
  assert.equal(next.snapshot.appliedPlan.weightExercises[0].setCount,4);assert.equal(next.drafts[E+':1'].weight,'00062.500000')
  assert.equal(next.localRevision,'1');assert.equal(next.editVersion,'1');assert.ok(localWorkout(next))
})
test('draft, navigation, timer ticks and rest adjustments do not advance snapshot revision',()=>{
  let w=change(local(),x=>m.editDraft(x,E,1,{weight:'',reps:''}))
  w=change(w,x=>{x.currentExerciseId=E;delete x.rests[E]})
  assert.equal(w.localRevision,'0');assert.equal(w.editVersion,'2');assert.equal(w.snapshot.performedSets.length,0)
  for(let i=0;i<100;i++)m.restRemaining(w,at+i)
  assert.equal(w.editVersion,'2');assert.equal(w.syncState,'CLEAN')
})
test('completion preserves precision, original input and real facts without assuming weight approval',()=>{
  const w=set(local(),1,'0008','999.999998'), p=w.snapshot.performedSets[0]
  assert.equal(p.weightKg,'999.999998');assert.equal(p.reps,8);assert.equal(p.completedAt,new Date(at+1).toISOString())
  assert.deepEqual(p.weightContext,{kind:'TODAY_ONLY',requestId:null});assert.equal(w.drafts[E+':1'].reps,'0008')
  assert.equal(w.presence[p.id],'LOCAL_ONLY');assert.equal(w.localRevision,'1');assert.equal(w.syncState,'UNSENT')
})
test('initial approved zero is distinct from blank or a changed working weight',()=>{
  const server=session();server.initialPlan.weightExercises[0].approvedWeightKg='0'
  const w=set(m.createLocalWorkout(server,policy),1,'1','0')
  assert.equal(w.snapshot.performedSets[0].weightContext.kind,'INITIAL_APPROVED')
  assert.throws(()=>set(local(),1,'1',''));assert.throws(()=>set(local(),1,'0','0'));assert.throws(()=>set(local(),1,'1','1e2'))
})
test('cancel local-only completion keeps its tombstone facts and re-completion always gets a fresh UUID',()=>{
  let w=set(local()), first=w.snapshot.performedSets[0]
  w=change(w,x=>m.undoSet(x,first.id));assert.deepEqual(w.cancelled.sets,[first]);assert.deepEqual(w.snapshot.deletedPerformedSetIds,[])
  assert.equal(w.snapshot.performedSets.length,0);assert.equal(w.localRevision,'2')
  assert.throws(()=>change(w,x=>m.completeSet(x,E,1,at+2,()=>first.id)),/세트를 저장하지 못했어요/)
  w=change(w,x=>m.completeSet(x,E,1,at+3));assert.notEqual(w.snapshot.performedSets[0].id,first.id);assert.equal(w.localRevision,'3')
})
test('confirmed and unknown delivery cancellations cannot be treated as never sent',()=>{
  for(const presence of ['SERVER_CONFIRMED','UNKNOWN',undefined]){
    let w=set(local());const record=w.snapshot.performedSets[0];w.presence[record.id]=presence
    if(presence===undefined)delete w.presence[record.id]
    w=change(w,x=>m.undoSet(x,record.id));assert.ok(w.snapshot.deletedPerformedSetIds.includes(record.id));assert.deepEqual(w.cancelled.sets[0],record)
    assert.equal(w.syncState,presence==='SERVER_CONFIRMED'?'UNSENT':'UNKNOWN')
  }
})
test('consecutive completed sets have independent UUIDs, ordinals and monotonic long revisions',()=>{
  let w=local();w.localRevision='9007199254740993'
  for(let n=1;n<=6;n++)w=set(w,n)
  assert.equal(w.localRevision,'9007199254740999');assert.equal(new Set(w.snapshot.performedSets.map(x=>x.id)).size,6)
  assert.deepEqual(w.snapshot.performedSets.map(x=>x.ordinal),[1,2,3,4,5,6]);assert.throws(()=>m.increment('9223372036854775807'))
})
test('rest uses the default upper-repetition intervals and absolute deadlines',()=>{
  for(const [max,seconds] of [[1,180],[10,180],[11,150],[12,150],[13,120],[15,120],[16,90],[20,90]]){
    let w=change(local(),x=>m.updateTargets(x,E,3,1,max));w=set(w)
    assert.equal(m.exerciseRest(w).seconds,seconds);assert.equal(m.restRemaining(w,at+1001),seconds-1);assert.equal(m.restRemaining(w,at+seconds*1000+1),0)
  }
})
test('variable rest intervals include both boundaries and use the plan rather than performed repetitions', () => {
  const policy = [
    { minReps: 1, maxReps: 3, seconds: 36 },
    { minReps: 4, maxReps: 7, seconds: 0 },
    { minReps: 8, maxReps: 9, seconds: 48 },
    { minReps: 10, maxReps: 15, seconds: 62 },
    { minReps: 16, maxReps: null, seconds: 3600 },
  ]
  for (const [maxReps, seconds] of [[1, 36], [3, 36], [4, 0], [7, 0], [8, 48], [9, 48],
    [10, 62], [15, 62], [16, 3600], [999, 3600]]) {
    const workout = change(local(), current => {
      m.updateTargets(current, E, 3, 1, maxReps)
      m.editDraft(current, E, 1, { reps: '3' })
      m.completeSet(current, E, 1, at, undefined, undefined, policy)
    })
    assert.equal(m.exerciseRest(workout)?.seconds ?? 0, seconds, `target ${maxReps}`)
  }
})
test('explicit approval intent chains preserve UUID, sequence, prior weight and immutable completed context',()=>{
  let w=change(local(),x=>m.changeWeight(x,E,'65.000000',true,at)), first=w.snapshot.approvalRequests[0]
  w=set(w,1,'8','65.000000');const firstContext=structuredClone(w.snapshot.performedSets[0].weightContext)
  w=change(w,x=>m.changeWeight(x,E,'67.5',true,at+2));const second=w.snapshot.approvalRequests[1]
  assert.equal(second.previousRequestId,first.id);assert.equal(second.sequence,'2');assert.equal(second.previousApprovedWeightKg,'65')
  assert.equal(second.expectedRoutineVersion,first.expectedRoutineVersion);assert.deepEqual(w.snapshot.performedSets[0].weightContext,firstContext)
  assert.equal(firstContext.kind,'APPROVAL_REQUEST');assert.equal(w.approvalResults.length,0);assert.equal(w.initialPlan.weightExercises[0].approvedWeightKg,'999.999999')
})
test('today-only weight and direct per-set change cannot implicitly request approval',()=>{
  let w=change(local(),x=>m.changeWeight(x,E,'65',false,at));w=set(w,1,'8','65')
  assert.equal(w.snapshot.approvalRequests.length,0);assert.equal(w.snapshot.performedSets[0].weightContext.kind,'TODAY_ONLY')
})
test('new session exercises have no routine approval source; removal protects results and initial plan',()=>{
  let w=change(local(),x=>m.addWeight(x,EXERCISE,'동일 이름')), added=w.currentExerciseId
  assert.notEqual(added,E);assert.throws(()=>change(w,x=>m.changeWeight(x,added,'65',true,at)),/원래 루틴/)
  w=set(w);assert.throws(()=>change(w,x=>m.removeExercise(x,E)),/먼저/)
  const initial=structuredClone(w.initialPlan);w=change(w,x=>m.removeExercise(x,added));assert.deepEqual(w.initialPlan,initial)
  assert.throws(()=>change(w,x=>m.removeExercise(x,E)),/먼저/)
})
test('reordering stays on the open number and excluding moves to a neighbour',()=>{
  const names=w=>m.exerciseOrder(w.snapshot).map(x=>w.exerciseNames[x]??'E'),open=w=>[m.exerciseOrder(w.snapshot).indexOf(w.currentExerciseId)+1,w.exerciseNames[w.currentExerciseId]??'E']
  const select=(w,n)=>change(w,x=>{x.currentExerciseId=m.exerciseOrder(x.snapshot)[n-1]})
  const order=(w,...numbers)=>change(w,x=>m.reorderExercises(x,{weights:numbers.map(n=>w.snapshot.appliedPlan.weightExercises[n-1].sessionExerciseId),cardio:w.snapshot.appliedPlan.cardioActivities.map(c=>c.sessionActivityId)}))
  let w=local();for(const name of ['B','C','D'])w=change(w,x=>m.addWeight(x,EXERCISE,name))
  w=cardio(w);const run=w.currentExerciseId;w=change(w,x=>{x.exerciseNames[run]='러닝'})
  const first=names(w)[0]
  assert.deepEqual(open(order(select(w,3),1,2,4,3)),[3,'D'],'the open number shows the exercise that was moved there')
  assert.deepEqual(open(order(select(w,2),1,2,4,3)),[2,'B'])
  assert.deepEqual(open(order(set(select(w,1)),2,1,3,4)),[2,first],'an exercise with a completed set is followed')
  const exclude=(from,n)=>change(select(from,n),x=>m.removeExercise(x,x.currentExerciseId))
  assert.deepEqual(open(exclude(w,2)),[2,'C'])
  assert.deepEqual(open(exclude(w,4)),[4,'러닝'],'the first cardio takes over the number of the last weight exercise')
  assert.deepEqual(open(exclude(w,5)),[4,'D'],'the last exercise falls back to the one before it')
  const other=select(w,3),removed=change(other,x=>m.removeExercise(x,m.exerciseOrder(x.snapshot)[1]))
  assert.deepEqual(open(removed),[2,'C'],'removing another exercise keeps the open one')
  let two=cardio(w);two=change(two,x=>m.timerAction(x,run,'start',at));two=change(two,x=>{x.currentExerciseId=run})
  const swapped=change(two,x=>m.reorderExercises(x,{weights:x.snapshot.appliedPlan.weightExercises.map(e=>e.sessionExerciseId),cardio:x.snapshot.appliedPlan.cardioActivities.map(c=>c.sessionActivityId).reverse()}))
  assert.equal(swapped.currentExerciseId,run,'a cardio measurement is followed')
})
function cardio(w=local()) {return change(w,x=>m.addCardio(x,{kind:'TREADMILL',name:'러닝',targetSeconds:600,targetDistanceKm:null,intensity:null,inclinePercent:null,resistance:null}))}
test('linked cardio survives local storage with both IDs while legacy payloads keep the original fields', () => {
  const activityId = id()
  const linked = change(local(), w => m.addCardio(w, {
    kind: 'OUTDOOR', name: '야외 러닝', activityId, standardExerciseId: EXERCISE, targetSeconds: 600,
    targetDistanceKm: null, intensity: null, inclinePercent: null, resistance: null,
  }))
  const restored = JSON.parse(JSON.stringify(linked))
  assert.ok(localWorkout(restored))
  assert.deepEqual(restored.snapshot, linked.snapshot)
  const activity = restored.snapshot.sessionExercises.find(e => e.kind === 'CARDIO')
  assert.equal(activity.standardExerciseId, EXERCISE)
  assert.equal(restored.snapshot.appliedPlan.cardioActivities[0].plan.activityId, activityId)
  const old = cardio()
  assert.equal(old.snapshot.sessionExercises.find(e => e.kind === 'CARDIO').standardExerciseId, null)
  assert.equal('standardExerciseId' in old.snapshot.appliedPlan.cardioActivities[0].plan, false)
})
test('cardio timer anchors and original segments survive cloning, refresh and pause/resume without revision ticks',()=>{
  let w=cardio(), c=w.currentExerciseId, revision=w.localRevision
  w=change(w,x=>m.timerAction(x,c,'start',at));w=structuredClone(w)
  const afterHour=at+3600230
  assert.equal(m.elapsed(w.timers[c],afterHour),3600230)
  assert.equal(w.snapshot.cardioResults.length,0)
  assert.equal(w.localRevision,revision)
  w=change(w,x=>m.timerAction(x,c,'pause',at+3000));assert.equal(m.elapsed(w.timers[c],at+20000),3000)
  w=change(w,x=>m.timerAction(x,c,'start',at+21000));w=change(w,x=>m.timerAction(x,c,'pause',at+24000))
  assert.equal(w.timers[c].accumulatedMs,6000);assert.equal(w.timers[c].segments.length,2);assert.equal(w.localRevision,revision)
  w=change(w,x=>{x.timers[c].distance='0001.250000';x.timers[c].bpm='120';m.completeCardio(x,c,at+25000)})
  const r=w.snapshot.cardioResults[0];assert.equal(r.result.timerMs,6000);assert.equal(r.result.activeMs,6000);assert.equal(r.result.distanceKm,'1.25');assert.equal(r.startedAt,new Date(at).toISOString())
  assert.equal(w.timers[c].distance,'0001.250000');assert.equal(w.localRevision,String(BigInt(revision)+1n))
})
test('cardio manual correction keeps original timer, cancellation and re-completion get a new UUID',()=>{
  let w=cardio(), c=w.currentExerciseId
  w=change(w,x=>m.timerAction(x,c,'start',at));w=change(w,x=>{x.timers[c].correctedSeconds='2';m.completeCardio(x,c,at+5000)})
  const first=w.snapshot.cardioResults[0];assert.equal(first.result.timerMs,5000);assert.equal(first.result.activeMs,2000);assert.equal(first.result.corrected,true)
  w=change(w,x=>m.undoCardio(x,first.id));w=change(w,x=>m.completeCardio(x,c,at+6000))
  assert.notEqual(w.snapshot.cardioResults[0].id,first.id);assert.deepEqual(w.cancelled.cardio,[first]);assert.deepEqual(w.snapshot.deletedCardioResultIds,[])
})
test('unfinished cardio is never automatically SKIPPED; invalid measurements and clock reversal preserve originals',()=>{
  let w=cardio(), c=w.currentExerciseId;w=change(w,x=>m.timerAction(x,c,'start',at))
  const before=structuredClone(w)
  for(const patch of [{distance:'0.000001'},{distance:'1000.000001'},{correctedSeconds:'86401'}]){
    assert.throws(()=>change(w,x=>{Object.assign(x.timers[c],patch);m.completeCardio(x,c,at+1000)}));assert.deepEqual(w,before)
  }
  const withoutBpm=change(w,x=>{x.timers[c].bpm='301';m.completeCardio(x,c,at+1000)})
  assert.equal(withoutBpm.snapshot.cardioResults[0].result.averageBpm,null);assert.deepEqual(w,before)
  assert.throws(()=>change(w,x=>m.timerAction(x,c,'pause',at-1)));assert.equal(w.snapshot.cardioResults.length,0)
  w=change(w,x=>m.timerAction(x,c,'pause',at+1000));assert.throws(()=>change(w,x=>m.timerAction(x,c,'start',at+500)))
})

async function editor(options={}) {
  let stored=local(), fail=false, gateWrite=null, allowed=true, held=true
  const store={readLocal:async()=>structuredClone(stored),openLocal:async()=>structuredClone(stored),saveLocal:async(next,expected,guard)=>{
    if(gateWrite)await gateWrite.promise
    if(fail)throw new LocalStoreError()
    if(!guard()||!allowed||expected!==stored.editVersion)throw new LocalWriteBlocked()
    stored=structuredClone(next)
  },...options.store}
  const c=new LocalWorkoutController(store,()=>allowed,options.acquire??(async()=>({held:()=>held,release:()=>{held=false}})))
  await c.open(session(),policy)
  return {c,store,stored:()=>stored,fail:v=>fail=v,gate:g=>gateWrite=g,allow:v=>allowed=v}
}
test('a rejected completion does not touch storage or replace an existing storage error',async()=>{
  let writes=0
  const e=await editor({store:{saveLocal:async()=>{writes++;throw new LocalStoreError()}}})
  const failures=[]
  const complete=(w,now)=>m.completeSet(w,E,1,now)
  assert.equal(await e.c.complete(complete,error=>failures.push(error)),false)
  assert.deepEqual(failures,[{kind:'action',message:'반복 횟수를 입력해 주세요.'}])
  assert.equal(writes,0)
  assert.equal(e.c.getSnapshot().issue,null)
  assert.equal(await e.c.complete(w=>m.editDraft(w,E,1,{reps:'8'}),error=>failures.push(error)),false)
  const issue=e.c.getSnapshot().issue
  assert.equal(failures.at(-1).kind,'storage')
  assert.ok(issue)
  assert.equal(await e.c.complete(complete,error=>failures.push(error)),false)
  assert.equal(failures.at(-1).kind,'action')
  assert.equal(writes,1)
  assert.equal(e.c.getSnapshot().issue,issue)
  assert.equal(e.c.getSnapshot().pending,0)
  e.c.stop()
})
test('last-set commit and automatic advance are atomic; preparation survives navigation and starts only on action',async()=>{
  const e=await editor()
  const current=()=>e.c.getSnapshot().workout
  await e.c.change(w=>{
    w.warmupCompleted=true
    m.updateTargets(w,E,1,8,10)
    m.addWeight(w,EXERCISE,'다음 웨이트')
    w.currentExerciseId=E
  })
  const target=current().snapshot.appliedPlan.weightExercises[1].sessionExerciseId
  await e.c.change((w,now)=>m.startExercise(w,E,now))
  const complete=(w,now)=>{
    m.editDraft(w,E,1,{weight:'62.5',reps:'8'})
    m.completeSet(w,E,1,now)
    m.advanceAfterCompletion(w,E)
  }
  e.fail(true)
  assert.equal(await e.c.complete(complete),false)
  assert.equal(current().currentExerciseId,E)
  assert.equal(current().snapshot.performedSets.length,0)
  e.fail(false)
  assert.equal(await e.c.complete(complete),true)
  const prepared=structuredClone(e.stored())
  const anchor=prepared.snapshot.performedSets[0].completedAt
  assert.equal(prepared.currentExerciseId,target)
  assert.equal(m.preparationCompletedAt(prepared,target),anchor)
  assert.equal(m.weightStarted(prepared,target),false)
  assert.equal(prepared.finish,undefined)
  assert.equal(await e.c.complete(complete),false,'a stale repeat cannot create another completion or skip a destination')
  await e.c.change(w=>{w.currentExerciseId=E})
  await e.c.change(w=>{w.currentExerciseId=target})
  assert.equal(current().localRevision,String(BigInt(prepared.localRevision)+2n))
  assert.equal(m.preparationCompletedAt(current(),target),anchor)
  await e.c.change((w,now)=>m.startExercise(w,target,now))
  assert.equal(m.preparationCompletedAt(current(),target),undefined)
  assert.ok(m.weightStarted(current(),target))
  assert.ok(localWorkout(current()))
  e.c.stop()
})

test('rest, drafts and observed weight checkpoints are independent of the browsed exercise',async()=>{
  const e=await editor()
  const current=()=>e.c.getSnapshot().workout
  await e.c.change(w=>{w.warmupCompleted=true;m.addWeight(w,EXERCISE,'두 번째 웨이트')})
  const second=current().currentExerciseId
  await e.c.observeWeightVisibility(true)
  await e.c.change((w,now)=>{w.currentExerciseId=E;m.startExercise(w,E,now)})
  await new Promise(resolve=>setTimeout(resolve,12))
  const revision=current().localRevision
  await e.c.change(w=>{w.currentExerciseId=second})
  assert.equal(current().localRevision,String(BigInt(revision)+1n),'leaving an active set persists and schedules the timing boundary')
  const elapsed=sessionTimers(current(),Date.now()).accumulatedWeightMs
  assert.ok(elapsed>0)
  assert.equal(sessionTimers(current(),Date.now()+5000).accumulatedWeightMs,elapsed)
  for(const id of [E,second]){
    await e.c.change((w,now)=>{
      w.currentExerciseId=id
      m.startExercise(w,id,now)
      m.editDraft(w,id,1,{weight:'0',reps:'8'})
      m.completeSet(w,id,1,now)
    })
  }
  const firstRest=m.exerciseRest(current(),E),secondRest=m.exerciseRest(current(),second)
  assert.notEqual(firstRest.sessionExerciseId,secondRest.sessionExerciseId)
  await e.c.change(w=>{w.currentExerciseId=E})
  assert.deepEqual(m.exerciseRest(current()),firstRest)
  assert.equal(current().drafts[E+':1'].reps,'8')
  e.c.stop()
})

test('elapsed time persists through full completion, resumes for added cardio, and preserves the FINISH timestamp', () => {
  const timed = (previous, now, transform) => change(previous, next => {
    checkpointSessionClock(next, now)
    transform(next)
    transitionSessionClock(previous, next, now)
  })
  let workout = timed(local(), at, next => {
    m.updateTargets(next, E, 1, 8, 10)
    m.completeWarmup(next, at - 1000)
    m.startExercise(next, E, at - 1000)
    m.editDraft(next, E, 1, { weight: '25', reps: '8' })
    m.completeSet(next, E, 1, at)
  })
  assert.ok(allExercisesResolved(workout))
  const stopped = sessionTimers(workout, at).workoutMs
  workout = JSON.parse(JSON.stringify(workout))
  assert.ok(localWorkout(workout))
  assert.equal(sessionTimers(workout, at + 5000).workoutMs, stopped)

  const plan = { kind: 'TREADMILL', name: '러닝', targetSeconds: 600, targetDistanceKm: null, intensity: null, inclinePercent: null, resistance: null }
  workout = timed(workout, at + 5000, next => {
    m.addCardio(next, plan)
    m.startExercise(next, next.currentExerciseId, at + 5000)
  })
  assert.equal(allExercisesResolved(workout), false)
  assert.equal(sessionTimers(workout, at + 7000).workoutMs, stopped + 2000)

  workout = timed(workout, at + 8000, next => m.completeCardio(next, next.currentExerciseId, at + 8000))
  assert.ok(allExercisesResolved(workout))
  assert.equal(sessionTimers(workout, at + 12000).workoutMs, stopped + 3000)
  workout = timed(workout, at + 12000, next => intendFinish(next, at + 12000))
  assert.equal(workout.finish.endedAt, new Date(at + 12000).toISOString())
  assert.equal(sessionTimers(workout, at + 15000).workoutMs, stopped + 3000)
  assert.deepEqual(workout.finish.snapshot.timeline.phases.filter(p => p.phase === 'COMPLETED_WAIT').map(p => Date.parse(p.endedAt) - Date.parse(p.startedAt)), [5000, 4000])
})
test('completed cardio prepares the next activity without starting its clock or finishing the session',()=>{
  let w=cardio(), first=w.currentExerciseId
  w=change(w,x=>m.addCardio(x,{...x.snapshot.appliedPlan.cardioActivities[0].plan,name:'두 번째 유산소'}))
  const next=w.currentExerciseId
  w=change(w,x=>{x.currentExerciseId=first;x.warmupCompleted=true;m.startExercise(x,first,at)})
  w=change(w,x=>{m.completeCardio(x,first,at+2000);m.advanceAfterCompletion(x,first)})
  assert.equal(w.currentExerciseId,next)
  assert.equal(w.timers[next],undefined)
  assert.equal(m.preparationCompletedAt(w,next),new Date(at+2000).toISOString())
  w=change(w,x=>m.startExercise(x,next,at+5000))
  assert.equal(m.elapsed(w.timers[next],at+6000),1000)
  w=change(w,x=>{m.completeCardio(x,next,at+6000);m.advanceAfterCompletion(x,next)})
  assert.equal(w.currentExerciseId,next)
  assert.equal(w.finish,undefined)
})
test('finishing warmup stores the first preparation anchor once and keeps it through reopening',()=>{
  let w=change(local(),x=>m.completeWarmup(x,at))
  assert.equal(w.localRevision,'0')
  w=change(w,x=>m.completeWarmup(x,at+3000))
  const restored=JSON.parse(JSON.stringify(w))
  assert.ok(localWorkout(restored))
  assert.equal(m.exercisePreparationStartedAt(restored,E),new Date(at).toISOString())
  assert.equal(m.weightStarted(restored,E),false)
  assert.equal('warmupCompletedAt' in restored.snapshot,false)
})
test('last weight retains the finish/continue choice and the original cardio preparation time',()=>{
  let w=cardio(), target=w.currentExerciseId
  w=change(w,x=>{
    x.currentExerciseId=E
    m.completeWarmup(x,at)
    m.startExercise(x,E,at)
    m.updateTargets(x,E,1,8,10)
    m.editDraft(x,E,1,{weight:'0',reps:'8'})
    m.completeSet(x,E,1,at+1000)
    m.advanceAfterCompletion(x,E)
  })
  assert.equal(w.currentExerciseId,E)
  assert.deepEqual(w.snapshot.cardioResults,[])
  assert.equal(w.finish,undefined)
  w=change(w,x=>{x.currentExerciseId=target})
  const restored=structuredClone(w)
  assert.equal(m.exercisePreparationStartedAt(restored,target),new Date(at+1000).toISOString())
  delete restored.preparationFrom
  assert.equal(m.exercisePreparationStartedAt(restored,target),new Date(at+1000).toISOString(),'saved completion evidence recovers an absent local anchor')
  assert.equal(restored.timers[target],undefined)
  w=change(w,x=>m.startExercise(x,target,at+5000))
  assert.equal(m.preparationCompletedAt(w,target),undefined)
  assert.equal(w.timers[target].startedAt,new Date(at+5000).toISOString())
})

test('home uses current applied plan and local progress only for the active session and writer',()=>{
  const server=session()
  let w=set(m.createLocalWorkout(server,policy))
  w=change(w,x=>{x.warmupCompleted=true;m.addWeight(x,EXERCISE,'임시 종목');m.updateTargets(x,E,4,8,10)})
  const active=activeWorkoutProgress(server,w,[])
  assert.equal(active.status(at),'임시 종목 · 시작 전')
  assert.equal(active.completedSets,1)
  assert.deepEqual(active.weights.map(p=>p.setCount),[4,3])
  assert.equal(activeWorkoutProgress(server,{...w,writerEpoch:'9'},[]).weights.length,1)
  assert.equal(activeWorkoutProgress(server,{...w,dataGeneration:'9'},[]).status(at),'')
})
test('the persisted rest map retains the original deadline and rejects a mismatched slot or obsolete document',()=>{
  const workout=set(local())
  const stored=JSON.parse(JSON.stringify(workout))
  const rest=m.exerciseRest(workout,E)
  assert.ok(localWorkout(stored))
  assert.deepEqual(m.exerciseRest(stored,E),rest)
  assert.equal(m.restRemaining(stored,at+1001,E),rest.seconds-1)
  assert.equal(localWorkout({...stored,rests:{[OTHER]:rest}}),false)
  assert.equal(localWorkout({...stored,rest:null}),false)
  delete stored.rests
  assert.equal(localWorkout(stored),false)
})
test('completion success waits for durable commit: no optimistic completion, rest or revision',async()=>{
  const e=await editor(), disk=gate();e.gate(disk)
  const saving=e.c.change(x=>{m.editDraft(x,E,1,{reps:'8',weight:'0'});m.completeSet(x,E,1,at)})
  await settle();assert.equal(e.c.getSnapshot().workout.snapshot.performedSets.length,0);assert.equal(e.c.getSnapshot().workout.localRevision,'0');assert.equal(m.exerciseRest(e.c.getSnapshot().workout),undefined)
  disk.resolve();assert.equal(await saving,true);assert.equal(e.c.getSnapshot().workout.snapshot.performedSets.length,1);assert.equal(e.stored().localRevision,'1');e.c.stop()
})
test('IndexedDB failure leaves completion, rest and revision unconfirmed while retaining input draft',async()=>{
  const e=await editor();e.c.draft(E,1,{weight:'00062.500000',reps:'9'});await e.c.settled();e.fail(true)
  assert.equal(await e.c.complete(x=>m.completeSet(x,E,1,at)),false)
  assert.equal(e.c.getSnapshot().workout.snapshot.performedSets.length,0);assert.equal(e.stored().localRevision,'0');assert.equal(e.stored().drafts[E+':1'].weight,'00062.500000');assert.equal(m.exerciseRest(e.c.getSnapshot().workout),undefined);e.c.stop()
})
test('queued repetition drafts publish their save status and keep newer input through older commits',async()=>{
  const e=await editor(), disk=gate(), snapshots=[]
  e.gate(disk)
  const unsubscribe=e.c.subscribe(()=>snapshots.push(e.c.getSnapshot()))
  e.c.draft(E,1,{weight:'60',reps:'9'})
  e.c.draft(E,1,{weight:'60',reps:'10'})
  await settle()
  assert.equal(e.c.getSnapshot().pending,2)
  assert.equal(e.c.getSnapshot().drafts[E+':1'].reps,'10')
  disk.resolve();await e.c.settled()
  assert.ok(snapshots.every(state=>state.pending > 0 || !state.unsavedDrafts))
  assert.equal(snapshots.find(state=>state.workout.drafts[E+':1']?.reps==='9').drafts[E+':1'].reps,'10')
  assert.equal(e.stored().drafts[E+':1'].reps,'10')
  assert.equal(e.stored().localRevision,'0')
  unsubscribe();e.c.stop()
})
test('stepping a local repetition draft leaves other slots, completed facts and rest untouched until explicit completion',async t=>{
  t.mock.method(Date,'now',()=>at)
  const e=await editor()
  t.after(()=>e.c.stop())
  e.c.draft(E,2,{weight:'61.3',reps:'7'})
  await e.c.settled()
  const before=e.stored()

  let reps='10'
  for(const step of [1,1,-1]){
    reps=adjustRepsDraft(reps,step)
    e.c.draft(E,1,{weight:'62.5',reps})
  }
  await e.c.settled()
  const drafted=e.stored()
  assert.equal(drafted.drafts[E+':1'].reps,'11')
  assert.deepEqual(drafted.drafts[E+':2'],before.drafts[E+':2'])
  assert.deepEqual(drafted.snapshot,before.snapshot)
  assert.equal(drafted.localRevision,before.localRevision)
  assert.equal(m.exerciseRest(drafted,E),undefined)

  assert.ok(await e.c.complete(w=>m.completeSet(w,E,1,at)))
  const completed=e.stored().snapshot.performedSets[0]
  assert.equal(completed.reps,11)
  assert.equal(m.exerciseRest(e.stored(),E)?.ordinal,1)
  assert.ok(await e.c.complete(w=>m.undoSet(w,completed.id)))
  e.c.draft(E,1,{reps:adjustRepsDraft(e.stored().drafts[E+':1'].reps,-1)})
  await e.c.settled()
  assert.equal(m.exerciseRest(e.stored(),E),undefined)
  assert.ok(await e.c.complete(w=>m.completeSet(w,E,1,at+1)))
  assert.equal(e.stored().snapshot.performedSets[0].reps,10)
  assert.deepEqual(e.stored().drafts[E+':2'],before.drafts[E+':2'])
})
test('failed unsaved draft cannot complete older values; retry preserves multiple slot inputs',async()=>{
  const e=await editor();e.fail(true);e.c.draft(E,1,{weight:'65.',reps:'9'});await e.c.settled()
  e.fail(false);e.c.draft(E,2,{weight:'60',reps:'10'});await e.c.settled();assert.equal(e.c.getSnapshot().unsavedDrafts,true)
  await e.c.retryDrafts();assert.equal(e.c.getSnapshot().unsavedDrafts,false);assert.equal(e.stored().drafts[E+':1'].weight,'65.')
  e.fail(true);e.c.draft(E,1,{weight:'67.5',reps:'11'});await e.c.settled();assert.equal(await e.c.complete(x=>m.completeSet(x,E,1,at)),false)
  assert.equal(e.stored().snapshot.performedSets.length,0);e.fail(false);assert.equal(await e.c.complete(x=>m.completeSet(x,E,1,at)),true)
  assert.equal(e.stored().snapshot.performedSets[0].weightKg,'67.5');e.c.stop()
})
test('cardio drafts survive failed saves and navigation, and exit waits for all queued input',async()=>{
  const w=cardio(), c=w.currentExerciseId
  const e=await editor({store:{openLocal:async()=>structuredClone(w)}})
  // Seed the test store with the same checkpoint before testing write failures.
  let stored=structuredClone(w), failed=true, disk=gate()
  e.store.saveLocal=async(next,expected,guard)=>{if(disk)await disk.promise;if(failed)throw new LocalStoreError();assert.equal(expected,stored.editVersion);assert.ok(guard());stored=structuredClone(next)}
  e.c.cardioDraft(c,{distance:'0001.250000',bpm:'120'});await settle()
  let exited=false;const flushing=e.c.flushDrafts().then(value=>{exited=true;return value})
  await settle();assert.equal(exited,false);disk.resolve();assert.equal(await flushing,false)
  assert.equal(e.c.getSnapshot().cardioDrafts[c].distance,'0001.250000');assert.equal(e.c.getSnapshot().unsavedDrafts,true)
  disk=null;failed=false;assert.equal(await e.c.flushDrafts(),true);assert.equal(stored.timers[c].distance,'0001.250000');assert.equal(stored.timers[c].bpm,'');assert.equal(e.c.getSnapshot().unsavedDrafts,false);e.c.stop()
})
test('queued completions serialize against the last commit with strictly increasing revision',async()=>{
  const e=await editor();const results=await Promise.all([1,2,3,4].map(n=>e.c.change(x=>{m.editDraft(x,E,n,{weight:'0',reps:String(n)});m.completeSet(x,E,n,at+n)})))
  assert.deepEqual(results,[true,true,true,true]);assert.equal(e.stored().localRevision,'4');assert.equal(e.stored().snapshot.performedSets.length,4);e.c.stop()
})
test('logout/auth boundary during a pending write stops commit success and keeps the existing owner data',async()=>{
  const e=await editor(), disk=gate();e.gate(disk);const saving=e.c.change(x=>{m.editDraft(x,E,1,{weight:'0',reps:'8'});m.completeSet(x,E,1,at)})
  await settle();e.allow(false);disk.resolve();assert.equal(await saving,false);assert.equal(e.stored().snapshot.performedSets.length,0);assert.equal(e.c.getSnapshot().writable,false);e.c.stop()
})
test('unsupported locks and a second tab both remain read only without optimistic fallback',async()=>{
  assert.equal(await acquireEditor(local(),null),null)
  for(const acquire of [async()=>null,async()=>({held:()=>false,release(){}})]){
    const e=await editor({acquire});assert.equal(e.c.getSnapshot().writable,false);assert.equal(await e.c.change(x=>m.updateTargets(x,E,4,6,10)),false);assert.equal(e.stored().localRevision,'0');e.c.stop()
  }
  assert.equal(editorLockName(local()),editorLockName({...local(),writerEpoch:'9',editorDeviceId:OTHER}))
  assert.notEqual(editorLockName(local()),editorLockName({...local(),dataGeneration:'1'}));assert.notEqual(editorLockName(local()),editorLockName({...local(),userId:OTHER}))
})
test('an edit lock that ends unnoticed turns the screen read-only so the workout can be reopened', async () => {
  let held = true
  const e = await editor({ acquire: async () => { held = true; return { held: () => held, release() { held = false } } } })
  assert.equal(await e.c.change(w => m.editDraft(w, E, 1, { reps: '8' })), true)
  const before = structuredClone(e.stored())
  held = false
  assert.equal(await e.c.change(w => m.editDraft(w, E, 1, { reps: '9' })), false)
  assert.equal(e.c.getSnapshot().writable, false)
  assert.deepEqual(e.stored(), before)
  await e.c.open(session(), policy)
  assert.equal(e.c.getSnapshot().writable, true)
  assert.equal(await e.c.change(w => m.editDraft(w, E, 1, { reps: '9' })), true)
  e.c.stop()
})
test('a preserved read-only workout reacquires editing and can finish after the other window releases its lock',async()=>{
  let occupied=true
  const e=await editor({acquire:async()=>occupied?null:{held:()=>true,release(){}}})
  const before=structuredClone(e.stored())
  assert.deepEqual(e.c.getSnapshot().openFailure,{kind:'lock',preserved:true})
  assert.equal(await e.c.change(w=>m.updateTargets(w,E,4,6,10)),false)
  assert.deepEqual(e.stored(),before)
  occupied=false
  await e.c.open(session(),policy)
  assert.equal(e.c.getSnapshot().writable,true)
  assert.equal(e.c.getSnapshot().openFailure,null)
  assert.deepEqual(e.stored(),before)
  assert.equal(await e.c.change(w=>m.editDraft(w,E,1,{reps:'8'})),true)
  assert.equal(await e.c.finish(Date.now()),true)
  assert.ok(e.stored().finish)
  e.c.stop()
})
test('a clock set back slightly continues from the last measured moment, and a larger change never blocks opening', async context => {
  const now = Date.parse(session().startedAt) + 600_000
  let clock = now
  context.mock.method(Date, 'now', () => clock)
  const e = await editor({ acquire: async () => ({ held: () => true, release() {} }) })
  assert.equal(await e.c.change(w => m.editDraft(w, E, 1, { reps: '8' })), true)
  const through = e.stored().snapshot.timeline.throughAt
  clock = now - 120_000
  assert.equal(await e.c.change(w => m.editDraft(w, E, 1, { reps: '9' })), true)
  assert.equal(e.stored().snapshot.timeline.throughAt, through)
  clock = now - 3_600_000
  assert.equal(await e.c.change(w => m.editDraft(w, E, 1, { reps: '10' })), false)
  assert.equal(e.stored().drafts[E + ':1'].reps, '9')
  await e.c.open(session(), policy)
  assert.equal(e.c.getSnapshot().writable, true)
  e.c.stop()
})
test('StrictMode setup-cleanup-setup cannot revive an obsolete acquisition or lose the active lease',async()=>{
  let stored=local(), held=false
  const acquire=async()=>{assert.equal(held,false);held=true;return{held:()=>held,release(){held=false}}}
  const c=new LocalWorkoutController({readLocal:async()=>stored,openLocal:async()=>stored,saveLocal:async v=>{stored=v}},()=>true,acquire)
  const first=c.open(session(),policy);c.stop();const second=c.open(session(),policy);await Promise.all([first,second]);assert.equal(c.getSnapshot().writable,true);c.stop();assert.equal(held,false)
})
test('reopening a sealed finish with a weight clock preserves the document and the fixed request',async()=>{
  let stored=set(local())
  checkpointSessionClock(stored, at + 2)
  stored=change(stored,w=>intendFinish(w,at+3))
  sealFinish(stored)
  const original=structuredClone(stored)
  const store={readLocal:async()=>structuredClone(stored),openLocal:async()=>structuredClone(stored),saveLocal:async next=>{
    if (stored.finish) throw new LocalWriteBlocked()
    stored=next
  }}
  const controller=new LocalWorkoutController(store,()=>true,async()=>({held:()=>true,release(){}}))
  await controller.open(session(),policy)
  assert.equal(controller.getSnapshot().issue,null)
  assert.deepEqual(controller.getSnapshot().workout,original)
  assert.deepEqual(stored,original)
  controller.stop()
})
test('manual reopen waits for the previous asynchronous lock release before acquiring again',async()=>{
  const released=gate()
  let held=false, acquired=0
  const store={readLocal:async()=>local(),openLocal:async()=>local(),saveLocal:async()=>{}}
  const controller=new LocalWorkoutController(store,()=>true,async()=>{
    assert.equal(held,false)
    acquired++;held=true
    return {held:()=>held,release:async()=>{await released.promise;held=false}}
  })
  await controller.open(session(),policy)
  const reopening=controller.open(session(),policy)
  await settle()
  assert.equal(acquired,1)
  released.resolve()
  await reopening
  assert.equal(acquired,2)
  assert.equal(controller.getSnapshot().writable,true)
  controller.stop()
})
test('workout expiry is an in-memory local capability; explicit logout and account change revoke it',async()=>{
  let owner=USER, expired=false
  const api={session:async()=>owner?{userId:owner}:null,refreshCsrf:async()=>{},workoutRequest:async()=>{if(expired)throw new AuthError('AUTHENTICATION_REQUIRED',401);return{status:200,data:{}}},logout:async()=>{owner=null}}
  const auth=new AuthController(api,()=>at,()=>{});await auth.start();expired=true
  await assert.rejects(()=>auth.workoutRequest(USER,'/api/v1/workout-sessions/active','GET',undefined,new AbortController().signal))
  assert.equal(auth.getSnapshot().localWorkoutUserId,USER);assert.equal(auth.getSnapshot().status,'unavailable')
  owner=OTHER;await auth.restore();assert.equal(auth.getSnapshot().localWorkoutUserId,null);assert.equal(auth.getSnapshot().userId,OTHER)
  owner=USER;await auth.restore();await auth.logout();assert.equal(auth.getSnapshot().localWorkoutUserId,null)
  await auth.restore();assert.equal(auth.getSnapshot().localWorkoutUserId,null)
})
test('cross-tab logout revokes access immediately; a later null session does not grant local access',async()=>{
  let owner=USER
  const auth=new AuthController({session:async()=>owner?{userId:owner}:null,refreshCsrf:async()=>{}},()=>at,()=>{})
  await auth.start();auth.invalidateLocalWorkoutAccess();assert.equal(auth.getSnapshot().userId,null);assert.equal(auth.getSnapshot().localWorkoutUserId,null)
  owner=null;await auth.restore();assert.equal(auth.getSnapshot().localWorkoutUserId,null)
})
test('OTP reauthentication clears expired local access for both the same account and a different account',async()=>{
  for(const nextOwner of [USER,OTHER]){
    let owner=USER
    const api={session:async()=>owner?{userId:owner}:null,refreshCsrf:async()=>{},workoutRequest:async()=>{throw new AuthError('AUTHENTICATION_REQUIRED',401)},requestOtp:async()=>({challengeId:OTHER,localCode:false}),verifyOtp:async()=>{owner=nextOwner}}
    const auth=new AuthController(api,()=>at,()=>{},undefined,undefined,async()=>OTHER);await auth.start();await assert.rejects(()=>auth.workoutRequest(USER,'/api/v1/workout-sessions/active','GET',undefined,new AbortController().signal))
    owner=null;await auth.restore();assert.equal(auth.getSnapshot().localWorkoutUserId,USER)
    await auth.requestOtp('fixture@example.test');await auth.verifyOtp('123456')
    assert.equal(auth.getSnapshot().status,'authenticated');assert.equal(auth.getSnapshot().userId,nextOwner);assert.equal(auth.getSnapshot().localWorkoutUserId,null)
  }
})
test('operational local editor imports neither demo model/storage nor a snapshot sender',()=>{
  for(const name of ['model.ts','controller.ts','LocalWorkoutScreen.tsx','types.ts','validation.ts','lock.ts']){
    const source=readFileSync(new URL('../src/features/workout-local/'+name,import.meta.url),'utf8')
    assert.doesNotMatch(source,/workout\/(?:model|storage|useWorkout|cardio)|overload\.core\.v1|localStorage\s*[.[]|(?:api|transport)\.(?:snapshot|finish)\(|\bfetch\(/)
  }
})

test('last planned set removes rest without manufacturing another completed set',()=>{
  let w=change(local(),x=>m.updateTargets(x,E,1,6,10));w=set(w)
  assert.equal(m.exerciseRest(w),undefined);assert.equal(w.snapshot.performedSets.length,1)
})

test('assistance metadata survives restoration and stays outside the snapshot write contract', () => {
  const server = session()
  server.initialPlan.weightExercises[0].loadType = 'STACK'
  server.snapshot.state.appliedPlan.weightExercises[0].loadType = 'STACK'
  server.loadSemanticsByExercise = { [E]: 'ASSISTANCE' }
  const w = set(m.createLocalWorkout(server, policy), 1, '8', '50')
  const restored = JSON.parse(JSON.stringify(w))
  assert.ok(localWorkout(restored))
  assert.equal(restored.loadSemanticsByExercise[E], 'ASSISTANCE')
  const request = JSON.parse(syncRequest(restored))
  assert.equal(request.loadSemanticsByExercise, undefined)
  assert.equal(request.performedSets[0].weightKg, '50')
  assert.equal(setVolume(request.performedSets[0], 'ASSISTANCE'), '0')
  assert.equal(setVolume(request.performedSets[0], 'RESISTANCE'), '400')
  const replaced = change(local(), x => m.replaceWeight(x, E, OTHER, '어시스트 풀업', id, 'ASSISTANCE'))
  assert.equal(replaced.loadSemanticsByExercise[replaced.currentExerciseId], 'ASSISTANCE')
  assert.equal(replaced.snapshot.appliedPlan.weightExercises[0].loadType, 'STACK')
  assert.throws(() => change(replaced, x => m.changeEquipment(x, replaced.currentExerciseId, { manufacturerId: null, loadType: 'PLATE' })))
})
