import { rememberWorkoutGeneration } from '../src/features/workout-online/workout-generation.ts'
import { activeRestPolicy, cacheWorkoutSettings, cachedWorkoutSettings, matchesWorkoutSettings } from '../src/features/workout-online/workout-settings.ts'
import { restSeconds } from '../src/features/workout-local/model.ts'
import { restExample } from '../src/features/settings/rest-labels.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AuthApi, AuthError } from '../src/features/auth/api.ts'
import { AuthController } from '../src/features/auth/controller.ts'
import { WorkoutApi, WorkoutApiError } from '../src/features/workout-online/api.ts'
import { WorkoutOnlineController, startBody } from '../src/features/workout-online/controller.ts'
import { LocalStoreError, WorkoutStore } from '../src/features/workout-online/storage.ts'
import { searchExercises } from '../src/features/workout-online/catalog.ts'
import { cardioPlan, draftCardio } from '../src/features/workout-online/cardio-draft.ts'
import { suggestedWeight } from '../src/features/workout-online/recent-performance.ts'
import * as validate from '../src/features/workout-online/validation.ts'
import { USER, OTHER, DEVICE, ROUTINE, scope, start, session, deloadSession, routine, bootstrap } from './fixtures/workout-online-data.mjs'
import { handoffTransport } from './fixtures/handoff-transport.mjs'

const gate=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve}}
const settle=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r))}
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}})

test('bootstrap starts shared catalog reads before the account scope resolves', async () => {
  const routines = gate()
  const paths = []
  const replies = {
    '/api/v1/standard-exercises/search-data': { schemaVersion: 1, exercises: [] },
    '/api/v1/manufacturers': { manufacturers: [] },
    '/api/v1/workout-settings': bootstrap.settings,
    '/api/v1/workout-settings/manufacturers': { ...scope, version: '0', useAll: true, selectedIds: [], lockedIds: [], routineCounts: {} },
    '/api/v1/workout-sessions/active': { ...scope, session: null },
  }
  const api = new WorkoutApi({ async workoutRequest(owner, path) {
    assert.equal(owner, USER)
    paths.push(path)
    if (path === '/api/v1/routines') return { status: 200, data: await routines.promise }
    assert.ok(Object.hasOwn(replies, path))
    return { status: 200, data: replies[path] }
  } })
  const pending = api.bootstrap(USER, new AbortController().signal)
  assert.deepEqual(paths, ['/api/v1/routines', '/api/v1/standard-exercises/search-data', '/api/v1/manufacturers'])
  routines.resolve({ ...scope, routines: bootstrap.routines })
  assert.deepEqual(await pending, { active: null, data: { scope, routines: bootstrap.routines, exercises: [], manufacturers: [],
    settings: bootstrap.settings, manufacturerPreferences: replies['/api/v1/workout-settings/manufacturers'] } })
  assert.deepEqual(paths.slice(3), ['/api/v1/workout-settings', '/api/v1/workout-settings/manufacturers', '/api/v1/workout-sessions/active'])
})

test('session validation requires the server-confirmed deload origin and matching sealed plan', () => {
  assert.ok(validate.session(session()))
  assert.ok(validate.session(deloadSession()))
  const missingOrigin = deloadSession()
  delete missingOrigin.initialPlan.deloadOrigin
  assert.equal(validate.session(missingOrigin), false)
  const missingMembership = deloadSession()
  delete missingMembership.deloadPlanId
  assert.equal(validate.session(missingMembership), false)
  assert.equal(validate.session({ ...deloadSession(), deloadPeriodId: OTHER }), false)
  assert.equal(validate.session({ ...session(), deloadPlanId: OTHER }), false)
  const wrongWeight = deloadSession()
  wrongWeight.initialPlan.weightExercises[0].initialWeightKg = '51'
  assert.equal(validate.session(wrongWeight), false)
  const wrongDate = deloadSession()
  wrongDate.workoutDate = '2026-10-30'
  assert.equal(validate.session(wrongDate), false)
  assert.equal(validate.session(deloadSession({ startedAt: '2026-10-31T15:00:00Z' })), false)
  const wrongSource = deloadSession()
  wrongSource.initialPlan.deloadOrigin.initialSource.weights[0].sourceRoutineId = null
  assert.equal(validate.session(wrongSource), false)
  const wrongVersion = deloadSession()
  wrongVersion.initialPlan.deloadOrigin.version = '1'
  assert.equal(validate.session(wrongVersion), false)
})

test('common detail and active endpoints accept deload but the general START cannot confirm it', async () => {
  const active = deloadSession({ id: start.id })
  const api = new WorkoutApi({ workoutRequest: async (_user, path) => ({
    status: path === '/api/v1/workout-sessions' ? 201 : 200,
    data: path.endsWith('/active') ? { ...scope, session: active } : active,
  }) })
  const signal = new AbortController().signal
  assert.deepEqual(await api.detail(scope, active.id, signal), active)
  assert.deepEqual((await api.active(scope, signal)).session, active)
  await assert.rejects(api.start(scope, start, signal), { code: 'RESPONSE_INVALID' })
})
function setup(options={}) {
  let authState={status:'authenticated',userId:USER,pending:null},listeners=new Set(),attempt=null,copies=[],starts=[],failSave=false,failPrepare=false
  const auth={getSnapshot:()=>authState,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)}}
  const change=patch=>{authState={...authState,...patch};for(const fn of listeners)fn()}
  const api={bootstrap:async userId=>({...structuredClone(bootstrap),scope:{...scope,userId}}),active:async()=>({...scope,session:null}),routine:async()=>structuredClone(routine),detail:async()=>session(),
    start:async(_scope,body)=>{starts.push(structuredClone(body));return session({id:body.id,startedAt:body.startedAt,workoutDate:body.workoutDate,startedTimeZone:body.startedTimeZone,editorDeviceId:body.editorDeviceId})},...options}
  const loadData=api.bootstrap
  // The first load answers with the active workout as well.
  api.bootstrap=async(userId,signal)=>{const data=await loadData(userId,signal);return{data,active:(await api.active(data.scope,signal)).session}}
  const store={deviceId:async()=>DEVICE,attempt:async()=>attempt,copies:async()=>structuredClone(copies),prepareStart:async(s,body)=>{
    if(failPrepare)throw new LocalStoreError();attempt??={...s,request:structuredClone(body),requestJson:JSON.stringify(body)};return structuredClone(attempt)},
    rejectStart: async (owner, bytes) => {
      if (attempt?.userId !== owner.userId || attempt.dataGeneration !== owner.dataGeneration || attempt.requestJson !== bytes) return false
      attempt = null
      return true
    }, saveSession:async(s,value,id)=>{
      if(failSave)throw new LocalStoreError();copies=[{...s,sessionId:value.id,editorDeviceId:value.editorDeviceId,writerEpoch:value.writerEpoch,server:structuredClone(value)}];if(attempt?.request.id===id)attempt=null}}
  const controller=new WorkoutOnlineController(api,store),disconnect=controller.connect(auth)
  return {controller,disconnect,change,store,api,starts,getAttempt:()=>attempt,getCopies:()=>copies,setFailSave:v=>{failSave=v},setFailPrepare:v=>{failPrepare=v}}
}
test('IndexedDB initialization preserves the actual exception and distinguishes access from capacity', async () => {
  const denied = new DOMException('blocked by browser settings', 'SecurityError')
  const missing = new WorkoutStore({ open() { throw denied } })
  await assert.rejects(() => missing.deviceId(true), error => error instanceof LocalStoreError
    && error.cause === denied && error.errorName === 'SecurityError' && /저장 설정/.test(error.message))
  const full = new LocalStoreError(new DOMException('write capacity exceeded', 'QuotaExceededError'), 'request')
  assert.equal(full.errorName, 'QuotaExceededError')
  assert.match(full.message, /저장 공간이 부족/)
})

test('ACTIVE, detail and observed responses cannot replace a known deload with a general session', async () => {
  const deload = deloadSession()
  const general = session({ id: deload.id, version: '1' })
  let active = deload
  const s = setup({ active: async () => ({ ...scope, session: active }), detail: async () => general })
  try {
    await settle()
    assert.equal(s.controller.getSnapshot().detail.initialPlan.routineId, null)
    active = general
    await s.controller.refresh()
    assert.equal(s.controller.getSnapshot().detail.initialPlan.routineId, null)
    assert.equal(s.controller.getSnapshot().issueCode, 'RESPONSE_INVALID')
    assert.equal(await s.controller.showDetail(deload.id), null)
    s.controller.observeSession(general)
    assert.equal(s.controller.getSnapshot().detail.initialPlan.routineId, null)
    assert.equal(s.getCopies()[0].server.initialPlan.routineId, null)
  } finally { s.disconnect() }
})

test('storage verification distinguishes pending work from an actual START blocker', async () => {
  const s = setup()
  try {
    await settle()
    let receivedWriteCheck
    const disk = gate()
    s.store.deviceId = async checkWrite => {
      receivedWriteCheck = checkWrite
      await disk.promise
      throw new LocalStoreError(new DOMException('write denied', 'QuotaExceededError'), 'request')
    }
    const refreshing = s.controller.refresh()
    await settle()
    const probing = s.controller.getSnapshot()
    assert.equal(receivedWriteCheck, true)
    assert.equal(probing.busy, true)
    assert.equal(probing.localIssue, undefined)
    disk.resolve()
    await refreshing
    assert.equal(s.controller.getSnapshot().localReady, false)
    assert.match(s.controller.getSnapshot().localIssue, /저장 공간이 부족/)
    await s.controller.select(ROUTINE)
    await s.controller.start()
    assert.equal(s.starts.length, 0)
  } finally { s.disconnect() }
})

