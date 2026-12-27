import { projectCardioResult } from '../src/features/workout-online/cardio-measurement.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AuthApi, AuthError } from '../src/features/auth/api.ts'
import { AuthController } from '../src/features/auth/controller.ts'
import { WorkoutApi } from '../src/features/workout-online/api.ts'
import { LocalWorkoutController } from '../src/features/workout-local/controller.ts'
import { LocalStoreError } from '../src/features/workout-online/storage.ts'
import * as m from '../src/features/workout-local/model.ts'
import * as sync from '../src/features/workout-local/sync-state.ts'
import * as v from '../src/features/workout-online/validation.ts'
import { localWorkout } from '../src/features/workout-local/validation.ts'
import { workoutSaveStatus } from '../src/features/workout-local/save-status.ts'
import { session, deloadSession, scope, bootstrap, SESSION_EXERCISE as E, OTHER, routine } from './fixtures/workout-online-data.mjs'
const time=Date.parse('2026-11-01T00:00:00Z')
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve}}
const tick=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r))}
const complete=(w,n=1)=>{m.editDraft(w,E,n,{weight:'62.500000',reps:'8'});m.completeSet(w,E,n,time+n)}
const local=()=>m.createLocalWorkout(session(),bootstrap.settings)
const change=(w,fn)=>m.applyLocalChange(w,fn)
const ack=(w,version='1')=>({...scope,sessionId:w.sessionId,writerEpoch:w.writerEpoch,acceptedLocalRevision:w.pendingSnapshot.request.localRevision,version,snapshotSavedAt:new Date(time).toISOString(),lastWorkoutSyncedAt:new Date(time).toISOString(),duplicate:false,approvalResults:[]})

test('deload uses the existing offline draft and snapshot sender with temporary targets and no approval context', async () => {
  const server = deloadSession()
  const original = m.createLocalWorkout(server)
  const e = await setup({ stored: original, server })
  try {
    e.online(false)
    assert.equal(e.read().weights[E].value, '50')
    assert.throws(() => m.changeWeight(original, E, '52', true, time), /이번 운동/)
    assert.equal(await e.c.change(w => {
      m.editDraft(w, E, 1, { reps: '8' })
      m.completeSet(w, E, 1, time)
    }), true)
    const restored = JSON.parse(JSON.stringify(e.read()))
    assert.ok(localWorkout(restored))
    assert.equal(restored.snapshot.performedSets[0].weightKg, '50')
    assert.equal(e.writes.length, 0)
    e.online(true)
    await e.c.retrySync()
    assert.equal(e.writes.length, 1)
    const sent = JSON.parse(e.writes[0])
    assert.deepEqual(sent.snapshot.approvalRequests, [])
    assert.deepEqual(sent.snapshot.performedSets[0].weightContext, { kind: 'TODAY_ONLY', requestId: null })
    assert.equal(e.read().syncState, 'CLEAN')
  } finally { e.c.stop() }
})

test('a deload draft rejects a different sealed period and an approval-bearing acknowledgement', () => {
  const a = deloadSession()
  const local = change(m.createLocalWorkout(a), w => complete(w))
  const other = deloadSession({ deloadPeriodId: OTHER })
  assert.throws(() => sync.assertWriter(local, other), sync.SyncStateConflict)
  assert.throws(() => sync.assertWriter(local, session({ id: a.id })), sync.SyncStateConflict)
  sync.sealSnapshot(local)
  const ackWithApproval = { ...ack(local), approvalResults: [{}] }
  assert.throws(() => sync.acceptSnapshot(local, ackWithApproval), sync.SyncStateConflict)
  const forged = structuredClone(local)
  forged.pendingSnapshot.request.snapshot.performedSets[0].weightContext.kind = 'INITIAL_APPROVED'
  forged.pendingSnapshot.requestJson = JSON.stringify(forged.pendingSnapshot.request)
  assert.equal(localWorkout(forged), false)
  assert.equal(local.pendingSnapshot.request.snapshot.performedSets[0].weightContext.kind, 'TODAY_ONLY')
})

