import { beforeEach, test } from 'node:test'
import { projectCardioCorrection } from '../src/features/workout-online/cardio-measurement.ts'
import assert from 'node:assert/strict'
import { LocalWorkoutController } from '../src/features/workout-local/controller.ts'
import { ClosedWorkoutController } from '../src/features/workout-online/closed-controller.ts'
import { LocalStoreError } from '../src/features/workout-online/storage.ts'
import { AuthApi, AuthError } from '../src/features/auth/api.ts'
import * as m from '../src/features/workout-local/model.ts'
import * as s from '../src/features/workout-local/sync-state.ts'
import { confirmedWorkoutForUpdate, localWorkout } from '../src/features/workout-local/validation.ts'
import { closedWriteFact } from '../src/features/workout-online/closed-model.ts'
import { session, deloadSession, scope, bootstrap, SESSION_EXERCISE as E, OTHER, DEVICE, routine } from './fixtures/workout-online-data.mjs'

const at=Date.parse('2026-11-01T01:00:00Z'),clone=structuredClone
beforeEach(context => { context.mock.method(Date, 'now', () => at) })
const assessment=version=>({schemaVersion:2,ruleVersion:'task009-completion-v1',sessionVersion:version,assessedAt:new Date(at).toISOString(),overallWeightPlanComplete:false,exercises:[]})
const complete=(w,n)=>{m.editDraft(w,E,n,{weight:'60.000000',reps:'8'});m.completeSet(w,E,n,at+n)}
const local=()=>m.createLocalWorkout(session(),bootstrap.settings)
const change=m.applyLocalChange
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve}}
const tick=async()=>{for(let n=0;n<12;n++)await new Promise(r=>setImmediate(r))}
test('auth transport permits only the bounded closed-list GET query and retains cookie protections',async()=>{
  const calls=[],api=new AuthApi(async(path,init)=>{calls.push({path,init});return new Response('{}',{headers:{'Content-Type':'application/json'}})}),signal=new AbortController().signal
  await api.workoutRequest('/api/v1/workout-sessions/closed?view=ALL&limit=20','GET',undefined,signal)
  const target = 'a'.repeat(64), routineCandidates = '/api/v1/workout-sessions/closed/routine-candidates'
  await api.workoutRequest('/api/v1/workout-sessions/closed?view=SEARCH&searchBy=EXERCISE&target='+target+'&limit=1&cursor=opaque','GET',undefined,signal)
  await api.workoutRequest('/api/v1/workout-sessions/closed?view=SEARCH&searchBy=ROUTINE&target=deload%3A'+OTHER,'GET',undefined,signal)
  await api.workoutRequest(routineCandidates+'?q=&cursor=opaque','GET',undefined,signal)
  await assert.rejects(()=>api.workoutRequest(routineCandidates+'?q=a&q=b','GET',undefined,signal),{code:'INVALID_REQUEST'})
  await assert.rejects(()=>api.workoutRequest(routineCandidates,'POST',{},signal),{code:'INVALID_REQUEST'})
  assert.equal(calls.length,4);assert.equal(calls[0].init.credentials,'include');assert.equal(calls[0].init.cache,'no-store')
  for(const query of ['view=ALL&limit=51','view=ALL&limit=01','view=ALL&limit=2&limit=3','view=ALL&userId='+OTHER,'view=ALL&beforeId='+OTHER,'view=ALL&limit=1#fragment','view=SEARCH&searchBy=EXERCISE&q=run&month=2026-11','view=MONTH','view=ALL&cursor=%21'])await assert.rejects(()=>api.workoutRequest('/api/v1/workout-sessions/closed?'+query,'GET',undefined,signal),{code:'INVALID_REQUEST'})
  await assert.rejects(()=>api.workoutRequest('/api/v1/workout-sessions/closed?view=ALL&limit=20','POST',{},signal),{code:'INVALID_REQUEST'})
  await assert.rejects(()=>api.workoutRequest('/api/v1/routines?limit=20','GET',undefined,signal),{code:'INVALID_REQUEST'});assert.equal(calls.length,4)
})
function finishAck(w,version='1'){return{...scope,sessionId:w.sessionId,status:'FINISHED',writerEpoch:w.writerEpoch,acceptedLocalRevision:w.finish.request.localRevision,version,currentVersion:version,deletedAt:null,snapshotSavedAt:new Date(at).toISOString(),lastWorkoutSyncedAt:new Date(at).toISOString(),endedAt:w.finish.endedAt,closedAt:new Date(at+50).toISOString(),completionAssessment:assessment(version),achievement:null,approvalResults:[],duplicate:false}}
test('a fixed deload FINISH restores verbatim and only accepts its record-only assessment', () => {
  const server = deloadSession()
  const w = change(m.createLocalWorkout(server), workout => complete(workout, 1))
  s.intendFinish(w, at + 10)
  s.sealFinish(w)
  const restored = JSON.parse(JSON.stringify(w))
  assert.ok(localWorkout(restored))
  assert.equal(restored.finish.requestJson, w.finish.requestJson)
  assert.equal(JSON.parse(restored.finish.requestJson).snapshot.performedSets[0].weightContext.kind, 'TODAY_ONLY')
  const wrong = finishAck(restored)
  assert.throws(() => s.acceptFinish(restored, wrong), s.SyncStateConflict)
  const accepted = { ...wrong, completionAssessment: { ...wrong.completionAssessment,
    ruleVersion: 'deload-record-only-v1', overallWeightPlanComplete: null } }
  s.acceptFinish(restored, accepted)
  assert.ok(localWorkout(restored))
  const closed = { ...server, status: 'FINISHED', endedAt: accepted.endedAt,
    localRevision: restored.localRevision, completionAssessment: accepted.completionAssessment }
  assert.ok(s.matchesFinish(restored, closed))
  const other = deloadSession({ deloadPeriodId: OTHER })
  assert.equal(s.matchesFinish(restored, { ...closed, initialPlan: other.initialPlan, deloadPeriodId: OTHER }), false)
})
async function editor(options={}){
  let stored=options.stored??local(),server=options.server??session(),online=true,authorized=true,held=true,fail=()=>false,fixedFinish
  const calls=[],seen=[],store={openLocal:async()=>clone(stored),readLocal:async()=>clone(stored),saveSession:async(_scope,value)=>{seen.push(clone(value))},saveLocal:async(value,expected,guard)=>{if(!guard()||fail(value,stored))throw new LocalStoreError();assert.equal(expected,stored.editVersion);stored=clone(value)}}
  store.saveSyncLocal=store.saveLocal
  const ack=(body,duplicate)=>({...scope,sessionId:server.id,writerEpoch:server.writerEpoch,acceptedLocalRevision:body.localRevision,version:server.version,snapshotSavedAt:new Date(at).toISOString(),lastWorkoutSyncedAt:new Date(at).toISOString(),duplicate,approvalResults:server.snapshot.approvalResults})
  const api={detail:async()=>clone(server),routine:async()=>clone(routine),resolve:async(_scope,_id,request)=>{
    calls.push({kind:'resolve',body:clone(request)});if(options.resolutionGate)await options.resolutionGate.promise
    server.version=String(BigInt(server.version)+1n);server.snapshot.approvalResults.forEach(r=>{r.status='NOT_APPLIED';r.reason='KEPT_CURRENT';r.resolvedAt=new Date(at).toISOString();r.resolvedByRequestId=null});return{}
  },snapshot:async(_scope,_id,body)=>{
    calls.push({kind:'snapshot',body:clone(body)});if(options.snapshotGate)await options.snapshotGate.promise
    if(options.beforeSnapshot)await options.beforeSnapshot(body)
    server={...server,localRevision:body.localRevision,version:String(BigInt(server.version)+1n),snapshot:{...server.snapshot,state:clone(body.snapshot)}};return ack(body,false)
  },finish:async(_scope,_id,body)=>{
    calls.push({kind:'finish',body:clone(body)});if(options.beforeFinish)await options.beforeFinish(body)
    const duplicate=server.status==='FINISHED'
    if(duplicate)assert.equal(JSON.stringify(body),fixedFinish??stored.finish.requestJson)
    else{fixedFinish=JSON.stringify(body);server={...server,status:'FINISHED',localRevision:body.localRevision,version:String(BigInt(server.version)+1n),endedAt:body.endedAt,closedAt:new Date(at+50).toISOString(),lastSnapshotSavedAt:new Date(at).toISOString(),completionAssessment:assessment(String(BigInt(server.version)+1n)),snapshot:{...server.snapshot,state:clone(body.snapshot)}}}
    const value={...ack(body,duplicate),status:'FINISHED',currentVersion:server.version,deletedAt:server.deletedAt,endedAt:server.endedAt,closedAt:server.closedAt,completionAssessment:server.completionAssessment}
    if(options.afterFinish)await options.afterFinish(value);return value
  }}
  const c=new LocalWorkoutController(store,()=>authorized,async()=>({held:()=>held,release(){held=false;return options.releaseGate?.promise}}),{api,online:()=>online,onServer:value=>{
    if(value.status==='FINISHED'){assert.ok(seen.some(server => server.status === 'FINISHED'));options.onFinished?.(value)}
  }})
  await c.open(server,bootstrap.settings);await c.syncSettled()
  return{c,api,calls,seen,read:()=>clone(stored),remote:()=>clone(server),fail:fn=>fail=fn,online:v=>online=v,authorize:v=>authorized=v,setServer:v=>server=v}
}
test('finish intent freezes original time/state and advances revision once for the terminal change',()=>{
  let w=change(local(),x=>complete(x,1));const before=clone(w)
  w=change(w,x=>s.intendFinish(x,at+10));w=change(w,x=>s.intendFinish(x,at+30))
  assert.equal(w.finish.endedAt,new Date(at+10).toISOString());assert.equal(w.localRevision,String(BigInt(before.localRevision)+1n));assert.deepEqual(w.finish.snapshot,before.snapshot);assert.deepEqual(w.snapshot.cardioResults,[])
  assert.equal(localWorkout(w),true);assert.throws(()=>s.intendFinish(local(),Date.parse(session().startedAt)-1))
})
for (const [status, code, message] of [[422, 'CLOCK_CONTEXT_INVALID', /날짜와 시간/], [400, 'VALIDATION_FAILED', /입력한 기록/]]) {
  test(`a finish refused with ${code} returns to editing and can be finished again`, async () => {
    let refuse = true
    const e = await editor({ beforeFinish() { if (refuse) throw new AuthError(code, status, 0, 'http') } })
    try {
      await e.c.change(w => complete(w, 1)); await e.c.syncSettled()
      assert.equal(await e.c.finish(at + 20), true)
      await e.c.syncSettled()
      const state = e.c.getSnapshot(), sent = e.calls.filter(call => call.kind === 'finish').length
      assert.equal(sent, 1)
      assert.equal(e.read().finish, undefined)
      assert.equal(e.read().snapshot.performedSets.length, 1)
      assert.ok(localWorkout(e.read()))
      assert.equal(state.syncStatus, 'CHECK')
      assert.match(state.syncIssue, message)
      assert.equal(await e.c.change(w => complete(w, 2)), true)
      refuse = false
      assert.equal(await e.c.finish(at + 40), true)
      await e.c.syncSettled()
      assert.equal(e.remote().status, 'FINISHED')
      assert.equal(e.remote().snapshot.state.performedSets.length, 2)
    } finally { e.c.stop() }
  })
}
test('finishing while retrying a local draft does not move the captured end checkpoint', async context => {
  const e = await editor()
  e.fail(() => true)
  e.c.draft(E, 1, { reps: '9' })
  await e.c.settled()
  assert.equal(e.c.getSnapshot().unsavedDrafts, true)
  e.fail(() => false)
  context.mock.method(Date, 'now', () => at + 100)
  assert.equal(await e.c.finish(at + 20), true)
  await e.c.syncSettled()
  assert.equal(e.read().drafts[E + ':1'].reps, '9')
  assert.equal(e.read().finish.request.snapshot.timeline.throughAt, new Date(at + 20).toISOString())
  e.c.stop()
})
test('FINISH refuses unresolved snapshot/resolution and UNKNOWN without its original request',()=>{
  let w=change(local(),x=>complete(x,1));w=change(w,s.sealSnapshot);w=change(w,x=>s.intendFinish(x,at+10));assert.throws(()=>s.sealFinish(w))
  w.pendingSnapshot=null;assert.throws(()=>s.sealFinish(w));w.presence[w.snapshot.performedSets[0].id]='LOCAL_ONLY'
  w.pendingResolution={request:{},requestJson:'{}'};assert.throws(()=>s.sealFinish(w))
})
test('FINISH request/ACK bind original epoch, revision and time; duplicate ACK may carry a later current version',()=>{
  let w=change(local(),x=>{complete(x,1);s.intendFinish(x,at+10)});w=change(w,s.sealFinish)
  assert.deepEqual(Object.keys(w.finish.request).sort(),['dataGeneration','editorDeviceId','writerEpoch','localRevision','snapshot','endedAt'].sort());assert.equal(localWorkout(w),true)
  assert.throws(()=>s.acceptFinish(clone(w),{...finishAck(w),endedAt:new Date(at+20).toISOString()}))
  assert.throws(()=>s.acceptFinish(clone(w),{...finishAck(w),writerEpoch:'9'}))
  w=change(w,x=>s.acceptFinish(x,{...finishAck(w),currentVersion:'9',duplicate:true}));assert.equal(w.serverVersion,'9');assert.equal(w.finish.ack.version,'1');assert.equal(w.finish.ack.currentVersion,'9')
})
test('restored FINISH ACK cannot cross an account, generation or epoch',()=>{
  let w=change(local(),x=>{complete(x,1);s.intendFinish(x,at+20)});w=change(w,s.sealFinish);w=change(w,x=>s.acceptFinish(x,finishAck(x)))
  assert.equal(localWorkout(w),true)
  for(const [field,value] of [['userId',OTHER],['dataGeneration','0'],['writerEpoch','8']]){const bad=clone(w);bad.finish.ack[field]=value;assert.equal(localWorkout(bad),false)}
})
test('update protection accepts a confirmed archive without treating an unreadable archive as restorable', () => {
  const ended = change(local(), workout => { complete(workout, 1); s.intendFinish(workout, at + 20) })
  s.sealFinish(ended)
  assert.equal(confirmedWorkoutForUpdate(ended), false)
  s.acceptFinish(ended, finishAck(ended))
  assert.ok(localWorkout(ended))
  assert.ok(confirmedWorkoutForUpdate(ended), 'saved text for a sealed completed set is not an unsaved draft')
  const archived = { ...ended, initialPlan: { ...ended.initialPlan, weightExercises: null } }
  const original = clone(archived)
  assert.equal(localWorkout(archived), false)
  assert.equal(confirmedWorkoutForUpdate(archived), true)
  assert.deepEqual(archived, original)
  const set = ended.finish.request.snapshot.performedSets[0]
  const noEvidence = [
    ['wrong owner', w => { w.finish.ack.userId = OTHER }],
    ['wrong generation', w => { w.finish.ack.dataGeneration = '0' }],
    ['wrong session', w => { w.finish.ack.sessionId = OTHER }],
    ['wrong writer epoch', w => { w.finish.ack.writerEpoch = '9' }],
    ['wrong sealed editor', w => { w.finish.request.editorDeviceId = OTHER; w.finish.requestJson = JSON.stringify(w.finish.request) }],
    ['wrong ACK revision', w => { w.finish.ack.acceptedLocalRevision = '0' }],
    ['wrong ACK version', w => { w.finish.ack.currentVersion = '0' }],
    ['stale saved revision', w => { w.serverRevision = '0' }],
    ['changed sealed payload', w => { w.finish.request.snapshot.performedSets[0].reps++ }],
    ['finish without ACK', w => { delete w.finish.ack }],
    ['unknown sync', w => { w.syncState = 'UNKNOWN' }],
    ['unsent snapshot', w => { w.pendingSnapshot = {} }],
    ['unconfirmed resolution', w => { w.pendingResolution = {} }],
    ['unsealed input', w => { w.drafts[E + ':2'] = { weight: '60', reps: '8' } }],
    ['changed sealed input', w => { w.drafts[E + ':' + set.ordinal].reps = '9' }],
    ['unsealed cardio input', w => { w.timers[E] = { runningSince: null, distance: '1' } }],
    ['running timer', w => { w.timers[E] = { runningSince: new Date(at).toISOString() } }],
  ]
  for (const [label, alter] of noEvidence) {
    const candidate = clone(archived)
    alter(candidate)
    assert.equal(confirmedWorkoutForUpdate(candidate), false, label)
  }
  assert.equal(confirmedWorkoutForUpdate(local()), false, 'clean and synchronized is insufficient for an open workout')
})
test('in-flight snapshot is confirmed before FINISH; newer complete state goes in FINISH atomically',async()=>{
  const hold=gate(),e=await editor({snapshotGate:hold});await e.c.change(w=>complete(w,1));await tick()
  await e.c.change(w=>complete(w,2));await e.c.finish(at+20);const ended=e.read().finish.endedAt
  assert.deepEqual(e.calls.map(c=>c.kind),['snapshot']);hold.resolve();await e.c.syncSettled()
  assert.deepEqual(e.calls.map(c=>c.kind),['snapshot','finish']);assert.equal(e.calls[1].body.snapshot.performedSets.length,2);assert.equal(e.calls[1].body.localRevision,'3');assert.equal(e.read().finish.endedAt,ended);assert.ok(e.read().finish.ack);e.c.stop()
})
test('empty START and zero-revision takeover can finish with a single new terminal revision',async()=>{
  for(const server of [session(),session({writerEpoch:'1',version:'1',editorDeviceId:OTHER})]){
    const e=await editor({server,stored:m.createLocalWorkout(server,bootstrap.settings)});await e.c.finish(at+20);await e.c.syncSettled()
    assert.equal(e.calls.length,1);assert.equal(e.calls[0].body.localRevision,'1');assert.equal(e.calls[0].body.snapshot.performedSets.length,0);assert.ok(e.read().finish.ack);e.c.stop()
  }
})
test('offline finish persists once, locks later edits and resumes with original time/body',async()=>{
  const e=await editor();e.online(false);await e.c.change(w=>complete(w,1));await e.c.finish(at+20)
  assert.equal(e.calls.length,0);assert.equal(await e.c.change(w=>complete(w,2)),false);e.c.draft(E,2,{weight:'70',reps:'9'});assert.equal(e.c.getSnapshot().unsavedDrafts,false)
  e.online(true);await e.c.retrySync();assert.equal(e.calls.length,1);assert.equal(e.calls[0].kind,'finish');assert.equal(e.calls[0].body.endedAt,new Date(at+20).toISOString());e.c.stop()
})
test('the saved FINISH is published only after the editor lock has been released',async()=>{
  const releaseGate=gate(),published=[]
  const e=await editor({releaseGate,onFinished:value=>published.push(value)})
  await e.c.finish(at+20)
  await tick()
  assert.ok(e.read().finish.ack)
  assert.equal(e.c.getSnapshot().syncStatus,'SENDING')
  assert.equal(e.c.getSnapshot().writable,false)
  assert.deepEqual(published,[])
  releaseGate.resolve()
  await e.c.syncSettled()
  assert.equal(e.c.getSnapshot().syncStatus,'SAVED')
  assert.equal(published.length,1)
  e.c.stop()
})
test('stale detail after a FINISH ACK keeps recovery available without sending FINISH twice',async t=>{
  const published=[]
  const e=await editor({onFinished:value=>published.push(value)})
  t.after(()=>e.c.stop())
  e.api.detail=async()=>session()
  await e.c.finish(at+20)
  await e.c.syncSettled()
  assert.ok(e.read().finish.ack)
  assert.equal(e.c.getSnapshot().syncStatus,'READ')
  assert.equal(e.c.getSnapshot().writable,true)
  assert.deepEqual(published,[])
  e.api.detail=async()=>e.remote()
  await e.c.retrySync()
  assert.equal(e.c.getSnapshot().syncStatus,'SAVED')
  assert.equal(published.length,1)
  assert.equal(e.calls.length,1)
})
test('losing the connection during final lock release preserves the ACK and offers recovery',async t=>{
  const releaseGate=gate(),published=[]
  const e=await editor({releaseGate,onFinished:value=>published.push(value)})
  t.after(()=>e.c.stop())
  await e.c.finish(at+20)
  await tick()
  assert.ok(e.read().finish.ack)
  e.online(false)
  releaseGate.resolve()
  await e.c.syncSettled()
  assert.equal(e.c.getSnapshot().syncStatus,'WAITING')
  assert.deepEqual(published,[])
  assert.equal(e.calls.length,1)
})
test('ending at the weight/cardio choice keeps the plan and records only completed weight',async()=>{
  const e=await editor()
  e.online(false)
  assert.equal(await e.c.change(w=>{
    m.addCardio(w,{kind:'TREADMILL',name:'러닝',targetSeconds:600,targetDistanceKm:null,intensity:null,inclinePercent:null,resistance:null})
    w.currentExerciseId=E
    m.updateTargets(w,E,1,8,10)
    complete(w,1)
    m.advanceAfterCompletion(w,E)
  }),true)
  assert.equal(e.read().currentExerciseId,E)
  assert.equal(await e.c.finish(at+20),true)
  e.online(true);await e.c.retrySync()
  const [finish]=e.calls
  assert.equal(finish.kind,'finish')
  assert.equal(finish.body.snapshot.performedSets.length,1)
  assert.equal(finish.body.snapshot.appliedPlan.cardioActivities.length,1)
  assert.deepEqual(finish.body.snapshot.cardioResults,[])
  assert.equal(e.remote().status,'FINISHED')
  assert.equal(e.read().finish.ack.status,'FINISHED')
  e.c.stop()
})
test('a durable unresolved approval resolution is confirmed before freezing FINISH',async()=>{
  let w=change(local(),x=>m.changeWeight(x,E,'65',true,at));w.serverRevision=w.localRevision;w.syncState='CLEAN';w.serverVersion='1'
  const approval=w.snapshot.approvalRequests[0],result={id:approval.id,sessionExerciseId:E,sequence:'1',status:'PENDING',reason:'ROUTINE_CHANGED',approvalEventId:null,routineVersionBefore:null,routineVersionAfter:null,resolvedAt:null,resolvedByRequestId:null}
  w.approvalResults=[result];const server=session({localRevision:w.localRevision,version:'1',snapshot:{state:clone(w.snapshot),approvalResults:[clone(result)],recordedContexts:[]}})
  const request=s.makeResolution(w,server,E,[approval.id],'KEEP_CURRENT','',null,at+10);w.pendingResolution={request,requestJson:JSON.stringify(request),workingBefore:clone(w.weights[E])};w=change(w,x=>s.intendFinish(x,at+20))
  const hold=gate();let e;const opening=editor({stored:w,server,resolutionGate:hold});await tick();hold.resolve();e=await opening
  assert.deepEqual(e.calls.map(c=>c.kind),['resolve','finish']);assert.ok(e.read().finish.ack);assert.equal(e.read().pendingResolution,null);e.c.stop()
})
test('protected logout confirms an existing FINISH with a lost ACK without creating another finish', async () => {
  const e = await editor({ afterFinish: async () => { throw new AuthError('TIMEOUT') } })
  e.online(false)
  assert.equal(await e.c.change(w => complete(w, 1)), true)
  assert.equal(await e.c.finish(at + 20), true)
  e.online(true)
  assert.equal(await e.c.holdForLogout(session(), true, async () => {
    assert.equal(e.remote().status, 'FINISHED')
    assert.equal(e.remote().localRevision, e.read().localRevision)
    assert.equal(e.read().finish.endedAt, new Date(at + 20).toISOString())
    return true
  }), true)
  assert.deepEqual(e.calls.map(call => call.kind), ['finish'])
  e.c.stop()
})