test('a pending or failed same-account bootstrap retains the verified exercise workspace', async () => {
  const s = setup()
  try {
    await settle()
    const verified = s.controller.getSnapshot()
    const read = gate()
    s.api.bootstrap = async () => { await read.promise; throw Error('transient read failure') }
    const refreshing = s.controller.refresh()
    assert.equal(s.controller.getSnapshot().busy, true)
    assert.equal(s.controller.getSnapshot().data, verified.data)
    read.resolve()
    await refreshing
    assert.equal(s.controller.getSnapshot().data, verified.data)
    assert.ok(s.controller.getSnapshot().issue)
  } finally { s.disconnect() }
})
test('overview refresh deduplicates routine reads, reuses the catalog and verifies a generation change', async t => {
  const s = setup()
  t.after(s.disconnect)
  await settle()
  const before = s.controller.getSnapshot()
  const response = gate()
  let reads = 0
  s.api.routines = async owner => {
    assert.equal(owner, before.scope)
    reads++
    await response.promise
    return { ...scope, routines: [{ ...bootstrap.routines[0], version: '9007199254740995' }] }
  }
  const pending = s.controller.refresh(false, 'overview')
  await s.controller.refresh(false, 'overview')
  assert.equal(reads, 1)
  assert.equal(s.controller.getSnapshot().data, before.data)
  response.resolve()
  await pending
  const updated = s.controller.getSnapshot()
  assert.equal(updated.data.exercises, before.data.exercises)
  assert.equal(updated.data.routines[0].version, '9007199254740995')
  assert.equal(updated.recordsRevision, before.recordsRevision)
  assert.equal(updated.overviewRevision, before.overviewRevision + 1)

  const nextScope = { ...scope, dataGeneration: String(BigInt(scope.dataGeneration) + 1n) }
  s.api.routines = async () => { throw new WorkoutApiError('DATA_GENERATION_MISMATCH', 409) }
  s.api.bootstrap = async () => {
    assert.equal(s.controller.getSnapshot().data, null)
    return { active: null, data: { ...structuredClone(bootstrap), scope: nextScope } }
  }
  s.api.active = async () => ({ ...nextScope, session: null })
  await s.controller.refresh(false, 'overview')
  assert.deepEqual(s.controller.getSnapshot().scope, nextScope)
  assert.notEqual(s.controller.getSnapshot().data.exercises, before.data.exercises)
})

test('opening a different closed record does not invalidate summary data; observing a saved revision does', async () => {
  const s = setup({detail: async (_scope, id) => session({id, status:'FINISHED'})})
  try {
    await settle()
    const before = s.controller.getSnapshot().recordsRevision
    await s.controller.showDetail(start.id)
    await s.controller.showDetail(OTHER)
    assert.equal(s.controller.getSnapshot().recordsRevision, before)
    const detail = s.controller.getSnapshot().detail
    s.controller.observeSession(detail)
    assert.equal(s.controller.getSnapshot().recordsRevision, before)
    s.controller.observeSession({...detail, version:'1'})
    assert.equal(s.controller.getSnapshot().recordsRevision, before + 1)
  } finally { s.disconnect() }
})
test('saving the open workout is told apart from a change to past records', async () => {
  const s = setup({detail: async (_scope, id) => session({id, status:'FINISHED'})})
  const settled = () => { const state = s.controller.getSnapshot(); return state.recordsRevision - state.progressSaves }
  try {
    await settle()
    const before = s.controller.getSnapshot(), records = settled()
    s.controller.observeWorkoutSave(before.scope)
    assert.equal(s.controller.getSnapshot().recordsRevision, before.recordsRevision + 1)
    assert.equal(settled(), records)
    s.controller.observeWorkoutSave({ ...before.scope, dataGeneration: '9' })
    assert.equal(s.controller.getSnapshot().recordsRevision, before.recordsRevision + 1)
    await s.controller.showDetail(start.id)
    s.controller.observeSession({ ...s.controller.getSnapshot().detail, version: '1' })
    assert.equal(settled(), records + 1)
  } finally { s.disconnect() }
})