async function setup(options={}){
  let stored=options.stored??local(), server=options.server??session(), payload=null, authorized=true, online=true, held=true, fail=()=>false
  const writes=[], gets=[], statuses=[]
  const store={openLocal:async()=>structuredClone(stored),readLocal:async()=>structuredClone(stored),saveSession:options.saveSession??(async()=>{}),saveLocal:async(value,expected,guard)=>{
    if(!guard())throw new LocalStoreError();assert.equal(expected,stored.editVersion);if(fail(value,stored))throw new LocalStoreError();stored=structuredClone(value)
  }};store.saveSyncLocal=store.saveLocal
  const api={detail:async()=>{gets.push(server.localRevision);return structuredClone(server)},routine:async()=>structuredClone(routine),resolve:async()=>{throw Error('unexpected resolution')},snapshot:async(_scope,id,body)=>{
    writes.push(JSON.stringify(body));if(options.beforeSend)await options.beforeSend(body)
    assert.equal(id,stored.sessionId);assert.ok(v.snapshot(body.snapshot));assert.equal(body.dataGeneration,scope.dataGeneration)
    if(server.editorDeviceId!==body.editorDeviceId||server.writerEpoch!==body.writerEpoch)throw{status:409,code:'EDITOR_OWNERSHIP_LOST'}
    if(server.status!=='ACTIVE')throw{status:409,code:'SESSION_AUTO_CLOSED'}
    const duplicate=body.localRevision===server.localRevision
    if(duplicate){assert.equal(JSON.stringify(body),payload)}else{
      assert.ok(BigInt(body.localRevision)>BigInt(server.localRevision));payload=JSON.stringify(body)
      const state=structuredClone(body.snapshot)
      for(const row of state.cardioResults) if(row.status==='COMPLETED')row.result=projectCardioResult(row.result)
      server={...server,localRevision:body.localRevision,version:String(BigInt(server.version)+1n),lastSnapshotSavedAt:new Date(time).toISOString(),snapshot:{...server.snapshot,state}}
    }
    const value={...scope,sessionId:id,writerEpoch:server.writerEpoch,acceptedLocalRevision:server.localRevision,version:server.version,snapshotSavedAt:server.lastSnapshotSavedAt,lastWorkoutSyncedAt:server.lastWorkoutSyncedAt,duplicate,approvalResults:server.snapshot.approvalResults}
    if(options.afterSend)await options.afterSend(value)
    return value
  },...options.api}
  const c=new LocalWorkoutController(store,()=>authorized,async()=>({held:()=>held,release(){held=false}}),{api,online:()=>online,onSaved:options.onSaved,onServer:options.onServer})
  await c.open(server,bootstrap.settings);await c.syncSettled()
  return{c,store,api,writes,gets,statuses,read:()=>structuredClone(stored),remote:()=>structuredClone(server),setServer:value=>server=value,fail:fn=>fail=fn,authorize:value=>authorized=value,online:value=>online=value}
}
// Mirrors the server: it erases the workout and answers with the closed, deleted session.
const cancelled = server => ({ ...server, status: 'AUTO_CLOSED', version: String(BigInt(server.version) + 1n), closedAt: new Date(time).toISOString(), deletedAt: new Date(time).toISOString() })
test('cancelling erases the workout on the server before this device lets go of it', async () => {
  const order = [], requests = []
  const e = await setup({ saveSession: async (_scope, value) => { order.push(value.deletedAt ? 'local cleared' : 'read') },
    onServer: value => { if (value.deletedAt) order.push('announced') },
    api: { cancelWorkout: async (_scope, server, body) => { requests.push(body); order.push('server'); e.setServer(cancelled(server)); return e.remote() } } })
  try {
    await e.c.change(w => complete(w)); await e.c.syncSettled()
    order.length = 0
    assert.equal(await e.c.cancelWorkout(), 'cancelled')
    assert.deepEqual(order, ['read', 'server', 'local cleared', 'announced'])
    const { dataGeneration, editorDeviceId, writerEpoch } = e.read()
    assert.deepEqual(requests, [{ dataGeneration, expectedVersion: '1', editorDeviceId, writerEpoch, localRevision: '1', confirm: true }])
    assert.equal(e.c.getSnapshot().writable, false)
    assert.equal(await e.c.change(w => complete(w, 2)), false)
    assert.equal(e.writes.length, 1)
  } finally { e.c.stop() }
})
test('a refused or unreachable cancellation keeps the workout editable and synchronized', async () => {
  let failure = { status: 409, code: 'DELOAD_ACTIVITY_RECORDED' }, calls = 0
  const e = await setup({ api: { cancelWorkout: async () => { calls++; throw failure } } })
  try {
    e.online(false)
    assert.equal(await e.c.cancelWorkout(), 'offline')
    assert.equal(calls, 0)
    e.online(true)
    assert.equal(await e.c.cancelWorkout(), 'recorded')
    failure = { code: 'NETWORK' }
    assert.equal(await e.c.cancelWorkout(), 'failed')
    assert.equal(e.c.getSnapshot().writable, true)
    assert.equal(await e.c.change(w => complete(w)), true)
    await e.c.retrySync()
    assert.equal(e.remote().localRevision, '1')
    assert.equal(e.read().syncState, 'CLEAN')
  } finally { e.c.stop() }
})
test('a cancellation whose response was lost is confirmed by the next attempt', async () => {
  let calls = 0
  const announced = []
  const e = await setup({ onServer: value => { if (value.deletedAt) announced.push(value.id) },
    api: { cancelWorkout: async (_scope, server) => { calls++; e.setServer(cancelled(server)); throw { code: 'TIMEOUT' } } } })
  try {
    assert.equal(await e.c.cancelWorkout(), 'failed')
    assert.deepEqual(announced, [])
    await e.c.cancelWorkout()
    assert.equal(calls, 1)
    assert.deepEqual(announced, [e.read().sessionId])
    assert.equal(e.c.getSnapshot().writable, false)
  } finally { e.c.stop() }
})
test('protected logout confirms the newest revision and holds new edits until logout settles', async () => {
  const sending = gate(), revoked = gate()
  const e = await setup({ beforeSend: () => sending.promise })
  e.online(false)
  assert.equal(await e.c.change(w => complete(w)), true)
  assert.equal(await e.c.change(w => complete(w, 2)), true)
  e.online(true)
  let submitted = false
  const exiting = e.c.holdForLogout(session(), true, async () => {
    submitted = true
    assert.equal(e.read().serverRevision, '2')
    await revoked.promise
    return true
  })
  await tick()
  assert.equal(await e.c.change(w => complete(w, 3)), false)
  assert.equal(submitted, false)
  sending.resolve()
  await tick()
  assert.equal(submitted, true)
  assert.equal(await e.c.change(w => complete(w, 3)), false)
  revoked.resolve()
  assert.equal(await exiting, true)
  assert.equal(JSON.parse(e.writes[0]).localRevision, '2')
  e.c.stop()
})

test('a stale ACK blocks protected logout and preserves the frozen workout', async () => {
  const e = await setup({ api: { snapshot: async () => ({ ...ack(e.read()), acceptedLocalRevision: '0' }) } })
  e.online(false)
  assert.equal(await e.c.change(w => complete(w)), true)
  e.online(true)
  assert.equal(await e.c.holdForLogout(session(), true, async () => assert.fail('logout called before confirmed ACK')), false)
  assert.equal(e.read().snapshot.performedSets.length, 1)
  assert.equal(e.read().pendingSnapshot.request.localRevision, '1')
  assert.equal(await e.c.holdForLogout(session(), false, async () => true), true)
  e.c.stop()
})
test('a detail-only read failure stays separate from failure to confirm a pending snapshot',async()=>{
  const e=await setup()
  e.api.detail=async()=>{throw new TypeError('network failure')}
  await e.c.retrySync()
  assert.equal(e.c.getSnapshot().syncStatus,'READ')
  assert.equal(workoutSaveStatus(e.c.getSnapshot(),false),'saved')
  e.online(false)
  assert.equal(await e.c.change(w=>complete(w)),true)
  assert.equal(workoutSaveStatus(e.c.getSnapshot(),false),'waiting')
  e.online(true)
  await e.c.retrySync()
  assert.equal(e.c.getSnapshot().syncStatus,'RECOVERING')
  assert.equal(workoutSaveStatus(e.c.getSnapshot(),false),'recovering')
  assert.equal(e.writes.length,0)
  assert.equal(e.read().snapshot.performedSets.length,1)
  e.c.stop()
})

