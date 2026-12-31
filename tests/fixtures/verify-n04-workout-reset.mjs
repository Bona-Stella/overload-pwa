import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launchV22Browser, waitFor } from './v22-browser.mjs'

const [run, port = '3097'] = process.argv.slice(2)
const a = await launchV22Browser(run, '.', { frontendPort: Number(port), shortProfile: true })
let b
const url = '/api/v1/account/workout-reset'
const workoutSettings = '/api/v1/workout-settings'
const resetPage = 'section[aria-label="전체 운동 데이터 초기화"]:not([hidden])'
const dialog = 'dialog[open]'
const auth = '/api/v1/auth'
const sessionPath = '/api/v1/workout-sessions'
const routinePath = '/api/v1/routines'
const email = 'n04-' + crypto.randomUUID() + '@example.invalid'
const otherOwner = crypto.randomUUID()
const issued = new Map()
const rest = [[1,10,180], [11,12,150], [13,15,120], [16,null,90]]
async function call(d, method, path, status, payload) {
  const result = await d.api(method, path, payload)
  assert.equal(result.status, status, method + ' ' + path + ' ' + JSON.stringify(result.body?.code))
  return result.body
}
async function text(d, value, scope = 'body') {
  await waitFor(async () => (await d.text(scope))?.includes(value), value)
}
async function login(d, address) {
  await waitFor(() => d.evaluate('!!document.querySelector("#auth-email")'), 'login')
  await d.input('#auth-email', address)
  await waitFor(() => Date.now() >= (issued.get(address) ?? 0) + 61000, 'real login code cooldown', 90000)
  const marker = d.requests.length
  await d.click('이메일로 계속하기')
  await waitFor(() => d.requests.slice(marker).some(r => r.path.endsWith('/email-otp/request') && r.status === 202), 'login OTP issuance')
  issued.set(address, Date.now())
  await waitFor(() => d.evaluate('!!document.querySelector("#auth-code")'), 'login OTP form')
  const { challengeId } = await d.responseForLast(auth + '/email-otp/request')
  const { code } = await d.control('otp', { issuanceId: challengeId })
  await d.input('#auth-code', code)
  await d.click('인증하기')
  await d.passGuides()
}
async function open(d = a) {
  if (!await d.evaluate('!!document.querySelector(\'section[aria-label="설정"]:not([hidden])\')')) await d.click('설정', 'nav')
  await waitFor(() => d.evaluate(`(() => {
    const button = [...document.querySelectorAll('section[aria-label="설정"]:not([hidden]) button')]
      .find(b => b.querySelector('strong')?.textContent === '전체 운동 데이터 초기화' && !b.disabled);
    if (!button) return false; button.click(); return true;
  })()`), 'existing reset row')
  await text(d, '삭제되는 데이터', resetPage)
}
async function verifyProof() {
  await a.click('인증코드 요청')
  await waitFor(() => a.evaluate('!!document.querySelector("#account-code")'), 'email proof form')
  const { challengeId } = await a.responseForLast(auth + '/reauth/email/request')
  const { code } = await a.control('otp', { issuanceId: challengeId })
  assert.equal(typeof code, 'string')
  assert.equal(code.length, 6)
  const marker = a.requests.length
  await waitFor(() => a.evaluate('document.querySelector("#account-code")?.disabled === false'), 're-enabled proof input')
  await a.input('#account-code', code)
  assert(await a.evaluate(`document.querySelector('#account-code').value === ${JSON.stringify(code)}`), 'the delivered code is in the input')
  await a.click('확인')
  await waitFor(() => a.requests.slice(marker).some(r=>r.path.endsWith('/reauth/email/verify') && r.status), 'real proof response')
  const verification = a.requests.slice(marker).find(r=>r.path.endsWith('/reauth/email/verify'))
  if (verification.status !== 204) {
    const failure = await a.responseForLast(auth + '/reauth/email/verify')
    throw Error('Reauthentication failed: ' + failure.code)
  }
  await text(a, '전체 운동 데이터를 초기화할까요?', dialog)
}
async function fit(label, scope) {
  for (const width of [320, 393, 430]) {
    await a.send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 2, mobile: true })
    await waitFor(() => a.evaluate(`innerWidth === ${width}`), String(width))
    assert(await a.evaluate(`document.documentElement.scrollWidth <= document.documentElement.clientWidth
      && document.querySelector(${JSON.stringify(scope)}).getBoundingClientRect().right <= innerWidth`), label + ' width ' + width)
    const { data } = await a.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    await writeFile(join(a.directory, `n04-${label}-${width}.png`), Buffer.from(data, 'base64'))
  }
}
const readLocal = () => a.evaluate(`(async () => {
  const req = request => new Promise((ok, fail) => { request.onsuccess = () => ok(request.result); request.onerror = () => fail(request.error) })
  const db = await req(indexedDB.open('overload.workout.v1')), memos = await req(indexedDB.open('overload.combination-memos.v1', 1))
  try {
    const tx = db.transaction(['meta', 'startAttempts', 'sessionCopies', 'localWorkouts'])
    const from = name => req(tx.objectStore(name).getAll())
    const [attempts,copies,workouts,meta,keys,memoRows] = await Promise.all([
      from('startAttempts'),from('sessionCopies'),from('localWorkouts'),from('meta'),req(tx.objectStore('meta').getAllKeys()),req(memos.transaction('memos').objectStore('memos').getAll())])
    return { attempts,copies,workouts,meta,keys,memos:memoRows, settings: Object.keys(localStorage).filter(k=>k.startsWith('overload.workout-settings.v1:')),
      fence: JSON.parse(localStorage.getItem('overload.offline.access.v1')) }
  } finally { db.close(); memos.close(); }
})()`)
async function seedLocal(scope, active, exerciseId) {
  await a.evaluate(`(async () => {
    const scope = ${JSON.stringify(scope)}, active = ${JSON.stringify(active)}, other = ${JSON.stringify(otherOwner)}, exerciseId = ${JSON.stringify(exerciseId)};
    const req = request => new Promise((ok, fail) => { request.onsuccess = () => ok(request.result); request.onerror = () => fail(request.error) })
    const finish = tx => new Promise((ok,fail) => { tx.oncomplete=ok; tx.onabort=()=>fail(tx.error) })
    const db = await req(indexedDB.open('overload.workout.v1'))
    const tx = db.transaction(['meta', 'startAttempts', 'sessionCopies', 'localWorkouts'], 'readwrite');
    const settled = finish(tx)
    const meta = tx.objectStore('meta');
    const id = active.id, key = {...scope, sessionId:id, editorDeviceId:active.editorDeviceId,writerEpoch:active.writerEpoch};
    const nonce = crypto.randomUUID()
    meta.put({...key,nonce,confirmedAt:new Date().toISOString()},'offlineResume')
    meta.put({status:'PENDING'},['closedWrite',scope.userId,scope.dataGeneration,id])
    meta.put({status:'PENDING'},['takeover',scope.userId,scope.dataGeneration,id,active.editorDeviceId])
    tx.objectStore('startAttempts').put({...scope, request: {id:crypto.randomUUID()}})
    tx.objectStore('localWorkouts').put({...key,pendingSnapshot:{request:{dataGeneration:scope.dataGeneration}},finish:{request:{dataGeneration:scope.dataGeneration}}})
    tx.objectStore('localWorkouts').put({...key,userId:other})
    localStorage.setItem('overload.workout-settings.v1:'+other+':0','other account value')
    localStorage.setItem('overload.offline.access.v1',JSON.stringify({...scope,nonce,allowed:true}))
    await settled; db.close()
    const opening = indexedDB.open('overload.combination-memos.v1',1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('memos').createIndex('scope',['userId','dataGeneration']);
    const memos = await req(opening);
    const mt = memos.transaction('memos','readwrite'), done = finish(mt)
    for(const userId of [scope.userId, other]) mt.objectStore('memos').put({...scope,userId,draft:{text:'draft'},queued:'draft',frozen:{text:'frozen'}},[userId,scope.dataGeneration,exerciseId,'',''])
    await done; memos.close();
  })()`)
}
try {
  await a.send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true })
  await login(a, email)
  const settings = await call(a, 'GET', workoutSettings, 200)
  assert.deepEqual(settings.rest.map(x => [x.minReps,x.maxReps,x.seconds]), rest)
  const { userId, dataGeneration } = settings
  const exerciseId = a.evidence.catalog.weightExerciseId
  const makeRoutine = generation => ({id:crypto.randomUUID(),dataGeneration:generation,name:'N04 테스트 루틴',
    weightPlacements:[{id:crypto.randomUUID(),standardExerciseId:exerciseId,manufacturerId:null,loadType:null,setCount:3,minReps:6,maxReps:10,initialWeightKg:'60'}],cardioPlacements:[]})
  const routine = await call(a, 'POST', routinePath, 201, makeRoutine(dataGeneration))
  const memoPath = '/api/v1/exercise-combination-memos/' + exerciseId
  const memo = {dataGeneration,writerId:crypto.randomUUID(),writerRevision:'1',text:'N04 보관할 메모'}
  await call(a, 'PUT', memoPath, 200, memo)
  const file = await call(a, 'POST', routinePath + '/export', 200, {dataGeneration,routineIds:[routine.id],includeEquipmentMemos:true})
  const device = (await call(a, 'GET', auth + '/devices', 200)).devices.find(d => d.current).deviceId
  const at = new Date().toISOString()
  const active = await call(a,'POST',sessionPath,201,{id:crypto.randomUUID(), dataGeneration,routineId:routine.id,editorDeviceId:device,startedAt:at,workoutDate:at.slice(0,10),startedTimeZone:'UTC'})
  await open()
  await fit('detail', resetPage)
  for (const label of ['승인 중량과 성장 기록','아직 저장하지 않은 운동','디로딩 설정','로그인 수단','복구할 수 없어요']) await text(a,label,resetPage)
  await a.click('루틴 내보내기', resetPage)
  await text(a, routine.name, 'section[aria-label="루틴 내보내기"]')
  await a.click('설정으로', 'section[aria-label="루틴 내보내기"]')
  await text(a, '삭제되는 데이터', resetPage)
  await a.click('전체 운동 데이터 초기화', resetPage)
  await text(a, '전체 운동 데이터를 초기화할까요?', dialog)
  await fit('confirm', dialog)
  await a.click('취소', dialog)
  assert.equal(a.proxy.workoutResets.length, 0)
  assert.equal(a.requests.filter(r=>r.path.endsWith('/reauth/email/request')).length, 0)

  await a.control('expire-email-proof', {})
  await a.click('전체 운동 데이터 초기화', resetPage)
  await text(a, '이메일 재인증', 'section[aria-label="계정 설정"]')
  await a.click('초기화 화면으로', 'section[aria-label="계정 설정"]')
  await text(a, '삭제되는 데이터', resetPage)
  await a.click('전체 운동 데이터 초기화', resetPage)
  await text(a, '이메일 재인증', 'section[aria-label="계정 설정"]')
  await verifyProof()
  issued.delete(email) // The isolated server clock already passed the login cooldown.
  await a.click('취소', dialog)

  b = await launchV22Browser(run, '.', { frontendPort: Number(port) + 1, shortProfile: true })
  await login(b, email)
  await seedLocal({userId,dataGeneration},active,exerciseId)
  const before = await readLocal()
  assert(before.workouts.some(w=>w.userId===userId && w.pendingSnapshot && w.finish))
  a.proxy.fault.beforeWorkoutReset = () => 'reject'
  await a.click('전체 운동 데이터 초기화', resetPage)
  await a.click('초기화', dialog)
  await text(a, '기존 데이터를 보존했어요', resetPage)
  assert.deepEqual(await readLocal(), before)
  assert.equal((await call(a, 'GET',sessionPath+'/active',200)).session.id,active.id)

  const gate = Promise.withResolvers()
  a.proxy.fault.beforeWorkoutReset = () => gate.promise
  await a.click('전체 운동 데이터 초기화', resetPage)
  await text(a, '전체 운동 데이터를 초기화할까요?', dialog)
  const geometry = () => a.evaluate(`[...document.querySelectorAll('dialog[open] button')].map(b => {
    const { x, y, width, height } = b.getBoundingClientRect(); return [x, y, width, height]
  })`)
  const beforePending = await geometry()
  await a.click('초기화', dialog)
  await waitFor(()=>a.proxy.workoutResets.length===2,'held reset')
  try {
    await waitFor(() => a.evaluate('!!document.querySelector("dialog[open] [data-button-spinner]")'), 'only the pending confirmation shows progress')
    assert(await a.evaluate(`document.querySelector('dialog[open] [data-button-spinner]').closest('button').disabled`))
    assert.deepEqual(await geometry(), beforePending)
    assert.deepEqual(await readLocal(), before)
    await a.evaluate(`(() => {
      const original = Storage.prototype.removeItem, blocked = 'overload.workout-settings.v1:' + ${JSON.stringify(userId)} + ':0';
      window.restoreN04Storage = () => { Storage.prototype.removeItem = original; };
      Storage.prototype.removeItem = function(key) {
        if (key === blocked) throw new DOMException('Synthetic storage failure', 'SecurityError');
        return original.call(this, key);
      };
    })()`)
  } finally { gate.resolve() }
  await text(a,'운동 데이터를 초기화했어요',resetPage)
  await text(a,'02:30',resetPage)
  await text(a,'기기를 정리하지 못했어요',resetPage)
  await a.evaluate('window.restoreN04Storage(); delete window.restoreN04Storage')
  await a.click('다시 시도',resetPage)
  await waitFor(async () => !(await a.text(resetPage))?.includes('기기를 정리하지 못했어요'), 'retry cleans only the old browser generation')
  const after = await readLocal()
  for(const rows of [after.attempts,after.copies,after.workouts,after.memos]) {
    assert(!rows.some(x=>x.userId===userId&&x.dataGeneration===dataGeneration))
  }
  assert(after.workouts.some(x=>x.userId===otherOwner))
  assert(after.memos.some(x=>x.userId===otherOwner))
  assert(after.settings.some(key=>key.includes(otherOwner)))
  assert(!after.settings.includes('overload.workout-settings.v1:'+userId+':'+dataGeneration))
  assert(!after.keys.includes('offlineResume'))
  assert(!after.keys.some(k=>Array.isArray(k)&&k[1]===userId&&k[2]===dataGeneration))
  assert.equal(after.fence.allowed,false)
  assert.equal(a.proxy.workoutResets.length,2)
  await a.click('설정으로 돌아가기',resetPage)
  assert.equal((await call(b, 'GET',auth+'/session',200)).userId,userId)
  const newData = await call(a,'GET',workoutSettings,200)
  assert.equal(newData.dataGeneration,'1')
  assert.deepEqual(newData.rest.map(x=>[x.minReps,x.maxReps,x.seconds]),rest)
  assert.deepEqual((await call(a,'GET',routinePath,200)).routines,[])
  assert.equal((await call(a,'GET',sessionPath+'/active',200)).session,null)
  const schedule = await call(a,'GET','/api/v1/weekly-schedule',200)
  assert.equal(schedule.autoEnabled,false)
  assert.deepEqual(schedule.presets[0].assignments,[])
  assert.equal((await call(a,'GET','/api/v1/deload-analysis',200)).enabled,true)
  assert.equal((await call(a,'POST',url,409,{expectedDataGeneration:'0'})).code,'DATA_GENERATION_MISMATCH')
  const imports = await call(a,'POST',routinePath+'/import',201,{dataGeneration:'1',requestId:crypto.randomUUID(),file})
  assert.equal(imports.memoStatus,'VERIFIED')
  assert.equal((await call(a,'GET',memoPath,200)).text,memo.text)
  const newRoutine = await call(a,'POST',routinePath,201,makeRoutine('1'))
  await call(a,'POST',sessionPath,201,{id:crypto.randomUUID(),dataGeneration:'1',routineId:newRoutine.id,editorDeviceId:device,startedAt:at,workoutDate:at.slice(0,10),startedTimeZone:'UTC'})

  const pageStarted = await a.evaluate('performance.timeOrigin')
  await a.send('Page.reload')
  await waitFor(() => a.evaluate(`performance.timeOrigin !== ${pageStarted} && !!document.querySelector('[aria-label="홈"]')`), 'reload with an active new-generation workout')
  if (await a.evaluate(`!!document.querySelector('section[aria-label="설정"]:not([hidden])')`)) await a.click('홈','nav')
  await waitFor(() => a.evaluate(`(() => {
    if ([...document.querySelectorAll('[data-workout-frame]')].some(frame => frame.getClientRects().length)) return true;
    const resume = [...document.querySelectorAll('[aria-label="홈"] button')].find(b => b.textContent.trim() === '운동 이어가기' && !b.disabled && b.getClientRects().length);
    resume?.click();
    return false;
  })()`), 'editor in the original tab').catch(async failure => { throw Error(failure.message + '\n' + await a.text()) })
  const originalTab = await a.openSecondTab()
  await waitFor(() => a.evaluate(`!!document.querySelector('[aria-label="홈"]')`), 'same-profile tab ready')
  await open()
  await a.click('전체 운동 데이터 초기화',resetPage)
  await text(a,'전체 운동 데이터를 초기화할까요?',dialog)
  a.proxy.fault.beforeWorkoutReset = () => {
    a.proxy.fault.blockScopeRead = true
    return undefined
  }
  a.proxy.fault.dropWorkoutReset = true
  await a.click('초기화',dialog)
  await text(a,'초기화 결과를 확인하지 못했어요',resetPage)
  const attempts = a.proxy.workoutResets.length
  assert(a.proxy.workoutResets.at(-1).failure==='AFTER_BACKEND_200')
  assert((await readLocal()).settings.includes('overload.workout-settings.v1:'+userId+':1'))
  a.proxy.fault.blockScopeRead = false
  await a.click('현재 운동 데이터 다시 확인',resetPage)
  await text(a,'이번 요청의 응답은 받지 못했지만',resetPage)
  assert.equal(a.proxy.workoutResets.length,attempts)
  assert.equal((await call(a,'GET',workoutSettings,200)).dataGeneration,'2')
  await a.closeTabAndSelect(originalTab)
  await waitFor(() => a.evaluate('![...document.querySelectorAll("[data-workout-frame]")].some(frame=>frame.getClientRects().length)'),
    'old editor and its timer are removed in the original tab')
  await waitFor(() => a.evaluate(`localStorage.getItem('overload.workout-settings.v1:' + ${JSON.stringify(userId)} + ':1') === null`), 'old tab data fenced')
  assert.equal((await call(a,'GET',auth+'/session',200)).userId,userId)

  await open()
  await a.click('전체 운동 데이터 초기화', resetPage)
  await text(a,'전체 운동 데이터를 초기화할까요?',dialog)
  await call(b, 'POST', auth + '/logout', 204)
  await b.send('Page.reload')
  await login(b, 'n04-other-' + crypto.randomUUID() + '@example.invalid')
  const foreign = await call(b, 'GET', workoutSettings, 200)
  assert.notEqual(foreign.userId, userId)
  const origins = [Number(port), Number(port) + 1].map(value => 'http://127.0.0.1:' + value)
  const readCookies = async (driver, url) => (await driver.send('Network.getCookies', { urls: [url] })).cookies
  const useCookies = async cookies => {
    for (const { name, value, path, httpOnly, secure, sameSite } of cookies)
      await a.send('Network.setCookie', { name, value, url: origins[0], path, httpOnly, secure, sameSite })
  }
  const ownCookies = await readCookies(a, origins[0])
  await useCookies(await readCookies(b, origins[1]))
  const markers = a.requests.length, sends = a.proxy.workoutResets.length
  await a.click('초기화', dialog)
  await waitFor(() => a.requests.slice(markers).some(r=>r.path===auth+'/session' && r.status===200), 'different account checked before POST')
  assert.equal(a.proxy.workoutResets.length,sends)
  assert.equal((await call(b,'GET',workoutSettings,200)).dataGeneration,'0')
  // The first browser gets its own session back, so it can sign out normally at the end.
  await useCookies(ownCookies)
  await a.evaluate("history.replaceState(null, '', '/'); location.reload()")
  await waitFor(() => a.evaluate(`!!document.querySelector('[aria-label="홈"]')`).catch(() => false), 'original account restored')

  await b.control('expire-email-proof', {})
  await open(b)
  await b.click('전체 운동 데이터 초기화', resetPage)
  await b.click('인증코드 요청')
  await waitFor(() => b.evaluate('!!document.querySelector("#account-code")'), 'foreign fixture proof form')
  const { challengeId } = await b.responseForLast(auth + '/reauth/email/request')
  const { code } = await b.control('otp', { issuanceId: challengeId })
  await b.input('#account-code', code === '000000' ? '000001' : '000000')
  await b.click('확인')
  await text(b, '코드가 맞지 않거나 만료됐어요', 'section[aria-label="계정 설정"]')
  assert.equal((await b.responseForLast(auth+'/reauth/email/verify')).code, 'OTP_INVALID')
  assert.equal(b.proxy.workoutResets.length,0)
  await b.click('초기화 화면으로')
  await text(b, '삭제되는 데이터', resetPage)
  console.log('N-04B mobile UI, proof, rollback boundary, cleanup, new state, and lost response passed')
} catch (error) {
  // Closing the browsers can fail too and would hide this one.
  console.error(error)
  throw error
} finally {
  if (b) await b.close()
  await a.close()
}