test('confirmed record deletion invalidates visible rows once and is scoped to the account and generation', async t => {
  const s = setup()
  t.after(s.disconnect)
  await settle()
  const revision = s.controller.getSnapshot().recordsRevision
  const deleted = session({ status: 'FINISHED', version: '2', deletedAt: '2026-10-31T13:00:00Z' })
  s.controller.observeClosedRecord({ ...deleted, userId: OTHER }, true)
  assert.equal(s.controller.getSnapshot().deletedRecords.size, 0)
  s.controller.observeClosedRecord(deleted)
  s.controller.observeClosedRecord(deleted)
  assert.deepEqual([...s.controller.getSnapshot().deletedRecords], [deleted.id])
  assert.equal(s.controller.getSnapshot().recordsRevision, revision + 1)

  const nextScope = { ...scope, dataGeneration: (BigInt(scope.dataGeneration) + 1n).toString() }
  s.api.bootstrap = async () => ({ active: null, data: { ...structuredClone(bootstrap), scope: nextScope } })
  s.api.active = async () => ({ ...nextScope, session: null })
  await s.controller.refresh()
  s.controller.observeClosedRecord(deleted, true)
  assert.deepEqual(s.controller.getSnapshot().scope, nextScope)
  assert.equal(s.controller.getSnapshot().deletedRecords.size, 0)
})
test('session recheck never returns or persists an older response and does not duplicate the GET',async t=>{
  const s=setup({active:async()=>({...scope,session:session({version:'1'})})})
  t.after(s.disconnect)
  await settle()
  const response=gate()
  let reads=0
  s.api.detail=async()=>{reads++;await response.promise;return session({version:'1'})}
  const checking=s.controller.showDetail(start.id)
  assert.equal(await s.controller.showDetail(start.id),null)
  s.controller.observeSession(session({version:'2'}))
  response.resolve()
  assert.equal(await checking,null)
  assert.equal(reads,1)
  assert.equal(s.controller.getSnapshot().detail.version,'2')
  assert.equal(s.getCopies()[0].server.version,'1')
  s.api.detail=async()=>session({version:'2'})
  assert.equal((await s.controller.showDetail(start.id)).version,'2')
  assert.equal(s.getCopies()[0].server.version,'2')
})
test('confirmed approval refreshes the list once per version and preserves the closed plan and local copy', async t => {
  let reads = 0
  const version = String(BigInt(routine.version) + 1n)
  const finished = session({ status: 'FINISHED', endedAt: '2026-10-31T12:30:00Z', closedAt: '2026-10-31T12:30:01Z' })
  const s = setup({
    detail: async () => finished,
    routines: async () => { reads++; return { ...scope, routines: [{ ...bootstrap.routines[0], version }] } },
    routine: async () => ({ ...routine, version }),
  })
  t.after(s.disconnect)
  await settle()
  await s.controller.showDetail(finished.id)
  const copies = s.getCopies()
  const statisticsRevision = s.controller.getSnapshot().recordsRevision
  s.controller.observeRoutineApproval(scope, ROUTINE, version)
  s.controller.observeRoutineApproval(scope, ROUTINE, version)
  await settle()
  s.controller.observeRoutineApproval(scope, ROUTINE, version)
  assert.equal(reads, 1)
  assert.equal(s.controller.getSnapshot().recordsRevision, statisticsRevision + 1)
  assert.equal(s.controller.getSnapshot().data.routines[0].version, version)
  assert.equal(s.controller.getSnapshot().routineRefreshes.size, 0)
  assert.equal(s.controller.getSnapshot().detail.initialPlan.routineVersion, routine.version)
  assert.deepEqual(s.getCopies(), copies)
  await s.controller.select(ROUTINE)
  await s.controller.start()
  assert.equal(s.starts.length, 1)
})
test('failed approval refresh blocks only the affected new START and retries only the list', async t => {
  let reads = 0
  const version = String(BigInt(routine.version) + 1n)
  const s = setup({
    routines: async () => {
      if (++reads === 1) throw Error('offline')
      return { ...scope, routines: [{ ...bootstrap.routines[0], version }] }
    },
    routine: async (_scope, id) => ({ ...routine, id }),
  })
  t.after(s.disconnect)
  await settle()
  s.controller.observeRoutineApproval(scope, ROUTINE, version)
  await settle()
  assert.equal(s.controller.getSnapshot().routineRefreshes.get(ROUTINE).failed, true)
  await s.controller.select(ROUTINE)
  await s.controller.start()
  assert.equal(s.starts.length, 0)
  assert.equal(s.getAttempt(), null)
  await s.controller.select(OTHER)
  await s.controller.start()
  assert.equal(s.starts[0].routineId, OTHER)
  const active = s.controller.getSnapshot().active
  const copies = s.getCopies()
  s.controller.retryRoutineRefresh(ROUTINE)
  await settle()
  assert.equal(reads, 2)
  assert.equal(s.controller.getSnapshot().data.routines[0].version, version)
  assert.equal(s.controller.getSnapshot().routineRefreshes.size, 0)
  assert.equal(s.controller.getSnapshot().active, active)
  assert.deepEqual(s.getCopies(), copies)
})
test('newer approval and account or generation changes discard late list results', async t => {
  let generation = scope.dataGeneration
  const reads = []
  const s = setup({
    bootstrap: async userId => ({ ...bootstrap, scope: { userId, dataGeneration: generation } }),
    routines: async (_scope, signal) => {
      const pending = gate(); reads.push({ ...pending, signal })
      return pending.promise
    },
  })
  t.after(s.disconnect)
  await settle()
  const v1 = String(BigInt(routine.version) + 1n), v2 = String(BigInt(v1) + 1n), v3 = String(BigInt(v2) + 1n)
  const list = version => ({ ...scope, routines: [{ ...bootstrap.routines[0], version }] })
  s.controller.observeRoutineApproval(scope, ROUTINE, v1)
  s.controller.observeRoutineApproval(scope, ROUTINE, v2)
  assert.equal(reads[0].signal.aborted, true)
  reads[1].resolve(list(v2)); await settle()
  reads[0].resolve(list(v1)); await settle()
  assert.equal(s.controller.getSnapshot().data.routines[0].version, v2)
  s.controller.observeRoutineApproval(scope, ROUTINE, v3)
  generation = '0'
  await s.controller.refresh()
  reads[2].resolve(list(v3)); await settle()
  assert.equal(reads[2].signal.aborted, true)
  assert.equal(s.controller.getSnapshot().scope.dataGeneration, '0')
  assert.equal(s.controller.getSnapshot().data.routines[0].version, routine.version)
  assert.equal(s.controller.getSnapshot().routineRefreshes.size, 0)
  s.controller.observeRoutineApproval({ userId: USER, dataGeneration: '0' }, ROUTINE, v3)
  s.change({ userId: OTHER })
  reads[3].resolve(list(v3)); await settle()
  assert.equal(reads[3].signal.aborted, true)
  assert.equal(s.controller.getSnapshot().scope.userId, OTHER)
  assert.equal(s.controller.getSnapshot().data.routines[0].version, routine.version)
})
test('public and selectable catalogs are separate and normalized aliases keep independent IDs', async () => {
  const treadmill = { id: OTHER, activityId: DEVICE, category: 'RUNNING', name: '트레드밀 러닝', kind: 'TREADMILL', aliases: ['treadmill run'] }
  const stretch = { id: ROUTINE, name: '스트레칭', aliases: ['stretch'], muscles: [], exerciseType: 'STRETCH',
    recordMethod: 'UNSPECIFIED', instructionsKo: null, equipmentDescription: null, frontBackSplit: null, pplSplit: null, reviewedRegionCode: null, firstPrimaryMuscleId: null }
  const requests = []
  const api = new WorkoutApi({ workoutRequest: async (_user, path) => {
    requests.push(path)
    return { status: 200, data: path.endsWith('cardio-choices') ? { activities: [treadmill] } : { exercises: [stretch] } }
  } })
  const signal = new AbortController().signal
  assert.deepEqual(await api.publicCatalog(USER, signal), [stretch])
  const choices = await api.cardioChoices(USER, signal)
  assert.equal(searchExercises(choices, 'ＴＲＥＡＤＭＩＬＬ\u00a0  RUN')[0].name, treadmill.name)
  assert.deepEqual(requests, ['/api/v1/standard-exercises/catalog', '/api/v1/standard-exercises/cardio-choices'])
  const base = { kind: 'TREADMILL', name: treadmill.name, targetSeconds: 600, targetDistanceKm: null,
    intensity: null, inclinePercent: null, resistance: null }
  assert.deepEqual(cardioPlan(draftCardio(base)), base)
  const linked = { ...base, standardExerciseId: treadmill.id, activityId: treadmill.activityId }
  assert.deepEqual(cardioPlan(draftCardio(linked)), linked)
  assert.equal(validate.cardioPlan(linked), true)
  assert.equal(validate.cardioPlan({ ...linked, activityId: undefined }), false)
})
test('START dates retain the actual instant and IANA local date across midnight',()=>{
  const body=startBody(scope,ROUTINE,DEVICE,start.id,new Date('2026-10-31T23:59:00.001Z'),'Asia/Seoul')
  assert.equal(body.workoutDate,'2026-11-01');assert.equal(body.startedAt,'2026-10-31T23:59:00.001Z')
})
test('decimal drafts preserve full backend precision and reject rounding, exponent, negatives and overflow',()=>{
  assert.equal(validate.decimalDraft('00062.500000'),'62.5');assert.equal(validate.decimalDraft('99999999999999.999999'),'99999999999999.999999')
  for(const value of ['1e2','-0','NaN','0.0000001','100000000000000'])assert.throws(()=>validate.decimalDraft(value))
  assert.equal(validate.countDraft('2147483647'),2147483647);assert.throws(()=>validate.countDraft('2147483648'))
})
test('V17 session reader preserves counters, decimals, microseconds and UNVERIFIED without conversion',()=>{
  const value=session();assert.ok(validate.session(value));assert.equal(value.lastWorkoutSyncedAt,'2026-10-31T12:00:00.123456Z')
  value.snapshot.state.performedSets.push({manufacturerId:null,loadType:null,id:OTHER,sessionExerciseId:value.initialPlan.weightExercises[0].sessionExerciseId,ordinal:4,weightKg:'0.000001',reps:1,completedAt:start.startedAt,weightContext:{kind:'UNVERIFIED',requestId:null}})
  assert.ok(validate.session(value));value.initialPlan.weightExercises[0].approvedWeightKg=62.5;assert.equal(validate.session(value),false)
})
test('auth transport uses existing cookies/CSRF and does not replay failed writes',async()=>{
  const calls=[];const api=new AuthApi(async(path,init)=>{calls.push({path,init});return path.endsWith('/csrf')?json({token:'fixture',headerName:'X-CSRF-TOKEN'}):json({code:'CSRF_INVALID'},403)})
  await api.refreshCsrf()
  await assert.rejects(()=>api.workoutRequest('/api/v1/routines','POST',{name:'a'},new AbortController().signal),{code:'CSRF_INVALID'})
  assert.equal(calls.length,2);assert.equal(calls[1].init.credentials,'include');assert.equal(calls[1].init.cache,'no-store');assert.equal(calls[1].init.headers['X-CSRF-TOKEN'],'fixture')
  await assert.rejects(()=>api.workoutRequest('/api/v1/routines','POST',{},new AbortController().signal),{code:'CSRF_INVALID'});assert.equal(calls.length,2)
})
test('authenticated write guard blocks changed cookie account before dispatch',async()=>{
  let owner=USER,writes=0;const api={session:async()=>({userId:owner}),refreshCsrf:async()=>{},workoutRequest:async()=>{writes++;return{status:200,data:{}}}}
  const auth=new AuthController(api,()=>0,()=>{});await auth.start();owner=OTHER
  await assert.rejects(()=>auth.workoutRequest(USER,'/api/v1/routines','POST',{},new AbortController().signal),{code:'SESSION_CHANGED'})
  assert.equal(writes,0);assert.equal(auth.getSnapshot().status,'unavailable')
})
test('write preparation overlaps the first owner check with the token and still ends with an owner check', async () => {
  const run = async (sessions, token = async () => 'token') => {
    const calls = [], waiting = []
    let started = false
    const api = {
      session: () => { if (!started) return Promise.resolve({ userId: USER }); calls.push('session'); return new Promise(resolve => waiting.push(resolve)) },
      refreshCsrf: async () => { if (!started) return; calls.push('csrf'); return token() },
      workoutRequest: async (...args) => { calls.push('write'); assert.equal(args[4], 'token'); return { status: 200, data: {} } },
    }
    const auth = new AuthController(api, () => 0, () => {}); await auth.start(); started = true
    const result = auth.workoutRequest(USER, '/api/v1/routines', 'POST', {}, new AbortController().signal).then(() => 'sent', error => error.code)
    const settle = () => new Promise(resolve => setImmediate(resolve))
    await settle(); assert.deepEqual(calls, ['session', 'csrf'], 'the token request does not wait for the first check')
    for (const session of sessions) { waiting.shift()(session); await settle() }
    return { calls, code: await result }
  }
  assert.deepEqual(await run([{ userId: USER }, { userId: USER }]), { calls: ['session', 'csrf', 'session', 'write'], code: 'sent' })
  assert.deepEqual(await run([{ userId: USER }, { userId: OTHER }]), { calls: ['session', 'csrf', 'session'], code: 'SESSION_CHANGED' })
  assert.deepEqual(await run([{ userId: OTHER }]), { calls: ['session', 'csrf'], code: 'SESSION_CHANGED' })
  const failed = async () => { throw new AuthError('NETWORK') }
  assert.deepEqual(await run([null], failed), { calls: ['session', 'csrf'], code: 'AUTHENTICATION_REQUIRED' }, 'the owner check explains the failure')
  assert.deepEqual(await run([{ userId: USER }], failed), { calls: ['session', 'csrf'], code: 'NETWORK' })
})
test('API rejects wrong outer/nested owner, generation, IDs, nullable omissions and lossy counters',async()=>{
  let data=session();const api=new WorkoutApi({workoutRequest:async()=>({status:200,data})}),signal=new AbortController().signal
  assert.equal((await api.detail(scope,start.id,signal)).version,'0')
  for(const patch of [{userId:OTHER},{dataGeneration:'0'},{id:OTHER},{version:9007199254740993},{endedAt:undefined}]){
    data=session(patch);await assert.rejects(()=>api.detail(scope,start.id,signal))
  }
  data={...scope,session:session({userId:OTHER})};await assert.rejects(()=>api.active(scope,signal),{code:'OWNER_MISMATCH'})
})
test('workout settings use a scope and version with strict nested response validation', async () => {
  const changes = { rest: [{ minReps: 1, maxReps: 7, seconds: 0 }, { minReps: 8, maxReps: null, seconds: 3600 }], restMode: 'UNIFORM', uniformRestSeconds: 0, alerts: { volume: 0, visual: 'OFF' } }
  const requests = []
  let response = { ...bootstrap.settings, version: '1', rest: structuredClone(changes.rest), restMode: 'UNIFORM', uniformRestSeconds: 0,
    alerts: { ...bootstrap.settings.alerts, ...changes.alerts } }
  const api = new WorkoutApi({ workoutRequest: async (user, path, method, body) => {
    requests.push([user, path, method, body]); return { status: 200, data: response }
  } })
  const signal = new AbortController().signal
  const body = { dataGeneration: scope.dataGeneration, expectedVersion: '0', ...changes }
  assert.deepEqual(await api.patchWorkoutSettings(scope, body, signal), response)
  assert.deepEqual(await api.getWorkoutSettings(scope, signal), response)
  assert.deepEqual(requests, [[USER, '/api/v1/workout-settings', 'PATCH', body], [USER, '/api/v1/workout-settings', 'GET', undefined]])
  const valid = response
  for (const rest of [[], {}, [...valid.rest].reverse(),
    [valid.rest[0], { ...valid.rest[1], seconds: 3601 }],
    [valid.rest[0], { ...valid.rest[1], minReps: 9 }],
    [valid.rest[0], { ...valid.rest[1], maxReps: 10 }],
    [{ ...valid.rest[0], seconds: 5 }, valid.rest[1]]]) {
    response = { ...valid, rest }
    await assert.rejects(api.patchWorkoutSettings(scope, body, signal), { code: 'RESPONSE_INVALID' })
  }
  for (const alerts of [{ ...valid.alerts, volume: 100.5 }, { ...valid.alerts, middleAtSeconds: 10 }]) {
    response = { ...valid, alerts }
    await assert.rejects(api.getWorkoutSettings(scope, signal), { code: 'RESPONSE_INVALID' })
  }
  for (const mode of [{ restMode: 'OFF' }, { restMode: undefined }, { uniformRestSeconds: 3601 }, { uniformRestSeconds: 1.5 }, { uniformRestSeconds: undefined }]) {
    response = { ...valid, ...mode }
    await assert.rejects(api.getWorkoutSettings(scope, signal), { code: 'RESPONSE_INVALID' })
  }
  response = { ...valid, userId: OTHER }
  await assert.rejects(api.getWorkoutSettings(scope, signal), { code: 'OWNER_MISMATCH' })
  response = { ...valid, dataGeneration: '0' }
  await assert.rejects(api.getWorkoutSettings(scope, signal), { code: 'DATA_GENERATION_MISMATCH' })
})
test('the timer uses the rest time of the mode in use and keeps the other one', () => {
  const both = { ...bootstrap.settings, uniformRestSeconds: 45 }
  const seconds = (settings, reps) => restSeconds(activeRestPolicy(settings), reps)
  assert.deepEqual([1, 8, 40].map(reps => seconds(both, reps)), [210, 180, 90])
  assert.deepEqual([1, 8, 40].map(reps => seconds({ ...both, restMode: 'UNIFORM' }, reps)), [45, 45, 45])
  assert.equal(seconds({ ...both, restMode: 'UNIFORM', uniformRestSeconds: 0 }, 8), 0)
  assert.equal(matchesWorkoutSettings(both, { restMode: 'UNIFORM' }), false)
  assert.equal(matchesWorkoutSettings(both, { uniformRestSeconds: 45, restMode: 'INTERVALS' }), true)
})
test('offline settings restore only the latest validated response in the same account and generation', t => {
  const data = new Map()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value),
  } })
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else Reflect.deleteProperty(globalThis, 'localStorage') })
  const latest = { ...bootstrap.settings, version: '3', alerts: { ...bootstrap.settings.alerts, volume: 0 } }
  cacheWorkoutSettings(latest)
  cacheWorkoutSettings(bootstrap.settings)
  assert.deepEqual(cachedWorkoutSettings(scope), latest)
  assert.equal(cachedWorkoutSettings({ ...scope, userId: OTHER }), null)
  assert.equal(cachedWorkoutSettings({ ...scope, dataGeneration: '0' }), null)
  data.set(data.keys().next().value, JSON.stringify({ ...latest, userId: OTHER }))
  assert.equal(cachedWorkoutSettings(scope), null)
})
test('settings reconcile a lost response by GET, preserve the submitted version on conflict and never replay PATCH', async t => {
  const body = { dataGeneration: scope.dataGeneration, expectedVersion: '0', rest: [{ minReps: 1, maxReps: null, seconds: 185 }] }
  const delayed = gate()
  let serverValues = bootstrap.settings
  const calls = []
  const state = setup({
    patchWorkoutSettings: async (account, patch) => { calls.push([account, patch]); await delayed.promise; throw new WorkoutApiError('TIMEOUT') },
    getWorkoutSettings: async account => { assert.deepEqual(account, scope); return serverValues },
  })
  t.after(state.disconnect)
  await settle()
  const save = state.controller.requestWorkoutSettings(body)
  assert.equal(state.controller.getSnapshot().data.settings.rest[0].seconds, 210)
  assert.ok(await state.controller.requestWorkoutSettings(body))
  serverValues = { ...serverValues, version: '1', rest: structuredClone(body.rest) }
  delayed.resolve()
  assert.equal(await save, null)
  assert.deepEqual(calls, [[scope, body]])
  assert.equal(state.controller.getSnapshot().data.settings.rest[0].seconds, 185)
  state.api.patchWorkoutSettings = async () => { throw new WorkoutApiError('WRITE_CONFLICT', 409) }
  serverValues = { ...serverValues, version: '2', rest: [{ minReps: 1, maxReps: null, seconds: 190 }] }
  assert.equal((await state.controller.requestWorkoutSettings(body)).conflict, true)
  assert.equal(state.controller.getSnapshot().data.settings.version, '1')
  assert.deepEqual(await state.controller.requestWorkoutSettings(null), serverValues)
  assert.equal(state.controller.getSnapshot().data.settings.rest[0].seconds, 190)
})
test('background workout settings share only a pending read at the same version', async t => {
  const reads = []
  const s = setup({ getWorkoutSettings: async (_scope, signal) => {
    const read = Promise.withResolvers()
    reads.push({ ...read, signal })
    return read.promise
  } })
  t.after(s.disconnect)
  await settle()
  const burst = Array.from({ length: 4 }, () => s.controller.refreshWorkoutSettings('background'))
  const initialCount = reads.length
  for (const read of reads) read.reject(new WorkoutApiError('WORKOUT_DATA_READ_FAILED', 500))
  const issues = await Promise.all(burst)
  assert.ok(issues.every(issue => issue?.message))
  assert.deepEqual(s.controller.getSnapshot().data.settings, bootstrap.settings)
  const retry = s.controller.refreshWorkoutSettings('background')
  reads.at(-1).resolve(bootstrap.settings)
  assert.equal(await retry, null)
  const old = s.controller.refreshWorkoutSettings('background')
  const stale = reads.at(-1)
  const fresh = s.controller.refreshWorkoutSettings()
  const updated = { ...bootstrap.settings, version: '2', alerts: { ...bootstrap.settings.alerts, volume: 40 } }
  reads.at(-1).resolve(updated)
  assert.equal(await fresh, null)
  const current = s.controller.refreshWorkoutSettings('background')
  const currentRead = reads.at(-1)
  stale.resolve(bootstrap.settings)
  await old
  const joined = s.controller.refreshWorkoutSettings('background')
  const total = reads.length
  for (const read of reads) read.resolve(updated)
  assert.deepEqual(await Promise.all([current, joined]), [null, null])
  assert.deepEqual(s.controller.getSnapshot().data.settings, updated)
  t.diagnostic(JSON.stringify({ backgroundBurst: initialCount, retry: 1, total }))
  assert.deepEqual([initialCount, total, currentRead !== stale], [1, 5, true])
})