test('snapshot confirmation keeps the first write ID across failed reads and clears it once saved', async t => {
  const requestId = crypto.randomUUID(), readId = crypto.randomUUID()
  let failure = true
  const e = await setup({ afterSend: () => { if (failure) throw { code: 'RESPONSE_INVALID', status: 200, requestId } } })
  t.after(() => e.c.stop())
  const detail = e.api.detail
  e.api.detail = async (...args) => {
    if (failure) throw { status: 503, requestId: readId }
    return detail(...args)
  }
  assert.equal(await e.c.change(w => complete(w)), true)
  await e.c.syncSettled()
  assert.equal(e.c.getSnapshot().syncDetails.requestId, requestId)
  await e.c.retrySync()
  assert.equal(e.c.getSnapshot().syncDetails.requestId, requestId)
  assert.equal(e.writes.length, 1)
  failure = false
  await e.c.retrySync()
  assert.equal(e.writes.length, 2)
  assert.equal(e.writes[1], e.writes[0])
  assert.equal(e.c.getSnapshot().syncIssue, null)
  assert.equal(e.c.getSnapshot().syncDetails, undefined)
})
test('frozen snapshot is exact V13, excludes input/timers, and sealing never changes revision',()=>{
  let w=change(local(),x=>complete(x));const revision=w.localRevision
  w=change(w,sync.sealSnapshot);assert.equal(w.localRevision,revision);assert.equal(w.pendingSnapshot.requestJson,JSON.stringify(w.pendingSnapshot.request))
  assert.deepEqual(Object.keys(w.pendingSnapshot.request).sort(),['dataGeneration','editorDeviceId','writerEpoch','localRevision','snapshot'].sort())
  assert.ok(v.snapshot(w.pendingSnapshot.request.snapshot));assert.equal(w.presence[w.snapshot.performedSets[0].id],'UNKNOWN')
  assert.equal(w.pendingSnapshot.request.snapshot.performedSets[0].weightKg,'62.5');assert.doesNotMatch(w.pendingSnapshot.requestJson,/drafts|timers|restPolicy|userId/)
})

test('v2 documents stay compatible, but a frozen request cannot escape its generation, device or epoch',()=>{
  const old=local();assert.equal(localWorkout(old),true)
  let w=change(old,x=>complete(x));w=change(w,sync.sealSnapshot);assert.equal(localWorkout(w),true)
  for(const [key,value] of [['dataGeneration','0'],['editorDeviceId',OTHER],['writerEpoch','1']]){
    const bad=structuredClone(w);bad.pendingSnapshot.request[key]=value;bad.pendingSnapshot.requestJson=JSON.stringify(bad.pendingSnapshot.request)
    assert.equal(localWorkout(bad),false)
  }
})
test('ACK only confirms sealed records; a completion and deletion made during send remain dirty',()=>{
  let w=change(local(),x=>complete(x));w=change(w,sync.sealSnapshot);const first=w.snapshot.performedSets[0].id, response=ack(w)
  const frozen=w.pendingSnapshot.requestJson
  w=change(w,x=>{m.undoSet(x,first);complete(x,2)})
  assert.equal(w.pendingSnapshot.requestJson,frozen);assert.equal(w.cancelled.sets[0].id,first);assert.ok(w.snapshot.deletedPerformedSetIds.includes(first))
  w=change(w,x=>sync.acceptSnapshot(x,response));assert.equal(w.snapshot.performedSets[0].ordinal,2);assert.equal(w.serverRevision,'1');assert.equal(w.localRevision,'2')
  assert.equal(w.presence[first],'SERVER_CONFIRMED');assert.equal(w.syncState,'UNSENT');assert.equal(w.confirmedDeletedSetIds.length,0)
  w=change(w,sync.sealSnapshot);const response2=ack(w,'2');assert.deepEqual(w.pendingSnapshot.request.snapshot.deletedPerformedSetIds,[first])
  w=change(w,x=>sync.acceptSnapshot(x,response2));assert.equal(w.syncState,'CLEAN');assert.deepEqual(w.confirmedDeletedSetIds,[first]);assert.equal(w.cancelled.sets.length,1)
})
test('low GET never classifies unknown delivery as local-only or deletes frozen request',()=>{
  let w=change(local(),x=>complete(x));w=change(w,sync.sealSnapshot);const frozen=w.pendingSnapshot.requestJson
  w=change(w,x=>sync.observeServer(x,session()));assert.equal(w.pendingSnapshot.requestJson,frozen);assert.ok(Object.values(w.presence).includes('UNKNOWN'))
  assert.throws(()=>change(w,sync.sealSnapshot));assert.throws(()=>change(w,x=>sync.acceptSnapshot(x,{...ack(w),acceptedLocalRevision:'2'})))
})
test('authoritative validation rejection can distinguish never-applied local records without losing their cancelled originals',()=>{
  let w=change(local(),x=>complete(x));w=change(w,sync.sealSnapshot);const id=w.snapshot.performedSets[0].id
  w=change(w,x=>m.undoSet(x,id));w=change(w,sync.rejectSnapshot)
  assert.equal(w.presence[id],'LOCAL_ONLY');assert.deepEqual(w.snapshot.deletedPerformedSetIds,[]);assert.equal(w.cancelled.sets[0].id,id);assert.ok(w.pendingSnapshot.rejected)
})
test('completion auto-sends only after durable local write and leaves original decimal draft intact',async()=>{
  const e=await setup();await e.c.change(w=>complete(w));await e.c.syncSettled()
  assert.equal(e.writes.length,1);assert.equal(e.remote().snapshot.state.performedSets.length,1);assert.equal(e.read().syncState,'CLEAN');assert.equal(e.read().drafts[E+':1'].weight,'62.500000')
  assert.equal(e.read().serverRevision,'1');assert.equal(e.read().localRevision,'1');e.c.stop()
})
test('draft edits, navigation and rest display never send snapshots',async()=>{
  const e=await setup();e.c.draft(E,1,{weight:'00062.',reps:''});await e.c.settled();await e.c.change(w=>{w.currentExerciseId=E;delete w.rests[E]});await tick()
  assert.equal(e.writes.length,0);assert.equal(e.read().localRevision,'0');e.c.stop()
})
test('additional completions and cancellation are coalesced behind an immutable in-flight snapshot',async()=>{
  const disk=gate();let first=true
  const e=await setup({beforeSend:async()=>{if(first){first=false;await disk.promise}}})
  await e.c.change(w=>complete(w));await tick();const frozen=e.read().pendingSnapshot.requestJson, id=e.read().snapshot.performedSets[0].id
  await e.c.change(w=>complete(w,2));await e.c.change(w=>m.undoSet(w,id));await e.c.change(w=>complete(w,3))
  assert.equal(e.writes.length,1);assert.equal(e.read().pendingSnapshot.requestJson,frozen)
  disk.resolve();await e.c.syncSettled();assert.equal(e.writes.length,2)
  const latest=JSON.parse(e.writes[1]);assert.equal(latest.localRevision,'4');assert.deepEqual(latest.snapshot.performedSets.map(r=>r.ordinal),[2,3]);assert.deepEqual(latest.snapshot.deletedPerformedSetIds,[id])
  assert.equal(e.read().syncState,'CLEAN');e.c.stop()
})
test('lost ACK reconciles by detail and identical replay without new revision or UUID',async()=>{
  let lose=true;const e=await setup({afterSend:async()=>{if(lose){lose=false;throw Error('lost after commit')}}})
  await e.c.change(w=>complete(w));await e.c.syncSettled();assert.equal(e.writes.length,2);assert.equal(e.writes[0],e.writes[1]);assert.equal(e.remote().snapshot.state.performedSets.length,1);assert.equal(e.read().localRevision,'1');assert.equal(e.read().syncState,'CLEAN');e.c.stop()
})
test('offline actual cardio measurements survive ACK loss with byte-identical replay and one remote record',async()=>{
  let lose=true;const e=await setup({afterSend:async()=>{if(lose){lose=false;throw Error('lost cardio ACK')}}})
  e.online(false)
  await e.c.change(w=>{m.addCardio(w,{kind:'TREADMILL',name:'offline run',targetSeconds:1800,targetDistanceKm:null,intensity:{mode:'SPEED',value:'20'},inclinePercent:null,resistance:null});const id=w.currentExerciseId;m.timerAction(w,id,'start',time);w.timers[id].speed='8';w.timers[id].speedSource='manual';m.completeCardio(w,id,time+1800000,undefined,true)})
  assert.equal(e.writes.length,0);const before=e.read().snapshot.cardioResults[0];assert.equal(before.result.distanceKm,null);assert.equal(projectCardioResult(before.result).distanceKm,'4')
  e.online(true);await e.c.retrySync();await e.c.syncSettled()
  assert.equal(e.writes.length,2);assert.equal(e.writes[0],e.writes[1]);assert.equal(e.remote().snapshot.state.cardioResults.length,1)
  assert.deepEqual(e.remote().snapshot.state.cardioResults[0].result.measurement,{actualSpeedKmh:'8',actualInclinePercent:null,distanceSource:'CALCULATED'});assert.equal(e.read().syncState,'CLEAN');e.c.stop()
})
test('offline explicit bodyweight load survives durable storage and lost ACK with identical replay',async()=>{
  let lose=true;const e=await setup({afterSend:async()=>{if(lose){lose=false;throw Error('lost bodyweight ACK')}}})
  try {
    e.online(false)
    await e.c.change(w=>{m.changeEquipment(w,E,{manufacturerId:null,loadType:'BODYWEIGHT'});m.changeWeight(w,E,'10.000001',false,time);m.editDraft(w,E,1,{reps:'8'});m.completeSet(w,E,1,time)})
    assert.equal(e.writes.length,0);assert.ok(localWorkout(e.read()));assert.equal(e.read().snapshot.performedSets[0].bodyweightLoad.additionalWeightKg,'10.000001')
    e.online(true);await e.c.retrySync();await e.c.syncSettled()
    assert.equal(e.writes.length,2);assert.equal(e.writes[0],e.writes[1]);assert.equal(e.remote().snapshot.state.performedSets.length,1)
    assert.equal(e.remote().snapshot.state.performedSets[0].bodyweightLoad.additionalWeightKg,'10.000001');assert.equal(e.read().syncState,'CLEAN')
  } finally { e.c.stop() }
})