test('FINISH ACK loss recognizes committed closure without a second write',async()=>{
  let lost=true;const e=await editor({afterFinish:async()=>{if(lost){lost=false;throw Error('lost ACK')}}});e.online(false);await e.c.change(w=>complete(w,1));await e.c.finish(at+20);e.online(true);await e.c.retrySync()
  assert.deepEqual(e.calls.map(c=>c.kind),['finish']);assert.equal(e.c.getSnapshot().syncStatus,'SAVED');assert.equal(e.remote().status,'FINISHED');e.c.stop()
})
test('a suspended snapshot is reconciled automatically when finish is requested',async t=>{
  let errors=2
  const e=await editor({beforeSnapshot:()=>{if(errors-- > 0)throw new TypeError('Lost response')}})
  t.after(()=>e.c.stop())
  await e.c.change(w=>complete(w,1));await e.c.syncSettled()
  assert.equal(e.c.getSnapshot().syncStatus,'RECOVERING')
  await e.c.finish(at+20);await e.c.syncSettled()
  assert.deepEqual(e.calls.map(call=>call.kind),['snapshot','snapshot','snapshot','finish'])
  assert.equal(new Set(e.calls.slice(0,3).map(call=>JSON.stringify(call.body))).size,1)
  assert.equal(e.read().finish.ack.status,'FINISHED')
  assert.equal(e.read().snapshot.performedSets.length,1)
})
test('a failed detail after a successful FINISH is retried once without another POST',async t=>{
  const published=[],e=await editor({onFinished:server=>published.push(server)})
  t.after(()=>e.c.stop())
  let reads=0
  e.api.detail=async()=>{if(++reads===1)throw new TypeError('Lost detail');return e.remote()}
  await e.c.finish(at+20);await e.c.syncSettled()
  assert.equal(reads,2);assert.equal(e.calls.length,1);assert.equal(published.length,1)
})
test('snapshot response recovery does not spend the FINISH confirmation attempt',async t=>{
  const snapshotGate=gate()
  let snapshots=0
  const e=await editor({snapshotGate,beforeSnapshot:()=>{if(++snapshots===1)throw new AuthError('NETWORK')},
    afterFinish:()=>{throw new AuthError('NETWORK')}})
  t.after(()=>e.c.stop())
  await e.c.change(w=>complete(w,1));await tick()
  assert.equal(await e.c.finish(at+20),true)
  snapshotGate.resolve()
  await e.c.syncSettled()
  assert.deepEqual(e.calls.map(call=>call.kind),['snapshot','snapshot','finish'])
  assert.equal(e.remote().status,'FINISHED')
  assert.equal(e.c.getSnapshot().syncStatus,'SAVED')
})
test('a failed FINISH is replayed once only after the server confirms ACTIVE',async t=>{
  let tries=0,reads=0
  const e=await editor({beforeFinish:()=>{if(++tries<=2)throw new TypeError('Before commit')}})
  t.after(()=>e.c.stop())
  e.api.detail=async()=>{reads++;return e.remote()}
  await e.c.finish(at+20);await e.c.syncSettled()
  assert.equal(reads,2);assert.equal(e.calls.length,2)
  assert.equal(e.c.getSnapshot().syncStatus,'RECOVERING')
  assert.equal(JSON.stringify(e.calls[1].body),e.read().finish.requestJson)
  await e.c.retrySync()
  assert.ok(e.read().finish.ack);assert.equal(e.calls.length,3)
})
function finishAfterRejectedSnapshot(){
  let stored=change(local(),w=>{
    complete(w,1)
    const set = w.snapshot.performedSets[0]
    w.snapshot.weightTiming={schemaVersion:1,complete:true,
      intervals:[{startedAt:new Date(at-1499).toISOString(),endedAt:set.completedAt,sessionExerciseId:E,setOrdinal:1,attemptId:set.id}],
    }
  })
  stored=change(stored,s.sealSnapshot)
  stored=change(stored,s.rejectSnapshot)
  return change(stored,w=>s.intendFinish(w,at+20))
}
test('a rejected older snapshot cannot strand a restored FINISH on the same server revision',async()=>{
  const stored=finishAfterRejectedSnapshot()
  const e=await editor({stored})
  try {
    assert.deepEqual(e.calls.map(call=>call.kind),['finish'])
    assert.equal(e.calls[0].body.endedAt,stored.finish.endedAt)
    assert.equal(e.calls[0].body.localRevision,stored.localRevision)
    assert.deepEqual(e.calls[0].body.snapshot,stored.finish.snapshot)
    assert.ok(e.read().finish.ack)
    assert.equal(e.read().pendingSnapshot,null)
    assert.deepEqual(e.read().snapshot.performedSets,stored.snapshot.performedSets)
  } finally { e.c.stop() }
})
test('an explicit finish proceeds if a snapshot was rejected just before or during the request',async()=>{
  for(const rejectDuringFinish of [false,true]){
    const snapshotGate=rejectDuringFinish?gate():undefined
    const e=await editor({snapshotGate,beforeSnapshot:()=>{throw{status:422,code:'CLOCK_CONTEXT_INVALID'}}})
    try {
      await e.c.change(w=>complete(w,1))
      if (!snapshotGate) await e.c.syncSettled()
      assert.equal(await e.c.finish(at+20),true)
      snapshotGate?.resolve()
      await e.c.syncSettled()
      assert.deepEqual(e.calls.map(call=>call.kind),['snapshot','finish'])
      assert.equal(e.read().finish.ack.status,'FINISHED')
      assert.equal(e.read().snapshot.performedSets.length,1)
    } finally { snapshotGate?.resolve();e.c.stop() }
  }
})
test('a newer server revision blocks FINISH after snapshot rejection',async()=>{
  const unsealed=finishAfterRejectedSnapshot()
  for (const stored of [unsealed,change(unsealed,s.sealFinish)]) {
    const server=session({localRevision:stored.pendingSnapshot.request.localRevision,version:'1'})
    const e=await editor({stored,server})
    try {
      assert.deepEqual(e.calls,[])
      assert.equal(e.c.getSnapshot().syncStatus,'CHECK')
      assert.deepEqual(e.read().finish,stored.finish)
      assert.deepEqual(e.read().pendingSnapshot,stored.pendingSnapshot)
    } finally { e.c.stop() }
  }
})
test('a FINISH clock rejection preserves measured intervals and set times and finishes with a corrected time',async()=>{
  const stored=finishAfterRejectedSnapshot()
  let refuse=true
  const e=await editor({stored,beforeFinish:()=>{if(refuse)throw{status:422,code:'CLOCK_CONTEXT_INVALID'}}})
  try {
    assert.equal(e.remote().status,'ACTIVE')
    assert.match(e.c.getSnapshot().syncIssue,/날짜와 시간/)
    assert.equal(e.calls.length,1)
    assert.equal(e.read().finish,undefined)
    assert.deepEqual(e.read().snapshot.performedSets,stored.snapshot.performedSets)
    assert.deepEqual(e.read().snapshot.weightTiming,stored.snapshot.weightTiming)
    refuse=false
    assert.equal(await e.c.finish(at+30),true)
    await e.c.syncSettled()
    assert.ok(e.read().finish.ack)
    assert.deepEqual(e.read().snapshot.performedSets,stored.snapshot.performedSets)
  } finally { e.c.stop() }
})
test('fixed FINISH storage failure prevents HTTP; a committed FINISH is checked by GET after local ACK storage fails',async()=>{
  const e=await editor();e.online(false);await e.c.change(w=>complete(w,1));await e.c.finish(at+20)
  e.fail((next,old)=>!!next.finish?.request&&!old.finish?.request);e.online(true);await e.c.retrySync();assert.equal(e.calls.length,0);assert.ok(e.read().finish)
  e.fail((next,old)=>!!next.finish?.ack&&!old.finish?.ack);await e.c.retrySync();assert.equal(e.calls.length,1);const fixed=e.read().finish.requestJson;assert.equal(e.read().finish.ack,undefined)
  e.fail(()=>false);await e.c.retrySync();assert.equal(e.read().finish.requestJson,fixed);assert.equal(e.calls.length,1);assert.equal(e.c.getSnapshot().syncStatus,'SAVED');e.c.stop()
})
test('restart with server FINISHED only reads the committed result',async()=>{
  let stored=change(local(),w=>{complete(w,1);s.intendFinish(w,at+20)});stored=change(stored,s.sealFinish)
  const server=session({status:'FINISHED',version:'1',localRevision:stored.localRevision,endedAt:stored.finish.endedAt,closedAt:new Date(at+50).toISOString(),
    lastSnapshotSavedAt:new Date(at).toISOString(),completionAssessment:assessment('1'),snapshot:{state:clone(stored.snapshot),approvalResults:[],recordedContexts:[]}})
  const e=await editor({stored,server});assert.equal(e.calls.length,0);assert.equal(e.read().finish.requestJson,stored.finish.requestJson);assert.equal(e.c.getSnapshot().syncStatus,'SAVED');e.c.stop()
  const altered=clone(server);altered.snapshot.state.performedSets[0].reps++
  const conflict=await editor({stored,server:altered})
  assert.equal(conflict.calls.length,0);assert.equal(conflict.c.getSnapshot().syncStatus,'CHECK')
  assert.deepEqual(conflict.read().finish,stored.finish);conflict.c.stop()
})
test('AUTO_CLOSED, deletion and foreign epoch stop automatic FINISH',async()=>{
  for(const patch of [{status:'AUTO_CLOSED',closedAt:new Date(at+30).toISOString()},{deletedAt:new Date(at+30).toISOString()},{writerEpoch:'1',editorDeviceId:OTHER}]){
    const e=await editor();e.online(false);await e.c.change(w=>complete(w,1));await e.c.finish(at+20);const before=e.read()
    e.setServer(session(patch));e.online(true);await e.c.retrySync();assert.equal(e.calls.length,0);assert.equal(e.c.getSnapshot().writable,false);assert.deepEqual(e.read(),before);e.c.stop()
  }
})
test('logout during FINISH blocks a late ACK while keeping original request and performance',async()=>{
  const hold=gate(),e=await editor({afterFinish:()=>hold.promise});e.online(false);await e.c.change(w=>complete(w,1));await e.c.finish(at+20);e.online(true);const send=e.c.retrySync();await tick();e.authorize(false);hold.resolve();await send
  assert.ok(e.read().finish.request);assert.equal(e.read().finish.ack,undefined);assert.equal(e.read().snapshot.performedSets.length,1);e.c.stop()
})