test('workout settings PATCH reconciliation does not join a pre-write background GET', async t => {
  const delayed = gate()
  const calls = []
  const latest = { ...bootstrap.settings, version: '1', rest: [{ minReps: 1, maxReps: null, seconds: 195 }] }
  const s = setup({
    getWorkoutSettings: async (_scope, signal) => {
      calls.push('GET')
      if (calls.length === 1) {
        const value = await delayed.promise
        signal.throwIfAborted()
        return value
      }
      return latest
    },
    patchWorkoutSettings: async () => {
      calls.push('PATCH')
      throw new WorkoutApiError('WORKOUT_DATA_WRITE_FAILED', 503)
    },
  })
  t.after(s.disconnect)
  await settle()
  const previous = s.controller.refreshWorkoutSettings('background')
  assert.equal(await s.controller.requestWorkoutSettings({ dataGeneration: scope.dataGeneration,
    expectedVersion: '0', rest: structuredClone(latest.rest) }), null)
  delayed.resolve(bootstrap.settings)
  await previous
  assert.deepEqual(s.controller.getSnapshot().data.settings, latest)
  t.diagnostic(JSON.stringify(calls))
  assert.deepEqual(calls, ['GET', 'PATCH', 'GET'])
})

test('background workout settings are isolated across account, data generation and auth recovery', async t => {
  for (const boundary of ['account', 'generation', 'auth recovery']) await t.test(boundary, async t => {
    const reads = []
    let generation = scope.dataGeneration
    let recovered = bootstrap.settings
    const s = setup({
      bootstrap: async userId => {
        const current = { userId, dataGeneration: generation }
        return { ...bootstrap, scope: current, settings: { ...recovered, ...current } }
      },
      getWorkoutSettings: async (requestScope, signal) => {
        const read = Promise.withResolvers()
        reads.push({ ...read, scope: requestScope, signal })
        return read.promise
      },
    })
    t.after(s.disconnect)
    await settle()
    const pending = s.controller.refreshWorkoutSettings('background')
    let oldResult = bootstrap.settings
    if (boundary === 'account') s.change({ userId: OTHER })
    if (boundary === 'generation') {
      generation = (BigInt(generation) + 1n).toString()
      await s.controller.refresh()
    }
    if (boundary === 'auth recovery') {
      s.change({ status: 'unavailable', offlineNetworkFailure: true, localWorkoutUserId: scope.userId })
      assert.ok(await s.controller.refreshWorkoutSettings('background'))
      recovered = { ...bootstrap.settings, version: '1' }
      s.change({ status: 'authenticated', offlineNetworkFailure: false, localWorkoutUserId: null })
      oldResult = { ...bootstrap.settings, version: '99' }
    }
    await settle()
    const currentScope = s.controller.getSnapshot().scope
    const next = s.controller.refreshWorkoutSettings('background')
    const latest = { ...bootstrap.settings, ...currentScope, version: '2', alerts: { ...bootstrap.settings.alerts, volume: 25 } }
    reads.at(-1).resolve(latest)
    assert.equal(await next, null)
    reads[0].resolve(oldResult)
    const result = await pending
    t.diagnostic(JSON.stringify(reads.map(read => read.scope)))
    assert.equal(reads.length, 2)
    assert.ok(reads[0].signal.aborted)
    assert.ok(result?.message)
    assert.deepEqual(s.controller.getSnapshot().data.settings, latest)
  })
})