test('edits coalesce behind a scheduled retry and manual confirmation keeps the same bytes',async()=>{
  let count=0;const e=await setup({api:{snapshot:async()=>{count++;throw Error('offline')}}})
  await e.c.change(w=>complete(w));await e.c.syncSettled();const frozen=e.read().pendingSnapshot.requestJson;assert.equal(count,2)
  await e.c.change(w=>complete(w,2));await e.c.syncSettled();assert.equal(count,2);assert.equal(e.read().pendingSnapshot.requestJson,frozen)
  await e.c.retrySync();assert.equal(count,4);assert.equal(e.read().pendingSnapshot.requestJson,frozen);e.c.stop()
})

test('failure reading detail after a durable ACK cannot strand newer sets', async t => {
  const e = await setup()
  t.after(() => e.c.stop())
  const detailStarted = gate(), finishRead = gate()
  const read = e.api.detail
  e.api.detail = async (...args) => {
    if (e.remote().localRevision === '1') {
      detailStarted.resolve()
      await finishRead.promise
      throw { status: 503 }
    }
    return read(...args)
  }
  await e.c.change(w => complete(w, 1))
  await detailStarted.promise
  assert.equal(e.read().serverRevision, '1')
  await e.c.change(w => complete(w, 2))
  assert.equal(e.read().snapshot.performedSets.length, 2)
  assert.equal(e.remote().snapshot.state.performedSets.length, 1)
  finishRead.resolve()
  await e.c.syncSettled()
  assert.equal(e.read().syncState, 'CLEAN')
  assert.deepEqual(e.remote().snapshot.state.performedSets, e.read().snapshot.performedSets)
})