async function closed(options={}){
  let server=options.server??session({status:'FINISHED',version:'1',endedAt:new Date(at+20).toISOString(),closedAt:new Date(at+50).toISOString(),completionAssessment:assessment('1')}),events=[],pending=options.initialPending??null,held=true,authorized=true,fail=()=>false
  const calls=[],store={deviceId:async()=>DEVICE,saveSession:async()=>{},closedWrite:async()=>clone(pending),saveClosedWrite:async(next,previous,guard)=>{assert.deepEqual(previous,pending);if(!guard()||fail(next,pending))throw new LocalStoreError();pending=clone(next)}}
  const changes=()=>({...scope,sessionId:server.id,version:server.version,events:clone(events)})
  const api={detail:async()=>clone(server),changes:async()=>changes(),records:async(_scope,_id,body)=>{
    calls.push(clone(body));if(options.sendGate)await options.sendGate.promise
    if(body.expectedVersion!==server.version)throw{status:409,code:'SESSION_VERSION_CONFLICT'}
    server.version=String(BigInt(server.version)+1n)
    for(const c of body.setCorrections){events.push({id:crypto.randomUUID(),recordId:c.id,recordKind:'SET',changeKind:'CORRECTED',before:null,after:clone(c),changeContext:{sessionVersion:server.version},recordedAt:new Date(at).toISOString()})}
    for (const patch of body.cardioCorrections) {
      const before = { id: patch.id, result: { timerMs: 60000, activeMs: 60000, corrected: false, distanceKm: null, averageBpm: null } }
      const after = { ...before, result: projectCardioCorrection(before.result, patch) }
      events.push({id:crypto.randomUUID(),recordId:patch.id,recordKind:'CARDIO',changeKind:'CORRECTED',before,after,changeContext:{sessionVersion:server.version},recordedAt:new Date(at).toISOString()})
    }
    const ack={...scope,sessionId:server.id,status:server.status,version:server.version,changed:true,changeEventIds:events.map(e=>e.id),deletedAt:null}
    if(options.lose)throw Error('lost response');return ack
  }}
  const c=new ClosedWorkoutController(api,store,scope,server.id,()=>authorized,undefined,options.acquire??(async()=>options.readonly?null:{held:()=>held,release(){held=false}}),undefined,undefined);await c.open()
  const body=()=>({dataGeneration:scope.dataGeneration,expectedVersion:server.version,setCorrections:[{id:OTHER,weightKg:'62.5',reps:9}],cardioCorrections:[],deletedPerformedSetIds:[],deletedCardioResultIds:[]})
  return{c,api,calls,body,read:()=>clone(pending),remote:()=>clone(server),setVersion:v=>server.version=v,authorize:v=>authorized=v,fail:fn=>fail=fn}
}
test('closed corrections persist exact request before HTTP and confirm response loss by matching history',async()=>{
  const e=await closed({lose:true});assert.equal(await e.c.edit(e.body()),true);assert.equal(e.calls.length,1);assert.equal(e.read().status,'CONFIRMED');assert.equal(e.read().requestJson,JSON.stringify(e.calls[0]));e.c.stop()
})
test('a lost cardio correction response is confirmed by the nested server result and measurement',async()=>{
  const e=await closed({lose:true})
  const body={...e.body(),setCorrections:[],cardioCorrections:[{id:OTHER,activeMs:30000,corrected:true,averageBpm:92,measurement:{actualSpeedKmh:'12',actualInclinePercent:'0'}}]}
  assert.equal(await e.c.edit(body),true)
  assert.equal(e.read().status,'CONFIRMED');assert.equal(e.calls.length,1);e.c.stop()
})
test('a different cardio measurement in the matching event is not accepted as confirmation',()=>{
  const correction={id:OTHER,activeMs:30000,corrected:true,distanceKm:'0.1',averageBpm:92,measurement:{actualSpeedKmh:null,distanceSource:'MANUAL'}}
  const {id, ...result}=correction
  const write={kind:'records',body:{expectedVersion:'1',setCorrections:[],cardioCorrections:[correction],deletedPerformedSetIds:[],deletedCardioResultIds:[]}}
  const changes={events:[{recordId:id,recordKind:'CARDIO',changeKind:'CORRECTED',changeContext:{sessionVersion:'2'},after:{id,result:{...result,measurement:{actualSpeedKmh:'12',distanceSource:'CALCULATED'}}}}]}
  assert.equal(closedWriteFact(write,session({version:'2'}),changes),false)
})
test('checking a missing correction response reads history before any repeat write',async()=>{
  const e=await closed({lose:true}), detail=e.api.detail
  e.api.detail=async()=>{throw Error('read unavailable after write')}
  assert.equal(await e.c.edit(e.body()),false);assert.equal(e.read().status,'PENDING')
  await e.c.retry();assert.equal(e.read().status,'PENDING');assert.equal(e.calls.length,1)
  e.api.detail=detail
  await e.c.retry();assert.equal(e.read().status,'CONFIRMED');assert.equal(e.calls.length,1);e.c.stop()
})
test('closed version conflict keeps original expectedVersion and requires explicit latest-record review',async()=>{
  const e=await closed(),body=e.body();e.setVersion('2');assert.equal(await e.c.edit(body),false);assert.equal(e.read().status,'PENDING');assert.equal(e.calls[0].expectedVersion,'1')
  await e.c.retry();assert.equal(e.calls.length,1);assert.equal(await e.c.edit(e.body()),false)
  await e.c.reviewed();assert.equal(await e.c.edit(e.body()),true);assert.deepEqual(e.calls.map(c=>c.expectedVersion),['1','2']);e.c.stop()
})
test('closed reapproval can prepare a durable request on LAN HTTP without crypto.randomUUID', async () => {
  const browserMethod = Object.getOwnPropertyDescriptor(crypto, 'randomUUID')
  const server=session({status:'FINISHED',version:'1',completionAssessment:{...assessment('1'),
    pendingApprovals:[{sessionExerciseId:E,requestIds:[OTHER]}]}})
  server.snapshot.approvalResults=[{id:OTHER,sessionExerciseId:E,status:'PENDING'}]
  const e = await closed({server})
  let sent
  e.api.weightReview = async () => ({version:'1',routineVersion:routine.version,
    current:[{sessionExerciseId:E,approvalEventId:OTHER,approvedWeightKg:routine.weightPlacements[0].approvedWeightKg}]})
  e.api.resolveClosed = async (_scope, _id, body) => {
    sent = body
    throw { status: 409, code: 'RESOLUTION_CONFLICT' }
  }
  Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: undefined })
  try {
    const context=await e.c.approvalContext(E,'1')
    assert.equal(await e.c.resolve(E,'1',{...context,nextWeight:'52.123456'}),false)
    assert.equal(sent.expectedApprovalEventId,OTHER)
    assert.match(sent.newApprovalRequest.id, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/)
    assert.equal(sent.expectedVersion, '1')
    assert.equal(sent.newApprovalRequest.expectedRoutineVersion, routine.version)
    assert.equal(sent.newApprovalRequest.nextApprovedWeightKg, '52.123456')
    assert.deepEqual(JSON.parse(e.read().requestJson), sent)
  } finally {
    if (browserMethod) Object.defineProperty(crypto, 'randomUUID', browserMethod)
    else delete crypto.randomUUID
    e.c.stop()
  }
})
test('a pending correction blocks a repeated submit or different deletion, and navigation ignores the late response',async()=>{
  const hold=gate(),e=await closed({sendGate:hold}),body=e.body()
  const pending=e.c.edit(body)
  await tick()
  assert.equal(await e.c.edit(body),false)
  assert.equal(await e.c.edit({...body,setCorrections:[],deletedPerformedSetIds:[OTHER]}),false)
  assert.equal(await e.c.delete(body.expectedVersion),false)
  assert.equal(e.calls.length,1)
  e.c.stop();hold.resolve()
  assert.equal(await pending,false)
  assert.equal(e.read().status,'PENDING');assert.equal(e.read().ack,undefined)
})
test('closed local-save failure never dispatches; ACK/result-save failure retains request for later history check',async()=>{
  const e=await closed();e.fail(()=>true);assert.equal(await e.c.edit(e.body()),false);assert.equal(e.calls.length,0)
  e.fail(next=>!!next.ack||next.status==='CONFIRMED');assert.equal(await e.c.edit(e.body()),false);assert.equal(e.read().status,'PENDING');const original=e.read().requestJson
  e.fail(()=>false);await e.c.refresh();assert.equal(e.read().status,'CONFIRMED');assert.equal(e.read().requestJson,original);assert.equal(e.calls.length,1);e.c.stop()
})
test('closed mutations respect Web Locks and logout protects late responses',async()=>{
  const readonly=await closed({readonly:true});assert.equal(await readonly.c.edit(readonly.body()),false);assert.equal(readonly.calls.length,0);readonly.c.stop()
  const hold=gate(),e=await closed({sendGate:hold});const send=e.c.edit(e.body());await tick();e.authorize(false);hold.resolve();assert.equal(await send,false);assert.equal(e.read().status,'PENDING');e.c.stop()
})
test('closed result can restore editing after the previous view releases the session lock',async()=>{
  let available=false
  const e=await closed({acquire:async()=>available?{held:()=>true,release(){}}:null})
  assert.equal(e.c.getSnapshot().writable,false)
  available=true
  await e.c.refresh()
  assert.equal(e.c.getSnapshot().writable,true)
  assert.equal(e.c.getSnapshot().issue,null)
  e.c.stop()
})
test('closed generation changes stop editing and keep the durable prior request intact',async()=>{
  const e=await closed();const before=e.read();e.api.detail=async()=>{throw{status:409,code:'DATA_GENERATION_MISMATCH'}}
  await e.c.refresh();assert.equal(e.c.getSnapshot().writable,false);assert.equal(e.c.getSnapshot().server,null);assert.deepEqual(e.read(),before);assert.equal(await e.c.edit(e.body()),false);assert.equal(e.calls.length,0);e.c.stop()
})