test('definitive START clock rejection retires only that attempt and permits a corrected start', async () => {
  const s = setup()
  await settle()
  await s.controller.select(ROUTINE)
  const save = s.api.start
  let rejected
  s.api.start = async (_scope, request) => { rejected = request; throw new WorkoutApiError('CLOCK_CONTEXT_INVALID', 422) }
  await s.controller.start()
  assert.equal(s.controller.getSnapshot().issue, '기기의 날짜와 시간 설정을 확인해 주세요.')
  assert.equal(s.controller.getSnapshot().startUnconfirmed, false)
  assert.equal(s.getAttempt(), null)
  s.api.start = save
  await s.controller.start()
  assert.notEqual(s.starts[0].id, rejected.id)
  assert.equal(s.getCopies().length, 1)
  s.disconnect()
})
test('a confirmed FINISH clears the active-session block on the next START', async t => {
  const running = session()
  const s = setup({active:async()=>({...scope,session:running})})
  t.after(s.disconnect)
  await settle()
  await s.controller.select(ROUTINE)
  await s.controller.start()
  assert.equal(s.starts.length,0)
  s.controller.observeSession({...running,status:'FINISHED',version:'1',localRevision:'2'})
  assert.equal(s.controller.getSnapshot().active,null)
  await s.controller.start()
  assert.equal(s.starts.length,1)
  assert.notEqual(s.starts[0].id,running.id)
})

async function setupHandoff(t, options) {
  const transport = handoffTransport(options)
  const denied = []
  const auth = new AuthController(new AuthApi(transport.fetch, 150), Date.now, () => {}, () => {}, {
    identity: async () => {}, deny: async () => { denied.push(true) },
  })
  let saved, fixed
  const store = {
    deviceId: async () => DEVICE, attempt: async () => null, copies: async () => [],
    saveSession: async (_, server) => { saved = server },
    prepareTakeover: async (scope, _id, editorDeviceId, expectedWriterEpoch) => {
      const request = { dataGeneration: scope.dataGeneration, editorDeviceId, expectedWriterEpoch }
      fixed ??= { request, requestJson: JSON.stringify(request) }
      return fixed
    },
  }
  const controller = new WorkoutOnlineController(new WorkoutApi(auth), store)
  t.after(controller.connect(auth))
  await auth.start()
  await settle()
  assert.equal(controller.getSnapshot().detail?.editorDeviceId, OTHER)
  assert.equal(controller.getSnapshot().copySaved, true)
  transport.calls.length = 0
  return { transport, auth, controller, denied, saved: () => saved, fixed: () => fixed }
}

test('authenticated takeover writes once and only reconciles timed-out responses by reading the exact session', async t => {
  for (const fault of [undefined, 'timeout', 'body-timeout']) await t.test(fault ?? 'normal response', async t => {
    const { transport, auth, controller, saved, fixed } = await setupHandoff(t, { post: [fault] })
    const attempt = controller.takeover()
    await controller.takeover()
    assert.equal(controller.getSnapshot().detail.editorDeviceId, OTHER)
    assert.equal(await attempt, undefined)
    const result = controller.getSnapshot()
    assert.deepEqual(result.detail, transport.current())
    assert.deepEqual(saved(), transport.current())
    assert.equal(result.copySaved, true)
    assert.equal(result.detail.writerEpoch, '1')
    assert.equal(result.detail.editorDeviceId, DEVICE)
    assert.equal(transport.transfers(), 1)
    assert.equal(auth.getSnapshot().status, 'authenticated')
    const calls = transport.calls.map(({ path, method }) => `${method} ${path}`)
    const postIndex = calls.indexOf(`POST /api/v1/workout-sessions/${start.id}/takeover`)
    assert.deepEqual(calls.slice(0, postIndex), ['GET /api/v1/auth/session', 'GET /api/v1/auth/csrf', 'GET /api/v1/auth/session'])
    assert.equal(transport.calls[postIndex].body, fixed().requestJson)
    assert.deepEqual(calls.slice(postIndex + 1), fault ? ['GET /api/v1/auth/session', `GET /api/v1/workout-sessions/${start.id}`] : [])
  })
})

test('an unconfirmed authenticated takeover retries the identical fixed body without advancing the server epoch twice', async t => {
  const { transport, controller, fixed } = await setupHandoff(t, { post: ['timeout'], detail: ['timeout'] })
  assert.match(await controller.takeover(), /기기 변경 결과를 확인하지 못했어요/)
  assert.equal(controller.getSnapshot().detail.editorDeviceId, OTHER)
  assert.equal(transport.current().editorDeviceId, DEVICE)
  assert.equal(await controller.takeover(), undefined)
  assert.deepEqual(transport.calls.filter(call => call.method === 'POST').map(call => call.body), [fixed().requestJson, fixed().requestJson])
  assert.equal(transport.transfers(), 1)
  assert.equal(controller.getSnapshot().detail.editorDeviceId, DEVICE)
})

test('takeover preserves the fixed attempt and blocks editing on disconnect, authentication failure or account replacement', async t => {
  for (const fault of ['disconnected', 'unauthorized', 'account-replaced']) await t.test(fault, async t => {
    const harness = await setupHandoff(t, { post: [fault === 'account-replaced' ? () => {
      harness.transport.sessionOwner = OTHER
      throw new TypeError('Response lost')
    } : fault] })
    const { transport, auth, controller, denied, fixed, saved } = harness
    await controller.takeover()
    assert.equal(auth.getSnapshot().status, 'unavailable')
    assert.equal(auth.getSnapshot().offlineNetworkFailure, fault === 'disconnected')
    assert.equal(denied.length, Number(fault !== 'disconnected'))
    assert.equal(controller.getSnapshot().detail?.editorDeviceId, fault === 'account-replaced' ? undefined : OTHER)
    assert.equal(saved().writerEpoch, '0')
    assert.equal(fixed().request.expectedWriterEpoch, '0')
    assert.equal(transport.calls.filter(call => call.method === 'POST').length, 1)
    assert.ok(!transport.calls.some(call => call.method === 'GET' && call.path.endsWith(start.id)))
  })
})

test('takeover result confirmation respects account, generation, session, and newer writer state', async t => {
  for (const change of ['account', 'generation', 'session', 'late-writer', 'closed']) await t.test(change, async t => {
    const reading = gate(), answer = gate()
    const { transport, auth, controller, saved } = await setupHandoff(t, { post: ['timeout'], detail: [async remote => {
      reading.resolve()
      await answer.promise
      const result = change === 'generation' ? { ...remote, dataGeneration: '0' }
        : change === 'session' ? { ...remote, id: crypto.randomUUID() }
          : change === 'closed' ? { ...remote, status: 'AUTO_CLOSED', closedAt: remote.lastWorkoutSyncedAt, version: '2' } : remote
      return json(result)
    }] })
    const attempt = controller.takeover()
    try {
      await Promise.race([reading.promise, attempt.then(() => assert.fail('Expected confirmation GET'))])
      assert.equal(controller.getSnapshot().detail.editorDeviceId, OTHER)
      if (change === 'account') auth.invalidateLocalWorkoutAccess()
      if (change === 'late-writer') controller.observeSession({ ...transport.current(), version: '2', writerEpoch: '2', editorDeviceId: OTHER })
    } finally { answer.resolve() }
    const issue = await attempt
    assert.equal(transport.transfers(), 1)
    const result = controller.getSnapshot()
    if (change === 'closed') {
      assert.equal(saved().status, 'AUTO_CLOSED')
      assert.equal(result.detail.status, 'AUTO_CLOSED')
      assert.equal(result.active, null)
    } else {
      assert.equal(saved().editorDeviceId, OTHER)
      assert.notEqual(result.detail?.editorDeviceId, DEVICE)
      if (change === 'generation' || change === 'account') assert.equal(result.scope, null)
      if (change === 'late-writer') assert.equal(result.detail.writerEpoch, '2')
      if (change === 'session' || change === 'late-writer') assert.match(issue, /결과를 확인하지 못했어요/)
    }
  })
})