test('a new durable set queued during a transient retry resumes after that attempt fails', async t => {
  t.mock.timers.enable({apis:['setTimeout','Date'],now:time+5000})
  const replayStarted = gate(), failReplay = gate()
  let sends = 0
  const e = await setup({ beforeSend: async () => {
    if (++sends === 1) throw { code: 'TIMEOUT' }
    if (sends === 2) {
      replayStarted.resolve()
      await failReplay.promise
      throw { code: 'TIMEOUT' }
    }
  } })
  t.after(() => e.c.stop())
  await e.c.change(w => complete(w, 1))
  await replayStarted.promise
  await e.c.change(w => complete(w, 2))
  failReplay.resolve()
  await e.c.syncSettled()
  assert.equal(e.writes.length,2)
  t.mock.timers.tick(2000)
  await e.c.syncSettled()
  assert.equal(e.writes.length, 4)
  assert.equal(new Set(e.writes.slice(0, 3)).size, 1)
  assert.equal(e.read().pendingSnapshot, null)
  assert.deepEqual(e.remote().snapshot.state.performedSets, e.read().snapshot.performedSets)
})
test('failure saving fixed payload prevents HTTP dispatch; the completed local fact survives',async()=>{
  const e=await setup();e.fail((next,previous)=>!!next.pendingSnapshot&&!previous.pendingSnapshot)
  await e.c.change(w=>complete(w));await e.c.syncSettled();assert.equal(e.writes.length,0);assert.equal(e.read().snapshot.performedSets.length,1);assert.equal(e.read().pendingSnapshot,undefined)
  e.fail(()=>false);await e.c.retrySync();assert.equal(e.writes.length,1);assert.equal(e.read().syncState,'CLEAN');e.c.stop()
})
test('a confirmed snapshot invalidates record reads only after the local ACK commits', async () => {
  const received = []
  const e = await setup({ onSaved: ack => received.push({ ack, durable: e.read().lastAck }) })
  e.online(false)
  assert.equal(await e.c.change(workout => complete(workout)), true)
  assert.equal(received.length, 0)
  e.online(true)
  await e.c.retrySync()
  assert.equal(received.length, 1)
  assert.equal(received[0].ack.userId, scope.userId)
  assert.deepEqual(received[0].durable, received[0].ack)
  e.c.stop()
})
test('ACK storage failure retains exact frozen request and confirms by duplicate retry later',async()=>{
  const e=await setup();e.fail((next,previous)=>previous.pendingSnapshot&&!next.pendingSnapshot)
  await e.c.change(w=>complete(w));await e.c.syncSettled();const original=e.read().pendingSnapshot.requestJson;assert.equal(e.remote().localRevision,'1');assert.equal(e.read().serverRevision,'0')
  e.fail(()=>false);await e.c.retrySync();assert.equal(e.writes.at(-1),original);assert.equal(e.read().pendingSnapshot,null);assert.equal(e.read().syncState,'CLEAN');e.c.stop()
})
test('restart after sealing but before dispatch resumes frozen body; newer local inputs survive',async()=>{
  let stored=change(local(),x=>complete(x));stored=change(stored,sync.sealSnapshot);const original=stored.pendingSnapshot.requestJson;stored=change(stored,x=>complete(x,2))
  const e=await setup({stored});assert.equal(e.writes[0],original);assert.equal(e.writes.length,2);assert.deepEqual(e.remote().snapshot.state.performedSets.map(r=>r.ordinal),[1,2]);e.c.stop()
})
test('unexpected server revision blocks replacement instead of silently rebaselining local state',async()=>{
  const server=session({localRevision:'9',version:'9'}), stored=change(local(),x=>complete(x)), e=await setup({server,stored})
  assert.equal(e.writes.length,0);assert.equal(e.read().localRevision,'1');assert.equal(e.c.getSnapshot().syncStatus,'CHECK');e.c.stop()
})
test('foreign takeover and AUTO_CLOSED stop writes and retain the old local original',async()=>{
  for(const patch of [{writerEpoch:'1',editorDeviceId:OTHER,version:'2'},{status:'AUTO_CLOSED',closedAt:new Date(time).toISOString(),version:'2'}]){
    const e=await setup();e.online(false);await e.c.change(w=>complete(w));const before=e.read()
    e.setServer(session(patch));e.online(true);await e.c.retrySync();assert.equal(e.writes.length,0);assert.equal(e.c.getSnapshot().writable,false);assert.deepEqual(e.read().snapshot,before.snapshot);assert.equal(e.read().writerEpoch,'0');e.c.stop()
  }
})
test('a save that meets a brief account read waits and continues by itself',async()=>{
  const response=gate();const e=await setup({afterSend:async()=>response.promise});await e.c.change(w=>complete(w));await tick();const frozen=e.writes[0]
  e.online(false);response.resolve();await tick()
  assert.equal(e.c.getSnapshot().syncStatus,'WAITING');assert.equal(e.c.getSnapshot().syncIssue,null);assert.ok(e.read().pendingSnapshot)
  e.online(true);await e.c.resumeSync(true);await tick()
  assert.equal(e.c.getSnapshot().syncStatus,'SAVED');assert.equal(e.read().pendingSnapshot,null);assert.equal(e.writes.every(body=>body===frozen),true)
  await e.c.change(w=>complete(w,2));await tick();assert.equal(e.read().serverRevision,'2');assert.equal(e.c.getSnapshot().syncStatus,'SAVED')
})
test('logout while waiting for server response prevents late ACK from touching another account',async()=>{
  const response=gate();const e=await setup({afterSend:async()=>response.promise});await e.c.change(w=>complete(w));await tick();const frozen=e.read().pendingSnapshot.requestJson
  e.authorize(false);e.online(false);e.c.stop();response.resolve();await tick();assert.equal(e.read().pendingSnapshot.requestJson,frozen);assert.equal(e.read().serverRevision,'0')
})
test('approval chain, PENDING facts and a reapproval preserve old recording context',()=>{
  let w=change(local(),x=>{m.changeWeight(x,E,'65',true,time);complete(x)});w=change(w,x=>m.changeWeight(x,E,'67.5',true,time+10));const original=structuredClone(w.snapshot.performedSets[0].weightContext)
  const server=session({localRevision:w.localRevision,version:'2',snapshot:{state:structuredClone(w.snapshot),approvalResults:w.snapshot.approvalRequests.map(r=>({id:r.id,sessionExerciseId:E,sequence:r.sequence,status:'PENDING',reason:'ROUTINE_CHANGED',approvalEventId:null,routineVersionBefore:null,routineVersionAfter:null,resolvedAt:null,resolvedByRequestId:null})),recordedContexts:[]}})
  w.serverRevision=w.localRevision;w.serverVersion='2';w.syncState='CLEAN';const ids=server.snapshot.approvalResults.map(r=>r.id)
  const request=sync.makeResolution(w,server,E,ids,'REAPPROVE','70.000000',{version:'5',approvedWeight:'60'},time+20)
  w.pendingResolution={request,requestJson:JSON.stringify(request),workingBefore:structuredClone(w.weights[E])}
  const resolved=structuredClone(server);resolved.version='3';resolved.snapshot.approvalResults.forEach(r=>{r.status='NOT_APPLIED';r.reason='REAPPROVED';r.resolvedAt=new Date(time+21).toISOString();r.resolvedByRequestId=request.newApprovalRequest.id})
  resolved.snapshot.state.approvalRequests.push({...request.newApprovalRequest,sessionExerciseId:E,previousRequestId:null,occurredAt:request.occurredAt})
  assert.equal(sync.resolutionFact(request,resolved),true);w=change(w,x=>sync.acceptResolution(x,resolved));assert.deepEqual(w.snapshot.performedSets[0].weightContext,original)
  assert.equal(w.weights[E].value,'70');assert.equal(w.weights[E].context.requestId,request.newApprovalRequest.id);assert.equal(w.snapshot.approvalRequests.length,3)
})
test('KEEP_CURRENT uses every pending ID and missing sources cannot be reapproved',()=>{
  const w=local(), server=session();server.snapshot.approvalResults=[{id:OTHER,sessionExerciseId:E,sequence:'1',status:'PENDING',reason:'SOURCE_REMOVED',approvalEventId:null,routineVersionBefore:null,routineVersionAfter:null,resolvedAt:null,resolvedByRequestId:null}]
  const keep=sync.makeResolution(w,server,E,[OTHER],'KEEP_CURRENT','',null,time);assert.equal(keep.newApprovalRequest,null)
  assert.throws(()=>sync.makeResolution(w,server,E,[],'KEEP_CURRENT','',null,time));assert.throws(()=>sync.makeResolution(w,server,E,[OTHER],'REAPPROVE','70',null,time))
})
function pendingCase(){
  const w=change(local(),x=>m.changeWeight(x,E,'65',true,time));w.serverRevision=w.localRevision;w.serverVersion='4';w.syncState='CLEAN'
  const r=w.snapshot.approvalRequests[0],result={id:r.id,sessionExerciseId:E,sequence:r.sequence,status:'PENDING',reason:'ROUTINE_CHANGED',approvalEventId:null,routineVersionBefore:null,routineVersionAfter:null,resolvedAt:null,resolvedByRequestId:null}
  w.approvalResults=[result]
  return{stored:w,server:session({localRevision:w.localRevision,version:'4',snapshot:{state:structuredClone(w.snapshot),approvalResults:[structuredClone(result)],recordedContexts:[]}}),ids:[r.id]}
}
function keepResult(server,request){
  const next=structuredClone(server);next.version=String(BigInt(next.version)+1n)
  next.snapshot.approvalResults.forEach(r=>{r.status='NOT_APPLIED';r.reason='KEPT_CURRENT';r.resolvedAt=new Date(time).toISOString()})
  return {...next,snapshot:{...next.snapshot,approvalResults:next.snapshot.approvalResults.filter(r=>request.pendingRequestIds.includes(r.id))}}
}
test('resolution intent is durable before HTTP and response loss is confirmed by server facts without repeating it',async()=>{
  const seed=pendingCase(),e=await setup(seed);let sent=0
  e.api.resolve=async(_scope,_id,request)=>{
    sent++;assert.equal(e.read().pendingResolution.requestJson,JSON.stringify(request));e.setServer(keepResult(e.remote(),request));throw Error('lost resolution ACK')
  }
  assert.equal(await e.c.resolveApproval(E,seed.ids,'KEEP_CURRENT',''),true);await e.c.syncSettled()
  assert.equal(sent,1);assert.equal(e.read().pendingResolution,null);assert.equal(e.read().approvalResults[0].status,'NOT_APPLIED');assert.equal(e.read().snapshot.approvalRequests[0].id,seed.ids[0]);e.c.stop()
})
test('resolution ACK storage failure resumes by GET without issuing a new resolution UUID or request',async()=>{
  const seed=pendingCase(),e=await setup(seed);let sent=0
  e.api.resolve=async(_scope,_id,request)=>{sent++;e.setServer(keepResult(e.remote(),request));return{}}
  e.fail((next,previous)=>previous.pendingResolution&&!next.pendingResolution)
  assert.equal(await e.c.resolveApproval(E,seed.ids,'KEEP_CURRENT',''),false)
  const fixed=e.read().pendingResolution.requestJson;e.fail(()=>false);await e.c.retrySync()
  assert.equal(sent,1);assert.ok(fixed);assert.equal(e.read().pendingResolution,null);e.c.stop()
})
test('rejected resolution is not silently rebased; a later explicit user decision uses the new expected version',async()=>{
  const seed=pendingCase(),e=await setup(seed),versions=[];let reject=true
  e.api.resolve=async(_scope,_id,request)=>{
    versions.push(request.expectedSessionVersion)
    if(reject){const s=e.remote();s.version='5';e.setServer(s);throw{status:409,code:'RESOLUTION_CONFLICT'}}
    e.setServer(keepResult(e.remote(),request));return{}
  }
  assert.equal(await e.c.resolveApproval(E,seed.ids,'KEEP_CURRENT',''),false);assert.ok(e.read().pendingResolution.rejected)
  await e.c.retrySync();assert.deepEqual(versions,['4']);reject=false
  assert.equal(await e.c.resolveApproval(E,seed.ids,'KEEP_CURRENT',''),true);assert.deepEqual(versions,['4','5']);e.c.stop()
})
test('concurrent retry triggers share one network slot',async()=>{
  const gateSend=gate();let sending=false
  const e=await setup({beforeSend:async()=>{assert.equal(sending,false);sending=true;await gateSend.promise;sending=false}})
  await e.c.change(w=>complete(w));await tick();const retries=Promise.all([e.c.retrySync(),e.c.retrySync(),e.c.retrySync()])
  gateSend.resolve();await retries;assert.equal(e.writes.length,1);assert.equal(e.read().syncState,'CLEAN');e.c.stop()
})

