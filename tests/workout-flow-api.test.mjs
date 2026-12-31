import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flowWeights, flowCardio, inputDraft, isWeightDone, plannedOrdinals, weightLookup } from '../src/features/workout-local/flow-data.ts'
import { suggestedReps } from '../src/features/workout/reps.ts'
import { latestRestForAudio, createLocalWorkout, addWeight, changeEquipment, changeWeight, editDraft, completeSet, undoSet, addCardio, timerAction } from '../src/features/workout-local/model.ts'
import { summaryData, setVolume } from '../src/features/workout-online/summary-data.ts'
import { localWorkout } from '../src/features/workout-local/validation.ts'
import { saveMessages, workoutSaveLocations, workoutSaveStatus } from '../src/features/workout-local/save-status.ts'
import { roundWeightToLoadStep } from '../src/features/workout-online/approval-weight.ts'
import { cardioCompletionInput } from '../src/features/workout-local/completion-input.ts'
import { readRestTestMode } from '../src/features/workout-flow/useRestTestMode.ts'
import { deviceValues } from '../src/features/settings/device-values.ts'
import { session, deloadSession, bootstrap, SESSION_EXERCISE as E, EXERCISE, OTHER } from './fixtures/workout-online-data.mjs'
const local=()=>createLocalWorkout(session(),bootstrap.settings)
const state=w=>({workout:w,drafts:{},cardioDrafts:{},writable:true})
const at=Date.parse(session().startedAt)+1000
const suggestion=(workout,id,sets,weightKg='42.123456')=>{
  const {key,sourcePlacementId}=weightLookup(workout,id)
  const closed={sessionId:session().id,endedAt:new Date(at).toISOString()}
  return new Map([[key,{status:'ready',value:{key,latestWeight:{...closed,performedSetId:OTHER,weightKg},
    previousRepetitions:{...closed,sessionExerciseId:E,sourcePlacementId,sets}}}]])
}
test('WORK B rounds weights to the nearest adjustment step with exact ties rounded up', () => {
  for (const [value, loadType, expected] of [
    ['11', 'PLATE', '10'], ['61', 'PLATE', '60'], ['62', 'STACK', '62.5'],
    ['61.249999', 'STACK', '60'], ['61.25', 'STACK', '62.5'], ['62.499999', 'DUMBBELL', '62'],
    ['62.5', 'DUMBBELL', '63'], ['62.5', null, '63'], ['0', 'PLATE', '0'], ['999.999999', 'STACK', '1000'],
  ]) assert.equal(roundWeightToLoadStep(value, loadType), expected, `${value} kg / ${loadType}`)
})