test('lost takeover response confirms this device from detail without repeating the write', async t => {
  let remote = session({ editorDeviceId: OTHER }), sends = 0
  const s = setup({ active: async () => ({ ...scope, session: remote }), detail: async () => remote,
    takeover: async (_scope, id, request) => {
      assert.equal(id, remote.id)
      assert.equal(request.expectedWriterEpoch, remote.writerEpoch)
      sends++
      remote = { ...remote, editorDeviceId: DEVICE, writerEpoch: '1', version: '1' }
      throw new Error('lost response')
    } })
  t.after(s.disconnect)
  await settle()
  s.store.prepareTakeover = async (owner, _id, editorDeviceId, expectedWriterEpoch) => {
    const request = { dataGeneration: owner.dataGeneration, editorDeviceId, expectedWriterEpoch }
    return { request, requestJson: JSON.stringify(request) }
  }
  s.store.rejectTakeover = async () => assert.fail('The confirmed current device no longer has a rejected request')
  await Promise.all([s.controller.takeover(), s.controller.takeover()])
  assert.equal(sends, 1)
  assert.equal(s.controller.getSnapshot().copySaved, true)
  assert.equal(s.controller.getSnapshot().detail.editorDeviceId, DEVICE)
  assert.equal(s.controller.getSnapshot().issue, null)
})
test('takeover retries the same epoch when both the response and confirmation are lost', async t => {
  let remote = session({ editorDeviceId: OTHER })
  let readsFail = false
  const requests = []
  const s = setup({
    active: async () => ({ ...scope, session: remote }),
    detail: async () => {
      if (readsFail) throw new Error('read timed out')
      return remote
    },
    takeover: async (_scope, _id, request) => {
      requests.push(JSON.stringify(request))
      if (requests.length === 1) {
        remote = { ...remote, editorDeviceId: DEVICE, writerEpoch: '1', version: '1' }
        readsFail = true
        throw new Error('lost response')
      }
      assert.equal(request.expectedWriterEpoch, '0')
      return remote
    },
  })
  t.after(s.disconnect)
  await settle()
  s.store.prepareTakeover = async (owner, _id, editorDeviceId, expectedWriterEpoch) => {
    const request = { dataGeneration: owner.dataGeneration, editorDeviceId, expectedWriterEpoch }
    return { request, requestJson: JSON.stringify(request) }
  }
  assert.equal(await s.controller.takeover(), '기기 변경 결과를 확인하지 못했어요. 다시 시도해 주세요.')
  assert.equal(s.controller.getSnapshot().detail.editorDeviceId, OTHER)
  assert.equal(s.controller.getSnapshot().issue, null)
  assert.equal(await s.controller.takeover(), undefined)
  assert.equal(requests.length, 2)
  assert.equal(requests[0], requests[1])
  assert.equal(s.controller.getSnapshot().detail.editorDeviceId, DEVICE)
  assert.equal(s.controller.getSnapshot().detail.writerEpoch, '1')
})
test('takeover race loads the competing writer and waits for another explicit choice', async t => {
  const otherWriter = crypto.randomUUID()
  let remote = session({ editorDeviceId: OTHER }), rejected, sends = 0
  const s = setup({ active: async () => ({ ...scope, session: remote }), detail: async () => remote,
    takeover: async () => {
      sends++
      remote = { ...remote, editorDeviceId: otherWriter, writerEpoch: '1', version: '1' }
      throw new WorkoutApiError('EDITOR_OWNERSHIP_LOST', 409)
    } })
  t.after(s.disconnect)
  await settle()
  s.store.prepareTakeover = async (owner, _id, editorDeviceId, expectedWriterEpoch) => {
    const request = { dataGeneration: owner.dataGeneration, editorDeviceId, expectedWriterEpoch }
    return { request, requestJson: JSON.stringify(request) }
  }
  s.store.rejectTakeover = async (_owner, _id, _device, requestJson, server) => {
    rejected = { expectedEpoch: JSON.parse(requestJson).expectedWriterEpoch, actualEpoch: server.writerEpoch }
  }
  const issue = await s.controller.takeover()
  assert.equal(sends, 1)
  assert.deepEqual(rejected, { expectedEpoch: '0', actualEpoch: '1' })
  assert.equal(s.controller.getSnapshot().detail.editorDeviceId, otherWriter)
  assert.match(issue, /편집 기기가 바뀌었어요/)
  assert.equal(s.controller.getSnapshot().issue, null)
})
test('START is dispatched only after durable attempt, and duplicate clicks do not start twice',async()=>{
  const s=setup();await settle();await s.controller.select(ROUTINE)
  const disk=gate(),prepare=s.store.prepareStart;s.store.prepareStart=async(...args)=>{await disk.promise;return prepare(...args)}
  const first=s.controller.start();await settle();assert.equal(s.starts.length,0)
  await s.controller.start();disk.resolve();await first
  assert.equal(s.starts.length,1);assert.equal(s.getAttempt(),null);assert.equal(s.getCopies().length,1);assert.equal(s.controller.getSnapshot().copySaved,true);s.disconnect()
})
test('START requires a usable Web Locks API before saving an attempt or sending a request', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  t.after(() => Object.defineProperty(globalThis, 'navigator', original))
  const s = setup()
  t.after(s.disconnect)
  await settle()
  await s.controller.select(ROUTINE)
  for (const navigator of [{}, { locks: {} }]) {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: navigator })
    await s.controller.start()
    assert.equal(s.getAttempt(), null)
    assert.equal(s.starts.length, 0)
  }
})
test('START uses the existing CSPRNG UUID fallback when Web Locks is available', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto')
  t.after(() => Object.defineProperty(globalThis, 'crypto', original))
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { getRandomValues(bytes) { return bytes.fill(255) } } })
  const s = setup()
  t.after(s.disconnect)
  await settle()
  await s.controller.select(ROUTINE)
  await s.controller.start()
  assert.equal(s.starts.length, 1)
  assert.equal(s.starts[0].id, 'ffffffff-ffff-4fff-bfff-ffffffffffff')
  assert.equal(s.controller.getSnapshot().copySaved, true)
})
test('lost START ACK and reload reuse the exact stored UUID, time, date, zone and body',async()=>{
  const s=setup();await settle();await s.controller.select(ROUTINE)
  const startCall=s.api.start;let lost=true;s.api.start=async(...args)=>{const response=await startCall(...args);if(lost){lost=false;throw Error('lost after commit')}return response}
  await s.controller.start();const original=structuredClone(s.getAttempt());assert.ok(original);assert.equal(s.controller.getSnapshot().copySaved,false)
  assert.equal(s.controller.getSnapshot().startUnconfirmed, true)
  s.disconnect();const fresh=new WorkoutOnlineController(s.api,s.store),stop=fresh.connect({getSnapshot:()=>({status:'authenticated',userId:USER,pending:null}),subscribe:()=>()=>{}})
  await settle();await fresh.start();assert.equal(s.starts.length,2);assert.deepEqual(s.starts[0],s.starts[1]);assert.equal(JSON.stringify(s.starts[1]),original.requestJson);assert.equal(s.getAttempt(),null);stop()
})
test('a START refused after a lost response is dropped, so the next start is a new request', async t => {
  const s = setup(), save = s.api.start
  t.after(s.disconnect)
  await settle()
  await s.controller.select(ROUTINE)
  const writes = []
  s.api.start = async (_scope, body) => {
    writes.push(body.id)
    if (writes.length === 1) throw { status: 502, stage: 'body' }
    throw new WorkoutApiError('ROUTINE_VERSION_CONFLICT', 409)
  }
  await s.controller.start()
  assert.ok(s.getAttempt())
  await s.controller.start()
  assert.equal(writes[0], writes[1])
  assert.equal(s.getAttempt(), null)
  assert.equal(s.controller.getSnapshot().attempt, null)
  assert.equal(s.controller.getSnapshot().startUnconfirmed, false)
  s.api.start = save
  await s.controller.start()
  assert.notEqual(s.starts[0].id, writes[0])
})
for (const status of [401, 429, 503]) test(`a START answered with ${status} keeps the attempt`, async t => {
  const s = setup()
  t.after(s.disconnect)
  await settle()
  await s.controller.select(ROUTINE)
  s.api.start = async () => { throw new WorkoutApiError('TEMPORARY', status) }
  await s.controller.start()
  assert.ok(s.getAttempt())
})
test('cancelling an unanswered START asks the server first and keeps a workout that did start', async t => {
  const s = setup(), save = s.api.start
  t.after(s.disconnect)
  await settle()
  await s.controller.select(ROUTINE)
  s.api.start = async () => { throw Error('lost') }
  await s.controller.start()
  s.api.detail = async () => { throw Error('offline') }
  assert.equal(await s.controller.cancelStart(), undefined)
  assert.ok(s.getAttempt())
  s.api.detail = async () => { throw new WorkoutApiError('SESSION_NOT_FOUND', 404) }
  assert.equal(await s.controller.cancelStart(), 'cancelled')
  assert.equal(s.getAttempt(), null)
  assert.equal(s.controller.getSnapshot().busy, false)
  let started
  s.api.start = async (...args) => { started = await save(...args); throw Error('lost after commit') }
  await s.controller.start()
  s.api.detail = async () => started
  assert.equal(await s.controller.cancelStart(), 'started')
  assert.equal(s.controller.getSnapshot().active.id, started.id)
  assert.equal(s.getAttempt(), null)
})
test('a START left unanswered for over two hours is not sent again', async t => {
  const s = setup()
  t.after(s.disconnect)
  await settle()
  await s.controller.select(ROUTINE)
  s.api.start = async () => { throw Error('lost') }
  await s.controller.start()
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 2 * 60 * 60 * 1000 + 1000 })
  s.api.detail = async () => { throw new WorkoutApiError('SESSION_NOT_FOUND', 404) }
  s.api.start = async () => { assert.fail('an expired START was sent again') }
  await s.controller.start()
  assert.equal(s.getAttempt(), null)
  assert.match(s.controller.getSnapshot().issue, /오래되어 취소했어요/)
})
test('a lost START response with a verified ACTIVE session opens the local copy without a second POST',async()=>{
  const s=setup();await settle();await s.controller.select(ROUTINE)
  let active=null
  const startCall=s.api.start
  s.api.start=async(...args)=>{active=await startCall(...args);throw Error('lost after commit')}
  s.api.active=async()=>({...scope,session:active})
  await s.controller.start()
  assert.equal(s.starts.length,1)
  assert.equal(s.controller.getSnapshot().detail.id,active.id)
  assert.equal(s.controller.getSnapshot().copySaved,true)
  assert.equal(s.getAttempt(),null)
  s.disconnect()
})
test('attempt save failure prevents HTTP; post-START copy failure retains the fixed attempt and blocks ready state',async()=>{
  const s=setup();await settle();await s.controller.select(ROUTINE);s.setFailPrepare(true);await s.controller.start();assert.equal(s.starts.length,0)
  s.setFailPrepare(false);s.setFailSave(true);await s.controller.start();assert.equal(s.starts.length,1);assert.ok(s.getAttempt());assert.equal(s.controller.getSnapshot().copySaved,false)
  s.setFailSave(false);await s.controller.start();assert.deepEqual(s.starts[0],s.starts[1]);assert.equal(s.controller.getSnapshot().copySaved,true);s.disconnect()
})
test('logout/account transition hides immediately and prevents a late START from applying to another account',async()=>{
  const delayed=gate(),s=setup({start:async()=>delayed.promise});await settle();await s.controller.select(ROUTINE)
  const writing=s.controller.start();await settle();s.change({pending:'logout'});assert.equal(s.controller.getSnapshot().detail,null)
  delayed.resolve(session());await writing;assert.equal(s.getCopies().length,0);assert.ok(s.getAttempt())
  s.change({userId:OTHER,pending:null});await settle();assert.equal(s.controller.getSnapshot().userId,OTHER);assert.equal(s.controller.getSnapshot().detail,null);s.disconnect()
})
test('a newly verified account starts bootstrap only after authentication pending clears',async()=>{
  const s=setup();await settle();s.change({pending:'logout'});s.change({status:'anonymous',userId:null,pending:null})
  s.change({status:'authenticated',userId:OTHER,pending:'verify'});await settle();assert.equal(s.controller.getSnapshot().detail,null)
  s.change({pending:null});await settle();assert.equal(s.controller.getSnapshot().userId,OTHER);assert.ok(s.controller.getSnapshot().data);assert.equal(s.controller.getSnapshot().status,'ready');s.disconnect()
})
test('an admitted expired workout remains local, then reauthentication rechecks generation without retagging old data',async()=>{
  const s=setup();await settle();await s.controller.select(ROUTINE);await s.controller.start();const old=s.controller.getSnapshot().detail
  s.change({status:'unavailable',localWorkoutUserId:USER});assert.equal(s.controller.getSnapshot().detail.id,old.id)
  const nextGeneration='9007199254740994'
  s.store.copies=async()=>[];s.api.bootstrap=async()=>({active:null,data:{...structuredClone(bootstrap),scope:{userId:USER,dataGeneration:nextGeneration}}})
  s.change({status:'authenticated',userId:USER,pending:'restore',localWorkoutUserId:null});assert.equal(s.controller.getSnapshot().scope.dataGeneration,scope.dataGeneration)
  s.change({pending:null});await settle();assert.equal(s.controller.getSnapshot().scope.dataGeneration,nextGeneration);assert.equal(s.controller.getSnapshot().detail,null)
  assert.equal(s.getCopies()[0].dataGeneration,scope.dataGeneration);s.disconnect()
})
test('generation mismatch clears selected routine, active state and local access',async()=>{
  const s=setup();await settle();await s.controller.select(ROUTINE)
  s.api.active=async()=>{throw {code:'DATA_GENERATION_MISMATCH',status:409}}
  await s.controller.refresh();const state=s.controller.getSnapshot();assert.equal(state.scope,null);assert.equal(state.data,null);assert.equal(state.selected,null);assert.equal(state.detail,null);s.disconnect()
})
test('5B keeps an already admitted workout on network loss, but cold restart still requires server verification',async()=>{
  const s=setup();await settle();await s.controller.select(ROUTINE);await s.controller.start();assert.equal(s.getCopies().length,1)
  const admitted=s.controller.getSnapshot().detail
  s.api.active=async()=>{throw Error('offline')};await s.controller.refresh();assert.deepEqual(s.controller.getSnapshot().detail,admitted);assert.equal(s.getCopies().length,1);s.disconnect()
  const fresh=new WorkoutOnlineController(s.api,s.store),stop=fresh.connect({getSnapshot:()=>({status:'authenticated',userId:USER,pending:null}),subscribe:()=>()=>{}})
  await settle();assert.equal(fresh.getSnapshot().detail,null);stop()
})
test('logout during durable START preparation stops dispatch and preserves the original local attempt',async()=>{
  const s=setup();await settle();await s.controller.select(ROUTINE)
  const disk=gate(),prepare=s.store.prepareStart;s.store.prepareStart=async(...args)=>{await disk.promise;return prepare(...args)}
  const writing=s.controller.start();s.change({pending:'logout'});disk.resolve();await writing
  assert.equal(s.starts.length,0);assert.ok(s.getAttempt());assert.equal(s.controller.getSnapshot().detail,null);s.disconnect()
})
test('a routine POST response loss is reconciled by the same UUID GET without creating again',async()=>{
  const s=setup();await settle();let created=false,posts=0
  s.api.routine=async()=>{if(!created)throw{status:404};return structuredClone(routine)}
  s.api.createRoutine=async()=>{posts++;created=true;throw Error('committed response lost')}
  s.api.routines=async()=>({...scope,routines:bootstrap.routines})
  const body={id:ROUTINE,dataGeneration:scope.dataGeneration,name:routine.name,weightPlacements:routine.weightPlacements.map(({id,standardExerciseId,manufacturerId,loadType,setCount,minReps,maxReps,initialWeightKg})=>({id,standardExerciseId,manufacturerId,loadType,setCount,minReps,maxReps,initialWeightKg})),cardioPlacements:[]}
  assert.equal(await s.controller.saveRoutine(body),false);assert.equal(await s.controller.saveRoutine(body),true)
  assert.equal(posts,1);assert.equal(s.controller.getSnapshot().selected.id,ROUTINE);s.disconnect()
})
test('confirmed Home creation survives a failed routine-list read and recovers without another POST', async () => {
  const s = setup(); await settle()
  let posts = 0
  s.api.routine = async () => { throw { status: 404 } }
  s.api.createRoutine = async () => { posts++; return routine }
  s.api.routines = async () => { throw { status: 503 } }
  const body = { id: ROUTINE, dataGeneration: scope.dataGeneration, name: routine.name, weightPlacements: [], cardioPlacements: [] }
  assert.equal(await s.controller.saveRoutine(body, undefined, false, true), true)
  const failed = s.controller.getSnapshot()
  assert.equal(failed.readIssue, true)
  assert.equal(failed.busy, false)
  assert.equal(failed.routineSaveRejected, false)
  s.api.routines = async () => ({ ...scope, routines: bootstrap.routines })
  await s.controller.refresh(false, 'overview')
  assert.equal(s.controller.getSnapshot().issue, null)
  assert.equal(posts, 1)
  s.disconnect()
})
test('a stale routine PUT is not silently rebased and sends only the submitted expected version',async()=>{
  const s=setup();await settle();const bodies=[]
  s.api.updateRoutine=async(_scope,_id,body)=>{bodies.push(structuredClone(body));throw{status:409,code:'ROUTINE_VERSION_CONFLICT'}}
  const body={dataGeneration:scope.dataGeneration,expectedVersion:'9007199254740994',name:'수정',weightPlacements:[],cardioPlacements:[],weightApprovals:[]}
  assert.equal(await s.controller.saveRoutine(body,ROUTINE),false);assert.equal(bodies.length,1);assert.deepEqual(bodies[0],body);assert.match(s.controller.getSnapshot().issue,/최신 루틴/);s.disconnect()
})
test('a generation change in a detail recheck clears all old screen state',async()=>{
  const s=setup();await settle();await s.controller.select(ROUTINE);await s.controller.start()
  s.api.detail=async()=>{throw{status:409,code:'DATA_GENERATION_MISMATCH'}}
  await s.controller.showDetail(s.starts[0].id);const state=s.controller.getSnapshot()
  assert.equal(state.scope,null);assert.equal(state.selected,null);assert.equal(state.detail,null);assert.equal(state.localReady,false);s.disconnect()
})
test('API rejects an unexpected successful HTTP status instead of accepting a plausible DTO',async()=>{
  const api=new WorkoutApi({workoutRequest:async()=>({status:202,data:session()})})
  await assert.rejects(()=>api.start(scope,start,new AbortController().signal),{code:'RESPONSE_INVALID',status:202})
})