test('two simultaneous approval choices cannot prepare or send two resolutions',async()=>{
  const seed=pendingCase(),e=await setup(seed),hold=gate();let sent=0
  e.api.resolve=async(_scope,_id,request)=>{sent++;await hold.promise;e.setServer(keepResult(e.remote(),request));return{}}
  const first=e.c.resolveApproval(E,seed.ids,'KEEP_CURRENT','');await tick()
  assert.equal(await e.c.resolveApproval(E,seed.ids,'KEEP_CURRENT',''),false);assert.equal(sent,1)
  const before=e.read();assert.equal(await e.c.change(w=>m.changeWeight(w,E,'72.5',true,time+30)),false)
  assert.deepEqual(e.read(),before);assert.equal(await e.c.change(w=>m.changeWeight(w,E,'72.5',false,time+31)),true)
  hold.resolve();assert.equal(await first,true);assert.equal(sent,1);e.c.stop()
})

test('cardio confirmation, tombstone and re-completion preserve decimal source and use distinct UUIDs',async()=>{
  const e=await setup();await e.c.change(w=>m.addCardio(w,{kind:'OUTDOOR',name:'야외',targetSeconds:60,targetDistanceKm:null,intensity:null,inclinePercent:null,resistance:null}));await e.c.syncSettled()
  const id=e.read().currentExerciseId,count=e.writes.length
  await e.c.change(w=>m.timerAction(w,id,'start',time));e.c.cardioDraft(id,{distance:'0001.250000',bpm:'120'});await e.c.settled();await e.c.syncSettled();assert.equal(e.writes.length,count)
  await e.c.change(w=>m.completeCardio(w,id,time+1000));await e.c.syncSettled();const first=e.read().snapshot.cardioResults[0]
  assert.equal(e.remote().snapshot.state.cardioResults[0].result.distanceKm,'1.25');assert.equal(e.read().timers[id].distance,'0001.250000')
  await e.c.change(w=>m.undoCardio(w,first.id));await e.c.syncSettled()
  assert.deepEqual(e.remote().snapshot.state.deletedCardioResultIds,[first.id]);assert.deepEqual(e.read().confirmedDeletedCardioIds,[first.id])
  await e.c.change(w=>m.completeCardio(w,id,time+2000));await e.c.syncSettled()
  assert.notEqual(e.read().snapshot.cardioResults[0].id,first.id);assert.deepEqual(e.read().cancelled.cardio,[first]);e.c.stop()
})
test('a data-generation mismatch stops the sender and preserves fixed local data',async()=>{
  const e=await setup();e.online(false);await e.c.change(w=>complete(w));const before=e.read()
  e.api.detail=async()=>{throw{status:409,code:'DATA_GENERATION_MISMATCH'}};e.online(true);await e.c.retrySync()
  assert.equal(e.c.getSnapshot().writable,false);assert.equal(e.writes.length,0);assert.deepEqual(e.read(),before);e.c.stop()
})