test('the save panel separates this device from the server and names each problem once',()=>{
  const workout=local(), editor={...state(workout),pending:0,unsavedDrafts:false}
  const unsent={...workout,localRevision:'1'}
  const at=(patch,...rest)=>{ const {device,server}=workoutSaveLocations({...editor,...patch},...rest); return [device,server] }
  assert.deepEqual(at({}),['saved','saved'])
  assert.deepEqual(at({workout:unsent}),['saved','queued'])
  assert.deepEqual(at({workout:unsent,pending:1}),['saving','queued'])
  assert.deepEqual(at({unsavedDrafts:true}),['failed','unsent'])
  assert.deepEqual(at({unsavedDrafts:true,pending:1}),['saving','saved'])
  assert.deepEqual(at({issue:'로컬 저장 오류'}),['failed','unsent'])
  assert.deepEqual(at({writable:false,issue:'다른 창 편집 중',openFailure:{kind:'lock',preserved:true}}),['readonly','saved'])
  assert.deepEqual(at({writable:false,issue:'편집 권한 확인'}),['check','saved'])
  assert.deepEqual(at({workout:unsent,syncStatus:'SENDING'}),['saved','saving'])
  assert.deepEqual(at({workout:unsent,syncStatus:'RECOVERING',syncIssue:'확인 중'}),['saved','recovering'])
  assert.deepEqual(at({workout:unsent,syncStatus:'WAITING',syncIssue:'결과 미확인'}),['saved','check'])
  assert.deepEqual(at({syncStatus:'READ',syncIssue:'조회 실패'}),['saved','saved'])
  assert.deepEqual(at({writable:false,syncStatus:'OTHER'}),['saved','other'])
  assert.deepEqual(at({},false,true),['saved','disconnected'])
  assert.deepEqual(at({workout:{...workout,approvalResults:[{status:'PENDING'}]}}),['saved','approval'])
  assert.deepEqual(at({workout:{...unsent,finish:{ack:{}}}}),['saved','saved'])

  const titles=(patch,options={})=>saveMessages({...editor,...patch},options).map(message=>message.title)
  assert.deepEqual(titles({}),[])
  assert.deepEqual(titles({workout:unsent}),[],'the two locations already explain a queued record')
  assert.deepEqual(titles({unsavedDrafts:true}),['입력을 저장하지 못했어요'])
  assert.deepEqual(titles({unsavedDrafts:true,pending:1}),[],'an edit being stored is not a failure')
  assert.deepEqual(titles({syncStatus:'CHECK',syncIssue:'같은 이유예요. 다시 확인해 주세요.'},{finish:'같은 이유예요. 다시 확인해 주세요.'}),['같은 이유예요'])
  assert.deepEqual(saveMessages(editor,{localOnly:true,accountIssue:'인터넷 연결을 확인해 주세요.'}),
    [{title:'인터넷 연결을 확인해 주세요',reason:'운동 기록은 이 기기에 남아 있어요.',error:true}])
  assert.deepEqual(saveMessages({...editor,syncStatus:'RECOVERING',syncIssue:'저장 결과를 다시 확인하고 있어요.'},{}),
    [{title:'저장 결과를 다시 확인하고 있어요',reason:undefined,error:false}],'a check in progress is not an error')
  assert.deepEqual(titles({},{localOnly:true}),['로그인 상태를 확인해 주세요'])
  assert.deepEqual(saveMessages({...editor,issue:'2.5 kg으로 바꾸지 못했어요. 다시 시도해 주세요.'},{localIssue:'2.5 kg으로 바꾸지 못했어요. 다시 시도해 주세요.'}),
    [{title:'2.5 kg으로 바꾸지 못했어요',reason:'다시 시도해 주세요.',error:true}])
})