test('routine deletion binds the selected version, refreshes the list and retains workout copies',async()=>{
  const calls=[],s=setup({deleteRoutine:async(...args)=>{calls.push(args.slice(0,3))},routines:async()=>({...scope,routines:[]})})
  await settle();await s.controller.select(ROUTINE);await s.controller.start();const copies=structuredClone(s.getCopies()),active=s.controller.getSnapshot().detail
  await s.controller.deleteRoutine()
  assert.deepEqual(calls,[[scope,ROUTINE,routine.version]])
  assert.equal(s.controller.getSnapshot().selected,null);assert.deepEqual(s.controller.getSnapshot().data.routines,[])
  assert.deepEqual(s.controller.getSnapshot().detail,active);assert.deepEqual(s.getCopies(),copies);s.disconnect()
})
test('routine deletion version conflict preserves selection without automatic rebase or replay',async()=>{
  let calls=0;const s=setup({deleteRoutine:async()=>{calls++;throw{code:'ROUTINE_VERSION_CONFLICT',status:409}}})
  await settle();await s.controller.select(ROUTINE)
  assert.equal(await s.controller.deleteRoutine('1'),false);assert.equal(calls,0,'a version changed after opening confirmation must be reviewed again')
  await s.controller.deleteRoutine(routine.version)
  assert.equal(calls,1);assert.equal(s.controller.getSnapshot().selected.version,routine.version)
  assert.equal(s.controller.getSnapshot().issueCode, 'ROUTINE_VERSION_CONFLICT')
  assert.match(s.controller.getSnapshot().issue, /루틴이 변경됐어요/);s.disconnect()
})