test('generation changes during approval preparation also stop writes without saving or sending a resolution',async()=>{
  const seed=pendingCase(),e=await setup(seed),before=e.read();let reads=0,sent=0
  e.api.detail=async()=>{if(++reads===2)throw{status:409,code:'DATA_GENERATION_MISMATCH'};return e.remote()}
  e.api.resolve=async()=>{sent++;return{}}
  assert.equal(await e.c.resolveApproval(E,seed.ids,'KEEP_CURRENT',''),false)
  assert.equal(e.c.getSnapshot().writable,false);assert.equal(sent,0);assert.equal(e.read().pendingResolution,undefined)
  assert.deepEqual(e.read().snapshot,before.snapshot);e.c.stop()
})

for (const deload of [false, true]) {
  for (const memoFirst of [false, true]) test(`parallel memo and snapshot share no invalidation gap (deload=${deload}, memoFirst=${memoFirst})`, async t => {
    const server = deload ? deloadSession() : session()
    const e = await setup({server, stored: m.createLocalWorkout(server)})
    t.after(() => e.c.stop())
    const owner = gate(), resumeOwner = gate(), refresh = gate(), resumeRefresh = gate()
    let sessions = 0, tokens = 0, memos = 0
    const auth = new AuthController(new AuthApi(async (path, init) => {
      if (path.endsWith('/session')) {
        if (++sessions === 3) { owner.resolve(); await resumeOwner.promise }
        return Response.json({userId:scope.userId,tier:'FREE'})
      }
      if (path.endsWith('/csrf')) {
        if (++tokens === 3) { refresh.resolve(); await resumeRefresh.promise }
        return Response.json({headerName:'X-CSRF-TOKEN',token:'fixture-' + tokens})
      }
      assert.equal(init.headers['X-CSRF-TOKEN'], 'fixture-' + (tokens === 3 && !memos && !e.writes.length ? 2 : 3))
      if (path.includes('exercise-combination-memos/')) {
        memos++
        return Response.json({...scope,text:null,outcome:'APPLIED',version:'1',updatedAt:new Date(time).toISOString()})
      }
      assert.ok(path.endsWith('/snapshot'))
      return Response.json(await send(scope,server.id,JSON.parse(init.body)))
    }))
    await auth.start()
    const api = new WorkoutApi(auth), send = e.api.snapshot
    e.api.snapshot = api.snapshot.bind(api)
    const memo = () => api.saveCombinationMemo(scope,{exerciseId:server.initialPlan.weightExercises[0].standardExerciseId,manufacturerId:null,loadType:null},
      {dataGeneration:scope.dataGeneration,writerId:crypto.randomUUID(),writerRevision:'1',text:null},new AbortController().signal)
    const snapshot = async () => {assert.ok(await e.c.change(w=>complete(w)));await e.c.syncSettled()}
    const first = memoFirst ? memo() : snapshot()
    await owner.promise
    const second = memoFirst ? snapshot() : memo()
    await refresh.promise
    resumeOwner.resolve()
    await first
    resumeRefresh.resolve()
    await second
    assert.equal(e.writes.length,1)
    assert.equal(memos,1)
    assert.equal(workoutSaveStatus(e.c.getSnapshot(),false),'saved')
  })
  test(`four single retry slots, no duplicates, next edit restores (deload=${deload})`,async t=>{
    t.mock.timers.enable({apis:['setTimeout','Date'],now:time+5000})
    const server = deload ? deloadSession() : session()
    let fail=true
    const e=await setup({server,stored:m.createLocalWorkout(server),beforeSend(){if(fail)throw new AuthError('TIMEOUT')}})
    t.after(()=>e.c.stop())
    await e.c.change(w=>complete(w));await e.c.syncSettled()
    let calls=2
    for(const delay of [2000,5000,10000,30000]){
      assert.equal(workoutSaveStatus(e.c.getSnapshot(),false),'recovering')
      t.mock.timers.tick(delay-1);await tick();assert.equal(e.writes.length,calls)
      t.mock.timers.tick(1);await e.c.syncSettled();assert.equal(e.writes.length,++calls)
    }
    assert.equal(workoutSaveStatus(e.c.getSnapshot(),false),'check')
    t.mock.timers.tick(60000);await tick()
    assert.equal(e.writes.length,6);assert.equal(new Set(e.writes).size,1)
    fail=false;await e.c.change(w=>complete(w,2));await e.c.syncSettled()
    assert.equal(e.remote().snapshot.state.performedSets.length,2)
    assert.equal(e.read().syncState,'CLEAN')
  })
}
for (const status of [429,503]) test('honor Retry-After and merge event and timer '+status,async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:time+5000})
  let fail=true
  const e=await setup({beforeSend(){if(fail)throw new AuthError('RATE_LIMITED',status,7,'http')}})
  t.after(()=>e.c.stop())
  await e.c.change(w=>complete(w));await e.c.syncSettled()
  fail=false
  t.mock.timers.tick(6999);await e.c.retrySync();assert.equal(e.writes.length,1)
  t.mock.timers.tick(1);await Promise.all([e.c.resumeSync(),e.c.resumeSync(),e.c.retrySync()])
  assert.equal(e.writes.length,2);assert.equal(e.read().syncState,'CLEAN')
})
test('keep first inconclusive evidence and last rejection without replaying a permanent failure',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  let attempts=0
  const e=await setup({beforeSend(){throw ++attempts===1?{status:500}:{status:422,code:'INVALID_SNAPSHOT'}}})
  t.after(()=>e.c.stop())
  await e.c.change(w=>complete(w));await e.c.syncSettled()
  const state=e.c.getSnapshot()
  assert.equal(state.syncDetails.status,500);assert.equal(state.lastSyncFailure.status,422)
  assert.equal(workoutSaveStatus(state,false),'failed')
  await e.c.resumeSync();t.mock.timers.tick(60000);await tick()
  assert.equal(e.writes.length,2)
  assert.equal(e.read().pendingSnapshot.requestJson,e.writes[0])
})