test('save status distinguishes durable drafts, unconfirmed requests and acknowledged finish',()=>{
  const workout=local(), editor={...state(workout),pending:0,unsavedDrafts:false}
  assert.equal(workoutSaveStatus({...editor,syncStatus:'WAITING'},false),'saved')
  assert.equal(workoutSaveStatus({...editor,syncStatus:'READ',syncIssue:'조회 실패'},false),'saved')
  assert.equal(workoutSaveStatus({...editor,syncStatus:'READ',syncIssue:'이전 조회 실패',workout:{...workout,localRevision:'1'}},false),'waiting')
  assert.equal(workoutSaveStatus({...editor,syncStatus:'APPROVAL'},false),'saved')
  assert.equal(workoutSaveStatus({...editor,workout:{...workout,editVersion:'1'}},false),'saved')
  assert.equal(workoutSaveStatus({...editor,pending:1,unsavedDrafts:true},false),'saving')
  assert.equal(workoutSaveStatus({...editor,unsavedDrafts:true},false),'failed')
  assert.equal(workoutSaveStatus({...editor,writable:false,openFailure:{kind:'lock',preserved:true},issue:'다른 창 편집 중'},false),'readonly')
  assert.equal(workoutSaveStatus({...editor,pending:1,issue:'로컬 저장 오류'},false),'failed')
  assert.equal(workoutSaveStatus({...editor,syncStatus:'SENDING'},false),'saving')
  assert.equal(workoutSaveStatus({...editor,workout:{...workout,localRevision:'1'}},false),'waiting')
  assert.equal(workoutSaveStatus({...editor,workout:{...workout,pendingSnapshot:{rejected:true}}},false),'failed')
  assert.equal(workoutSaveStatus({...editor,syncIssue:'결과 미확인',syncStatus:'WAITING'},false),'check')
  assert.equal(workoutSaveStatus({...editor,syncStatus:'OTHER',pending:1},false),'readonly')
  assert.equal(workoutSaveStatus(editor,true),'saving')
  assert.equal(workoutSaveStatus({...editor,workout:{...workout,finish:{endedAt:session().startedAt}}},false),'waiting')
  assert.equal(workoutSaveStatus({...editor,workout:{...workout,finish:{ack:{}}},syncIssue:'요약 조회 실패'},false),'saved')
})
test('cardio validation keeps optional measurements and explains invalid actual input',()=>{
  const draft={distance:'',speed:'',bpm:'',correctedSeconds:null}
  assert.equal(cardioCompletionInput(draft,'TREADMILL',1000).distanceKm,null)
  assert.throws(()=>cardioCompletionInput(draft,'TREADMILL',0),/운동 시간을 기록해 주세요/)
  assert.throws(()=>cardioCompletionInput({...draft,distance:'0.0001'},'TREADMILL',1000),/거리는 0\.1~200km로/)
  assert.deepEqual(cardioCompletionInput({...draft,speed:'12',speedSource:'manual'},'TREADMILL',300000).measurement,
    {actualSpeedKmh:'12',distanceSource:null,actualInclinePercent:null})
  assert.equal(cardioCompletionInput({...draft,speed:'12',speedSource:'manual'},'TREADMILL',300000).distanceKm,null)
  for (const bpm of ['140', '301']) {
    assert.equal(cardioCompletionInput({...draft,bpm},'TREADMILL',1000).averageBpm, null)
  }
})
test('applied order and stable exercise IDs survive mapping, completion and navigation',()=>{
  let w=local();addWeight(w,EXERCISE,'추가',()=>OTHER)
  w.snapshot.appliedPlan.weightExercises.reverse();w.currentExerciseId=E
  editDraft(w,E,1,{reps:'8'});completeSet(w,E,1,at)
  assert.deepEqual(flowWeights(state(w)).map(e=>e.id),[OTHER,E])
  assert.equal(w.currentExerciseId,E);assert.equal(flowWeights(state(w))[1].sets[0].result.reps,8)
  assert.equal(isWeightDone(flowWeights(state(w))[1]),false)
})
test('only newly started rest uses the 12-second override and the configured bands stay intact', () => {
  const policy = bootstrap.settings.rest
  for (const [maxReps, duration, middleAt] of [[5, 210, 60], [6, 180, 20], [10, 180, 30], [11, 120, 20], [15, 120, 30], [16, 90, 20]]) {
    const w = createLocalWorkout(session())
    const plan = w.snapshot.appliedPlan.weightExercises[0]
    plan.minReps = Math.min(plan.minReps, maxReps)
    plan.maxReps = maxReps
    plan.setCount = 4
    for (const [ordinal, testMode, seconds] of [[1, false, duration], [2, true, 12], [3, false, duration], [4, true, 0]]) {
      const now = at + 240000 * ordinal
      editDraft(w, E, ordinal, {reps: '8'})
      completeSet(w, E, ordinal, now, undefined, { testMode, middleAt }, policy)
      const rest = w.rests[E]
      assert.equal(rest?.seconds ?? 0, seconds)
      if (rest) {
        assert.equal(Date.parse(rest.endsAt) - now, seconds * 1000)
        assert.equal(rest.middleAt, testMode ? 10 : middleAt)
        assert.ok(localWorkout(structuredClone(w)))
      }
      assert.equal(w.restPolicy, undefined)
    }
    assert.ok(localWorkout(w))
  }
})
test('rest creation reads the current account, tier and generation in general and deload workouts', t => {
  const stored = new Map()
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: key => stored.get(key) ?? null },
  })
  t.after(() => {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage)
    else delete globalThis.localStorage
  })
  for (const start of [session, deloadSession]) {
    stored.clear()
    const workout = createLocalWorkout(start())
    const { userId, dataGeneration } = workout
    const testAccount = { status: 'authenticated', userId, tier: 'TEST' }
    const key = `overload.rest-test-mode.v2:${userId}:${dataGeneration}`
    const publicDemo = { ...testAccount, publicDemoDeviceId: crypto.randomUUID() }
    stored.set(`overload.rest-test-mode.v1:${userId}:${dataGeneration}`, 'true')
    assert.equal(readRestTestMode(workout, testAccount), false)
    assert.equal(readRestTestMode(workout, publicDemo), false)
    stored.set(key, 'true')
    assert.equal(readRestTestMode(workout, publicDemo), false)
    deviceValues(publicDemo.publicDemoDeviceId).setItem(key, 'true')
    const normal = bootstrap.settings.rest.find(band => workout.snapshot.appliedPlan.weightExercises[0].maxReps >= band.minReps
      && (band.maxReps === null || workout.snapshot.appliedPlan.weightExercises[0].maxReps <= band.maxReps)).seconds
    for (const [auth, seconds] of [
      [testAccount, 12],
      [{ ...testAccount, tier: 'FREE' }, normal],
      [{ ...testAccount, tier: 'PLUS' }, normal],
      [{ ...testAccount, tier: 'DEMO' }, normal],
      [{ ...testAccount, tier: undefined }, normal],
      [publicDemo, 12],
      [{ ...testAccount, userId: OTHER }, normal],
      [{ ...testAccount, status: 'anonymous' }, normal],
      [testAccount, 12],
    ]) {
      const w = createLocalWorkout(start())
      editDraft(w, E, 1, { reps: '8' })
      completeSet(w, E, 1, at, undefined, { testMode: readRestTestMode(w, auth) }, bootstrap.settings.rest)
      assert.equal(w.rests[E].seconds, seconds)
    }
    assert.equal(readRestTestMode({ ...workout, dataGeneration: '1' }, testAccount), false)
  }
})
test('a settings update applies to the next rest and finishing a newer set retires the earlier audio anchor', () => {
  const w = createLocalWorkout(session())
  editDraft(w, E, 1, { reps: '8' })
  completeSet(w, E, 1, at, undefined, { sound: true, middle: true, middleAt: 30, volume: 70 }, bootstrap.settings.rest)
  const original = structuredClone(w.rests[E])
  const changed = [{ minReps: 1, maxReps: null, seconds: 0 }]
  assert.deepEqual(w.rests[E], original)
  addWeight(w, bootstrap.exercises[0].id, '다음 종목')
  const next = w.currentExerciseId
  editDraft(w, next, 1, { reps: '8' })
  completeSet(w, next, 1, at + 1000, undefined, { sound: false, volume: 100 }, changed)
  assert.equal(w.rests[next], undefined)
  assert.deepEqual(w.rests[E], original)
  assert.equal(latestRestForAudio(w), undefined)
  assert.ok(localWorkout(structuredClone(w)))
})
test('recent performance stays bound to equipment and preserves explicitly empty or pending input',()=>{
  const w=local(), previous=suggestion(w,E,[{ordinal:1,reps:9}])
  assert.equal(inputDraft(w,E,1,previous).reps,'9')
  editDraft(w,E,1,{reps:''});assert.equal(inputDraft(w,E,1,previous).reps,'')
  const view=flowWeights({...state(w),drafts:{[E+':1']:{weight:'62.',reps:'0011'}}},previous)[0]
  assert.equal(view.sets[0].draft.reps,'0011');assert.equal(view.sets[0].previous.reps,'9')
  changeEquipment(w,E,{manufacturerId:null,loadType:'BODYWEIGHT'})
  assert.equal(flowWeights(state(w),previous)[0].sets[0].previous,undefined)
})
test('repetition candidates round valid ranges and become facts only on completion',()=>{
  for (const [min,max,expected] of [[6,10,'8'],[6,9,'8'],[8,12,'10'],[10,15,'13'],[1,1,'1'],[2147483647,2147483647,'2147483647'],
    [null,null,'0'],[6,undefined,'0'],[10,6,'0'],[6.5,9,'0'],[0,9,'0'],[1,2147483648,'0']]) {
    assert.equal(suggestedReps(min,max),expected)
  }
  const w=local(), before=structuredClone(w)
  const view=flowWeights(state(w))[0]
  assert.equal(suggestedReps(view.min,view.max),'8')
  assert.equal(view.sets[0].draft.reps,'8')
  assert.equal(view.sets[0].repsInitial,true)
  assert.deepEqual(w,before)
  const value=inputDraft(w,E,1)
  editDraft(w,E,1,value)
  completeSet(w,E,1,at)
  assert.equal(w.snapshot.performedSets[0].reps,8)
  editDraft(w,E,2,{reps:'0'})
  assert.throws(()=>completeSet(w,E,2,at),/입력한 반복 횟수/)
})
test('restored and in-memory drafts retain priority when a pending lookup arrives',()=>{
  const w=local()
  const record=suggestion(w,E,[{ordinal:1,reps:6},{ordinal:2,reps:7}])
  editDraft(w,E,1,{reps:'9'})
  const pending=flowWeights(state(w),new Map([[weightLookup(w,E).key,{status:'pending'}]]))[0].sets
  assert.deepEqual(pending.map(s=>[s.draft.reps,s.repsPending]),[['9',false],['8',true],['8',true]])
  const latest={...state(w),drafts:{[E+':1']:{weight:'60',reps:'11'}}}
  const restored=flowWeights(latest,record)[0].sets
  assert.deepEqual(restored.map(s=>[s.draft.reps,s.repsPending]),[['11',false],['7',false],['8',false]])
  assert.equal(restored[0].previous.reps,'6')
  assert.equal(flowWeights(state(w),record)[0].sets[0].draft.reps,'9')
})
test('a weight edit leaves the same ordinal repetition eligible and missing ordinals use the plan',()=>{
  const w=local()
  editDraft(w,E,1,{weight:'0'})
  const previous=suggestion(w,E,[{ordinal:1,reps:12}])
  assert.equal(inputDraft(w,E,1,previous).weight,'0')
  assert.equal(inputDraft(w,E,1,previous).reps,'12')
  assert.equal(inputDraft(w,E,2,previous).reps,'8')
  const view=flowWeights(state(w),previous)[0]
  assert.equal(view.sets[0].repsInitial,true)
  assert.equal(view.sets[1].previous,undefined)
})
test('only an eligible new working weight accepts the lookup and requires a confirmed response before suggesting zero',()=>{
  const w=local()
  addWeight(w,EXERCISE,'추가',()=>OTHER)
  const id=OTHER
  const {key}=weightLookup(w,id)
  assert.equal(inputDraft(w,id,1).weight,'')
  assert.equal(inputDraft(w,id,1,new Map([[key,{status:'failed'}]])).weight,'')
  const none=new Map([[key,{status:'ready',value:{key,latestWeight:null,previousRepetitions:null}}]])
  assert.equal(inputDraft(w,id,1,none).weight,'0')
  assert.equal(inputDraft(w,id,1,suggestion(w,id,[{ordinal:1,reps:12}])).weight,'42.123456')
  assert.equal(w.snapshot.performedSets.length,0)
  const server = session()
  server.snapshot.state = structuredClone(w.snapshot)
  const reopened = createLocalWorkout(server,bootstrap.settings)
  assert.equal(reopened.weights[id].initial,true)
  assert.equal(inputDraft(reopened,id,1).weight,'')
  changeEquipment(reopened,id,{manufacturerId:null,loadType:'BODYWEIGHT'})
  assert.equal(reopened.weights[id].initial,true)
  assert.equal(inputDraft(reopened,id,1,suggestion(reopened,id,[{ordinal:1,reps:12}],'0')).weight,'0')
  assert.equal(flowWeights(state(w),suggestion(w,E,[{ordinal:1,reps:8}]))[0].working,w.weights[E].value)
  changeWeight(w,id,'39',false,at)
  const restored=structuredClone(w)
  assert.ok(localWorkout(restored))
  assert.equal(inputDraft(restored,id,1,suggestion(w,id,[{ordinal:1,reps:12}])).weight,'39')
  assert.equal(inputDraft(restored,id,1).weight,'39')
})
test('bodyweight uses the common working weight and preserves earlier sets across a progression change and restore',()=>{
  const server=session()
  Object.assign(server.initialPlan.weightExercises[0],{loadType:'BODYWEIGHT',approvedWeightKg:'0'})
  server.snapshot.state.appliedPlan.weightExercises[0].loadType='BODYWEIGHT'
  const w=createLocalWorkout(server,bootstrap.settings)
  for(const [ordinal,weight] of [[1,'0'],[2,'7.123456']]){
    if(ordinal===2) changeWeight(w,E,weight,true,at)
    const draft=inputDraft(w,E,ordinal)
    assert.equal(draft.weight,weight)
    editDraft(w,E,ordinal,draft)
    completeSet(w,E,ordinal,at+ordinal)
  }
  assert.deepEqual(w.snapshot.performedSets.map(set=>set.bodyweightLoad.additionalWeightKg),['0','7.123456'])
  const [first,second]=w.snapshot.performedSets
  assert.equal(first.weightContext.kind,'INITIAL_APPROVED')
  assert.equal(second.weightContext.requestId,w.snapshot.approvalRequests[0].id)
  server.snapshot.state=w.snapshot
  const restored=createLocalWorkout(server,bootstrap.settings)
  assert.equal(restored.weights[E].value,'7.123456')
  changeEquipment(restored,E,{manufacturerId:null,loadType:'PLATE'})
  assert.equal(inputDraft(restored,E,3).weight,'0')
  assert.deepEqual(restored.snapshot.performedSets,w.snapshot.performedSets)
})
test('sparse exclusions never renumber completed ordinals and huge counts stay bounded',()=>{
  const w=local();w.excludedSetOrdinals={[E]:[2]};w.snapshot.appliedPlan.weightExercises[0].setCount=2
  editDraft(w,E,3,{reps:'8'});completeSet(w,E,3,at)
  assert.deepEqual(plannedOrdinals(w,E),[1,3])
  w.snapshot.appliedPlan.weightExercises[0].setCount=100
  const view=flowWeights(state(w))[0];assert.equal(view.plannedCount,100)
  assert.equal(view.sets.length,21);assert.equal(isWeightDone(view),false);assert.ok(localWorkout(w))
})
test('the workout model and applied snapshot carry no equipment memo state',()=>{
  const w=local()
  assert.equal(Object.hasOwn(w,'equipmentMemos'),false)
  assert.equal(Object.hasOwn(w.snapshot,'equipmentMemos'),false)
  assert.equal(Object.hasOwn(flowWeights(state(w))[0],'memo'),false)
})
test('confirmed undo exposes original draft and a new completion uses a new UUID',()=>{
  const w=local();editDraft(w,E,1,{weight:'62.500000',reps:'0009'});completeSet(w,E,1,at,()=>OTHER)
  w.presence[OTHER]='SERVER_CONFIRMED';undoSet(w,OTHER)
  const row=flowWeights(state(w))[0].sets[0]
  assert.equal(row.result,undefined);assert.equal(row.draft.reps,'0009');assert.deepEqual(w.snapshot.deletedPerformedSetIds,[OTHER])
})
test('bodyweight volume uses explicit extra only and never loses decimal precision',()=>{
  const w=local();editDraft(w,E,1,{weight:'999.999999',reps:'999'});completeSet(w,E,1,at)
  const set=w.snapshot.performedSets[0]
  assert.equal(setVolume(set),'998999.999001')
  set.loadType='BODYWEIGHT'
  set.bodyweightLoad={additionalWeightKg:'0'};assert.equal(setVolume(set),'0')
  set.bodyweightLoad={additionalWeightKg:'0.000001'};assert.equal(setVolume(set),'0.000999')
})
test('server summary uses current evaluation, actual end and preserves skipped cardio as unperformed',()=>{
  const w=local();addCardio(w,{kind:'OUTDOOR',name:'걷기',targetSeconds:60,targetDistanceKm:null,intensity:null,inclinePercent:null,resistance:null},()=>OTHER)
  const server=session({status:'AUTO_CLOSED',closedAt:new Date(at).toISOString()});server.snapshot.state=w.snapshot
  server.snapshot.state.cardioResults=[{id:crypto.randomUUID(),sessionActivityId:OTHER,status:'SKIPPED',startedAt:null,occurredAt:new Date(at).toISOString(),result:null}]
  const mapped=summaryData(server)
  assert.equal(mapped.elapsed,undefined);assert.equal(mapped.whole,false);assert.equal(mapped.cardio[0].phase,'skipped')
  assert.equal(mapped.cardio[0].result,undefined);assert.equal(flowCardio(state(w),at)[0].phase,'skipped')
})

test('cardio START newer than the render clock cannot crash the approved UI',()=>{
  const w=local();addCardio(w,{kind:'OUTDOOR',name:'걷기',targetSeconds:60,targetDistanceKm:null,intensity:null,inclinePercent:null,resistance:null},()=>OTHER)
  timerAction(w,OTHER,'start',at)
  assert.equal(flowCardio(state(w),at-200)[0].activeMs,0)
  assert.equal(flowCardio(state(w),at+1000)[0].activeMs,1000)
  assert.throws(()=>timerAction(w,OTHER,'pause',at-1))
  assert.equal(w.timers[OTHER].runningSince,new Date(at).toISOString())
})