test('bulk routine deletion retries the same targets after a lost response and blocks duplicate submissions', async () => {
  const release = gate()
  const writes = []
  const summary = bootstrap.routines[0]
  const targets = [{ id: summary.id, expectedVersion: summary.version }]
  const s = setup({ deleteRoutines: async (_scope, body) => {
    writes.push(structuredClone(body))
    if (writes.length === 1) { await release.promise; throw new WorkoutApiError('NETWORK') }
  } })
  await settle()
  const owner = s.controller.getSnapshot().scope
  const pending = s.controller.deleteRoutines(owner, targets)
  assert.equal(await s.controller.deleteRoutines(owner, targets), false)
  assert.equal(s.controller.getSnapshot().data.routines.length, bootstrap.routines.length)
  release.resolve()
  assert.equal(await pending, true)
  assert.deepEqual(writes, [targets, targets])
  assert.equal(s.controller.getSnapshot().data.routines.some(r => r.id === summary.id), false)
  s.disconnect()
})

test('bulk routine deletion keeps the list intact when a target version conflicts', async () => {
  let writes = 0
  const s = setup({ deleteRoutines: async () => {
    writes++
    throw new WorkoutApiError('ROUTINE_VERSION_CONFLICT', 409)
  } })
  await settle()
  const before = s.controller.getSnapshot()
  const targets = before.data.routines.map(r => ({ id: r.id, expectedVersion: r.version }))
  assert.equal(await s.controller.deleteRoutines(before.scope, targets), false)
  assert.equal(writes, 1)
  assert.deepEqual(s.controller.getSnapshot().data.routines, before.data.routines)
  assert.equal(s.controller.getSnapshot().issueCode, 'ROUTINE_VERSION_CONFLICT')
  s.disconnect()
})

test('provisional assessment validates owner, generation, session, kind and matching saved version',async()=>{
  const evaluation={schemaVersion:2,ruleVersion:'task009-completion-v1',sessionVersion:'3',assessedAt:'2026-11-13T00:00:00Z',overallWeightPlanComplete:false,exercises:[]}
  const valid={...scope,sessionId:start.id,status:'ACTIVE',version:'3',writerEpoch:'0',localRevision:'2',kind:'PROVISIONAL',reasonCodes:[],evaluation}
  let data=valid
  const paths=[],api=new WorkoutApi({workoutRequest:async(_user,path)=>{paths.push(path);return{status:200,data}}}),signal=new AbortController().signal
  assert.equal((await api.progressAssessment(scope,start.id,signal)).kind,'PROVISIONAL')
  assert.equal(paths[0],'/api/v1/workout-sessions/'+start.id+'/progress-assessment')
  for(const patch of [{userId:OTHER},{dataGeneration:'0'},{sessionId:OTHER},{status:'FINISHED'},{kind:'OFFICIAL'},{writerEpoch:0},{localRevision:'01'},{evaluation:{...evaluation,sessionVersion:'2'}}]){
    data={...valid,...patch};await assert.rejects(()=>api.progressAssessment(scope,start.id,signal))
  }
  data={...valid,evaluation:null,reasonCodes:['DELOAD_SESSION']};assert.equal((await api.progressAssessment(scope,start.id,signal)).evaluation,null)
})

test('recent lookup sends the batch without scope fields and validates order, decimal precision and shared session', async () => {
  const signal = new AbortController().signal
  const keys = ['first', 'missing']
  const request = keys.map(key => ({ key, standardExerciseId: OTHER, manufacturerId: null, loadType: null, sourcePlacementId: null }))
  const ended = { sessionId: DEVICE, endedAt: '2026-11-30T01:00:00.123456Z' }
  const response = { ...scope, items: [
    { key: 'first', latestWeight: { ...ended, performedSetId: OTHER, weightKg: '37.125001' },
      previousRepetitions: { ...ended, sessionExerciseId: ROUTINE, sourcePlacementId: null,
        sets: [{ ordinal: 1, reps: 11 }, { ordinal: 3, reps: 6 }] } },
    { key: 'missing', latestWeight: null, previousRepetitions: null },
  ] }
  let data = response
  const api = new WorkoutApi({ workoutRequest: async (owner, path, method, body, received) => {
    assert.equal(owner, scope.userId)
    assert.equal(path, '/api/v1/workout-sessions/recent-performance/lookup')
    assert.equal(method, 'POST')
    assert.deepEqual(body, { items: request })
    assert.equal(received, signal)
    return { status: 200, data }
  } })
  const result = await api.recentPerformance(scope, request, signal)
  assert.equal(suggestedWeight({ status: 'ready', value: result.items[0] }), '37.125001')
  assert.equal(suggestedWeight({ status: 'ready', value: result.items[1] }), '0')
  assert.equal(suggestedWeight({ status: 'pending' }), '')
  assert.equal(suggestedWeight({ status: 'failed' }), '')
  const changed = (change) => { const copy = structuredClone(response); change(copy); return copy }
  for (const [invalid, code] of [
    [changed(value => value.userId = OTHER), 'OWNER_MISMATCH'],
    [changed(value => value.dataGeneration = '0'), 'DATA_GENERATION_MISMATCH'],
    [changed(value => value.items.reverse()), 'RESPONSE_INVALID'],
    [changed(value => value.items[0].latestWeight.weightKg = 37.125001), 'RESPONSE_INVALID'],
    [changed(value => value.items[0].previousRepetitions.sessionId = OTHER), 'RESPONSE_INVALID'],
    [changed(value => value.items[0].previousRepetitions.sets.reverse()), 'RESPONSE_INVALID'],
  ]) {
    data = invalid
    await assert.rejects(api.recentPerformance(scope, request, signal), { code })
  }
})

test('benchmarks reads scoped sealed evidence and rejects extraneous generation, session or invalid fact counts', async () => {
  const slot=routine.weightPlacements[0]
  const context={routineId:routine.id,sourcePlacementId:slot.id,standardExerciseId:slot.standardExerciseId,
    manufacturerId:null,loadType:null,plannedSetCount:3,minReps:6,maxReps:10,approvedWeightKg:slot.approvedWeightKg,unit:'KG'}
  const benchmark={sessionId:OTHER,sessionVersion:'1',endedAt:session().startedAt,
    performedSetIds:[OTHER,DEVICE,ROUTINE],reps:[10,11,9],repsSum:'30',ruleVersion:'task009-completion-v2'}
  const item={sessionExerciseId:session().initialPlan.weightExercises[0].sessionExerciseId,context,benchmark,reasonCode:null}
  const valid={...scope,sessionId:start.id,version:'3',writerEpoch:'0',items:[item]}
  let data=valid, path
  const api=new WorkoutApi({workoutRequest:async (_owner, requestPath)=>{path=requestPath;return {status:200,data}}})
  const signal=new AbortController().signal
  assert.equal((await api.benchmarks(scope,start.id,signal)).items[0].benchmark.repsSum,'30')
  assert.equal(path,'/api/v1/workout-sessions/'+start.id+'/benchmarks')
  for(const patch of [{dataGeneration:'0'},{sessionId:OTHER},{items:[{...item,context:{...context,loadType:'UNKNOWN'}}]},
    {items:[{...item,benchmark:{...benchmark,repsSum:'31'}}]},{items:[{...item,benchmark:null}]}]) {
    data={...valid,...patch}
    await assert.rejects(()=>api.benchmarks(scope,start.id,signal))
  }
})


test('a settings response from the previous generation cannot return to the current workspace', async t => {
  const owner = crypto.randomUUID()
  const previous = { userId: owner, dataGeneration: '0' }
  const next = { userId: owner, dataGeneration: '1' }
  const local = new Map()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => local.get(key) ?? null,
    setItem: (key, value) => local.set(key, value),
  } })
  t.after(() => { if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor); else Reflect.deleteProperty(globalThis, 'localStorage') })
  const response = gate()
  const api = new WorkoutApi({ workoutRequest: () => response.promise })
  const settings = api.getWorkoutSettings(previous, new AbortController().signal)
  rememberWorkoutGeneration(next)
  response.resolve({ status: 200, data: { ...bootstrap.settings, ...previous } })
  await assert.rejects(settings, { code: 'REQUEST_SUPERSEDED' })
  cacheWorkoutSettings({ ...bootstrap.settings, ...previous })
  assert.equal(cachedWorkoutSettings(previous), null)
  cacheWorkoutSettings({ ...bootstrap.settings, ...next })
  assert.equal(cachedWorkoutSettings(next).dataGeneration, '1')
})

test('the rest example shows a target that starts in an earlier band and gets the time it describes', () => {
  const bands = (...rows) => rows.map(([minReps, maxReps, seconds]) => ({ minReps, maxReps, seconds }))
  for (const [rest, expected] of [
    [bands([1, 10, 180], [11, 12, 150], [13, 15, 120], [16, null, 90]), [8, 12, '2분 30초 쉬어요.']],
    [bands([1, 5, 60], [6, 60, 45], [61, null, 30]), [5, 10, '45초 쉬어요.']],
    [bands([1, 1, 60], [2, 2, 120], [3, null, 30]), [1, 2, '2분 쉬어요.']],
    [bands([1, 10, 180], [11, null, 0]), [10, 15, '자동 휴식이 없어요.']],
    [bands([1, 2147483645, 60], [2147483646, null, 30]), [2147483643, 2147483647, '30초 쉬어요.']],
    [bands([1, null, 90]), null],
  ]) {
    const example = restExample(rest)
    if (!expected) { assert.equal(example, null); continue }
    assert.deepEqual(Object.values(example), expected)
    const used = rest.find(band => example.upper >= band.minReps && (band.maxReps === null || example.upper <= band.maxReps))
    assert.equal(used, rest[1])
    assert.ok(example.lower <= rest[0].maxReps)
  }
})