for (const status of [401, 403, 409]) test('no automatic replay of HTTP '+status+' even if conflict detail fails', async t => {
  t.mock.timers.enable({apis:['setTimeout','Date'],now:time+5000})
  let deny = true
  const e = await setup({beforeSend(){ if(deny) throw new AuthError('DENIED',status,0,'http') }})
  t.after(()=>e.c.stop())
  if(status===409) e.api.detail = async()=>{throw {status:503}}
  await e.c.change(w=>complete(w)); await e.c.syncSettled()
  assert.equal(e.c.getSnapshot().syncDetails.status,status)
  const frozen = e.read().pendingSnapshot.requestJson
  await e.c.resumeSync(); t.mock.timers.tick(60000); await tick()
  assert.equal(e.writes.length,1)
  if(status===401){
    deny=false; await e.c.resumeSync(true)
    assert.equal(e.writes[1],frozen)
    assert.equal(e.read().syncState,'CLEAN')
  }
})

test('an edit during the timer PUT does not start a second retry cycle',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:time+5000})
  const entered=gate(), finish=gate()
  let sends=0
  const e=await setup({async beforeSend(){
    if(++sends===3){ entered.resolve(); await finish.promise }
    throw {status:500}
  }})
  t.after(()=>e.c.stop())
  await e.c.change(w=>complete(w)); await e.c.syncSettled()
  t.mock.timers.tick(2000); await entered.promise
  await e.c.change(w=>complete(w,2)); finish.resolve(); await e.c.syncSettled()
  assert.equal(sends,3)
  t.mock.timers.tick(4999); await tick(); assert.equal(sends,3)
  t.mock.timers.tick(1); await e.c.syncSettled(); assert.equal(sends,4)
  assert.equal(new Set(e.writes).size,1)
  assert.equal(e.read().snapshot.performedSets.length,2)
})

test('late ACK cannot clear the local failure of a newer set',async t=>{
  const entered=gate(), finish=gate()
  const e=await setup({async beforeSend(){entered.resolve();await finish.promise}})
  t.after(()=>e.c.stop())
  await e.c.change(w=>complete(w)); await entered.promise
  e.fail(w=>w.snapshot.performedSets.length===2)
  assert.equal(await e.c.change(w=>complete(w,2)),false)
  finish.resolve(); await e.c.syncSettled()
  assert.equal(e.remote().snapshot.state.performedSets.length,1)
  assert.equal(workoutSaveStatus(e.c.getSnapshot(),false),'failed')
  e.fail(()=>false)
  await e.c.change(w=>complete(w,2)); await e.c.syncSettled()
  assert.equal(workoutSaveStatus(e.c.getSnapshot(),false),'saved')
})

test('a cleared CSRF generation never dispatches its prepared token or accepts a late refresh', async()=>{
  const read=gate(), release=gate()
  let count=0
  const api=new AuthApi(async path=>{
    assert.equal(path,'/api/v1/auth/csrf')
    if(++count===2){read.resolve();await release.promise}
    return Response.json({headerName:'X-CSRF-TOKEN',token:'fixture'})
  })
  const prepared=await api.refreshCsrf()
  const pending=api.refreshCsrf()
  await read.promise
  api.clearCsrf()
  release.resolve()
  await assert.rejects(pending,{code:'REQUEST_SUPERSEDED'})
  await assert.rejects(api.workoutRequest('/api/v1/workout-settings','PATCH',{},new AbortController().signal,prepared),
    {code:'CSRF_INVALID',beforeDispatch:true})
  assert.equal(count,2)
})

for (const deload of [false, true]) test('rapid edits, undo and re-completion while navigating during PUT, deload='+deload, async t=>{
  const server=deload ? deloadSession() : session()
  const sent=gate(), ackReady=gate()
  const e=await setup({server,stored:m.createLocalWorkout(server),async beforeSend(){sent.resolve();await ackReady.promise}})
  t.after(()=>e.c.stop())
  await e.c.change(w=>complete(w)); await sent.promise
  const first=e.read().snapshot.performedSets[0], original=e.read().pendingSnapshot.requestJson
  const results=await Promise.all([
    e.c.change(w=>m.undoSet(w, first.id)),
    e.c.change(w=>m.editDraft(w,E,1,{weight:'50.25',reps:'7'})),
    e.c.change(w=>m.editDraft(w,E,1,{weight:'52.75',reps:'9'})),
    e.c.change(w=>m.completeSet(w,E,1,time+20)),
    e.c.change(w=>m.addWeight(w,server.initialPlan.weightExercises[0].standardExerciseId,'다음 운동')),
  ])
  assert.ok(results.every(Boolean))
  const current=e.read()
  assert.notEqual(current.currentExerciseId,E)
  assert.equal(current.pendingSnapshot.requestJson,original)
  assert.equal(e.writes.length,1)
  ackReady.resolve();await e.c.syncSettled()
  assert.equal(e.writes.length,2)
  const rows=e.remote().snapshot.state.performedSets
  assert.equal(rows.length,1)
  assert.notEqual(rows[0].id,first.id)
  assert.equal(rows[0].reps,9)
  assert.equal(rows[0].weightKg,'52.75')
  assert.equal(e.read().currentExerciseId,current.currentExerciseId)
  assert.equal(e.read().syncState,'CLEAN')
})
