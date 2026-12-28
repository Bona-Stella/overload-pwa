import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launchV22Browser, waitFor } from './v22-browser.mjs'

const [run, port = '3098'] = process.argv.slice(2)
const a = await launchV22Browser(run, '.', { frontendPort: Number(port), shortProfile: true })
let secondDevice
const page = 'section[aria-label="회원 탈퇴"]:not([hidden])'
const dialog = 'dialog[open]'
const settingsPage = 'section[aria-label="설정"]:not([hidden])'
const account = 'section[aria-label="계정 설정"]'
const auth = '/api/v1/auth'
const sessionPath = '/api/v1/workout-sessions'
const settingsPath = '/api/v1/workout-settings'
const routines = '/api/v1/routines'
const email = 'n05-' + crypto.randomUUID() + '@example.invalid'
const other = crypto.randomUUID()
const settingsKey = (owner, generation) => `overload.workout-settings.v1:${owner}:${generation}`
const calls = () => a.proxy.accountWithdrawals
const open = async () => {
  if (!await a.evaluate(`!!document.querySelector(${JSON.stringify(settingsPage)})`)) await a.click('설정', 'nav')
  await waitFor(() => a.evaluate(`(() => {
    const row = [...document.querySelectorAll(${JSON.stringify(settingsPage + ' button')})]
      .find(button => button.querySelector('strong')?.textContent === '회원 탈퇴' && !button.disabled);
    if (!row) return false; row.click(); return true;
  })()`), 'existing withdrawal row')
  await text(a, '삭제되는 데이터', page)
}
async function text(d, message, scope = 'body') {
  try {
    await waitFor(() => d.evaluate(`[...document.querySelectorAll(${JSON.stringify(scope)})]
      .some(node => node.getClientRects().length && node.textContent.includes(${JSON.stringify(message)}))`), message)
  } catch (failure) {
    throw Error(failure.message + '\n' + (await d.text()).slice(-1100) + '\n' + JSON.stringify(d.requests.slice(-8)))
  }
}
async function call(d, method, path, status, request) {
  const response = await d.api(method, path, request)
  assert.equal(response.status, status, `${method} ${path} ${response.body?.code ?? ''}`)
  return response.body
}
async function submitCode(d, endpoint, target, label, transform, since = 0) {
  await waitFor(() => d.requests.slice(since).some(request => request.path === endpoint && request.status === 202), 'real OTP issuance')
  const { challengeId } = await d.responseForLast(endpoint)
  const { code } = await d.control('otp', { issuanceId: challengeId })
  assert.match(code, /^\d{6}$/)
  const input = '[data-n05-code]'
  await waitFor(() => d.evaluate(`(() => {
    document.querySelector('${input}')?.removeAttribute('data-n05-code');
    const element = [...document.querySelectorAll('${target}')].findLast(field => !field.disabled && field.getClientRects().length);
    if (!element) return false; element.setAttribute('data-n05-code',''); return true;
  })()`), 'usable OTP input')
  const value = transform?.(code) ?? code
  await d.input(input, value)
  assert.equal(await d.evaluate(`document.querySelector('${input}')?.value === ${JSON.stringify(value)}`), true, 'OTP input contains the selected code')
  await d.click(label, `form:has(${input})`)
}
async function login(d) {
  await waitFor(() => d.evaluate('!!document.querySelector("#auth-email")'), 'login form')
  await d.input('#auth-email', email)
  const mark = d.requests.length
  await d.click('이메일로 계속하기')
  await submitCode(d, auth + '/email-otp/request', '#auth-code', '인증하기', undefined, mark)
  await d.passGuides()
}
async function fit(name, selector) {
  for (const width of [320, 393, 430]) {
    await a.send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 2, mobile: true })
    await waitFor(() => a.evaluate(`innerWidth === ${width}`), `viewport ${width}`)
    assert.equal(await a.evaluate(`document.documentElement.scrollWidth <= document.documentElement.clientWidth
      && document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().right <= innerWidth`), true, 'viewport fits the ' + name)
    const image = await a.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    await writeFile(join(a.directory, `n05-${name}-${width}.png`), Buffer.from(image.data, 'base64'))
  }
}
const confirm = async () => {
  await a.click('회원 탈퇴', page)
  await text(a, '회원 탈퇴할까요?', dialog)
}
async function local(owner, active, device) {
  await a.evaluate(`(async () => {
    const owner = ${JSON.stringify(owner)}, other = ${JSON.stringify(other)}, device = ${JSON.stringify(device)};
    const req = q => new Promise((ok, fail) => { q.onsuccess = () => ok(q.result); q.onerror = () => fail(q.error) });
    const done = tx => new Promise((ok, fail) => { tx.oncomplete = ok; tx.onabort = () => fail(tx.error) });
    const workouts = await req(indexedDB.open('overload.workout.v1'));
    const memos = await req(indexedDB.open('overload.combination-memos.v1',1));
    const exerciseId = ${JSON.stringify(a.evidence.catalog.weightExerciseId)};
    try {
      const tx = workouts.transaction(['meta','startAttempts','localWorkouts','sessionCopies'],'readwrite'), end = done(tx);
      const memo = memos.transaction('memos','readwrite'), memoEnd = done(memo);
      const meta = tx.objectStore('meta');
      for (const [userId, dataGeneration] of [[owner,'0'],[owner,'2'],[other,'0']]) {
        const sessionId = dataGeneration === '0' && userId === owner ? ${JSON.stringify(active)} : crypto.randomUUID();
        const key = {userId,dataGeneration,sessionId,editorDeviceId:device,writerEpoch:'0'};
        tx.objectStore('startAttempts').put({userId,dataGeneration, request:{id:crypto.randomUUID()}});
        tx.objectStore('localWorkouts').put({...key,pendingSnapshot:{request:{dataGeneration}},finish:{request:{dataGeneration}}});
        tx.objectStore('sessionCopies').put({...key,server:{status:'ACTIVE'}});
        meta.put({status:'PENDING'},['closedWrite',userId,dataGeneration,sessionId]);
        meta.put({status:'PENDING'},['takeover',userId,dataGeneration,sessionId,device]);
        memo.objectStore('memos').put({...key,draft:{text:'draft'},queued:'draft',frozen:{text:'frozen'}},[userId,dataGeneration,exerciseId,'','']);
        localStorage.setItem('overload.workout-settings.v1:'+userId+':'+dataGeneration,'fixture');
        localStorage.setItem('overload.rest-test-mode.v1:'+userId+':'+dataGeneration,'true');
      }
      const nonce = crypto.randomUUID();
      meta.put({userId:owner,dataGeneration:'0',sessionId:${JSON.stringify(active)},editorDeviceId:device,writerEpoch:'0',nonce,confirmedAt:new Date().toISOString()},'offlineResume');
      localStorage.setItem('overload.offline.access.v1',JSON.stringify({userId:owner,dataGeneration:'0',nonce,allowed:true}));
      localStorage.setItem('overload.cardio-estimate.v1:'+owner,'on');
      localStorage.setItem('overload.weight-guide.v1:'+owner,'off');
      localStorage.setItem('overload.auto-start.v1:'+owner,'on:3');
      localStorage.setItem('overload.weekly-muscle-growth-guide.v1:'+owner,'on:focus');
      localStorage.setItem('overload.rest-alert-submissions.v1:'+owner,'fixture');
      localStorage.setItem('overload.n05-unscoped-test','preserve');
      await Promise.all([end,memoEnd]);
    } finally { workouts.close(); memos.close(); }
  })()`)
}
function browserRows() {
  return a.evaluate(`(async () => {
    const req = q => new Promise((ok, fail) => { q.onsuccess = () => ok(q.result); q.onerror = () => fail(q.error) });
    const db = await req(indexedDB.open('overload.workout.v1')), memos = await req(indexedDB.open('overload.combination-memos.v1',1));
    try {
      const tx = db.transaction(['meta','startAttempts','localWorkouts','sessionCopies']);
      const [attempts, workouts, copies, keys, device, drafts] = await Promise.all([
        req(tx.objectStore('startAttempts').getAll()), req(tx.objectStore('localWorkouts').getAll()),
        req(tx.objectStore('sessionCopies').getAll()), req(tx.objectStore('meta').getAllKeys()),
        req(tx.objectStore('meta').get('editorDeviceId')), req(memos.transaction('memos').objectStore('memos').getAll())
      ]);
      return { attempts,workouts,copies,keys,device,drafts, local: Object.keys(localStorage).sort(), caches:(await caches.keys()).sort() };
    } finally { db.close(); memos.close() }
  })()`)
}

try {
  await a.send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true })
  await login(a)
  const scope = await call(a, 'GET', settingsPath, 200)
  const { userId, dataGeneration } = scope
  const exercise = a.evidence.catalog.weightExerciseId
  const routine = await call(a, 'POST', routines, 201, { id: crypto.randomUUID(), dataGeneration, name: 'N05 브라우저 루틴',
    weightPlacements: [{ id: crypto.randomUUID(), standardExerciseId: exercise, manufacturerId: null, loadType: null,
      setCount: 3, minReps: 6, maxReps: 10, initialWeightKg: '60' }], cardioPlacements: [] })
  await call(a, 'PUT', '/api/v1/exercise-combination-memos/' + exercise, 200,
    { dataGeneration, writerId: crypto.randomUUID(), writerRevision: '1', text: 'N05 원본 메모' })
  const file = await call(a, 'POST', routines + '/export', 200, { dataGeneration, routineIds: [routine.id], includeEquipmentMemos: true })
  const { deviceId } = (await call(a, 'GET', auth + '/devices', 200)).devices.find(d => d.current)
  const at = new Date().toISOString()
  const active = await call(a, 'POST', sessionPath, 201,
    { id: crypto.randomUUID(), dataGeneration, routineId: routine.id, editorDeviceId: deviceId, startedAt: at, workoutDate: at.slice(0, 10), startedTimeZone: 'UTC' })
  await open()
  await fit('detail', page)
  for (const label of ['복구할 수 없어요', '모든 기기에서 로그아웃', '아직 저장하지 않은 운동', '승인 중량과 성장 기록', '새 계정']) await text(a, label, page)
  await a.click('루틴 내보내기', page)
  await text(a, routine.name, 'section[aria-label="루틴 내보내기"]')
  await a.click('설정으로', 'section[aria-label="루틴 내보내기"]')
  await text(a, '삭제되는 데이터', page)
  await confirm()
  await fit('dialog', dialog)
  await a.click('취소', dialog)
  assert.equal(calls().length, 0)
  assert.equal(a.requests.filter(r => r.path.endsWith('/reauth/email/request')).length, 0)

  await a.control('expire-email-proof', {})
  await a.click('회원 탈퇴', page)
  await text(a, '이메일 재인증', account)
  await a.click('회원 탈퇴 화면으로', account)
  assert.equal(calls().length, 0)
  await a.click('회원 탈퇴', page)
  await a.click('인증코드 요청', account)
  await submitCode(a, auth + '/reauth/email/request', '#account-code', '확인', code => code === '000000' ? '000001' : '000000')
  await text(a, '코드가 맞지 않거나 만료됐어요', account)
  assert.equal(calls().length, 0)
  await submitCode(a, auth + '/reauth/email/request', '#account-code', '확인')
  await text(a, '회원 탈퇴할까요?', dialog)
  await a.click('취소', dialog)

  secondDevice = await launchV22Browser(run, '.', { frontendPort: Number(port) + 1, shortProfile: true })
  await login(secondDevice)
  assert.equal((await call(secondDevice, 'GET', auth + '/session', 200)).userId, userId)
  const firstTab = await a.openSecondTab()
  const otherTab = (await a.send('Target.getTargetInfo')).targetInfo.targetId
  await waitFor(() => a.evaluate(`!!document.querySelector('[aria-label="홈"]')`), 'same-browser other tab')
  await a.selectTab(firstTab)
  await local(userId, active.id, deviceId)
  const before = await browserRows()
  assert(before.workouts.some(row => row.userId === userId && row.pendingSnapshot && row.finish))

  for (const [status, code, copy] of [[409, 'DATA_GENERATION_MISMATCH', '계정이나 운동 데이터가 바뀌었어요'],
    [503, 'ACCOUNT_WITHDRAWAL_UNAVAILABLE', '회원 탈퇴 요청의 결과를 확인하지 못했어요'],
    [401, 'AUTHENTICATION_REQUIRED', '회원 탈퇴 요청의 결과를 확인하지 못했어요']]) {
    a.proxy.fault.beforeAccountWithdrawal = () => ({ status, code })
    await confirm()
    await a.click('회원 탈퇴', dialog)
    await text(a, copy, page)
    assert.deepEqual(await browserRows(), before)
  }
  const gate = Promise.withResolvers()
  a.proxy.fault.beforeAccountWithdrawal = () => gate.promise
  await confirm()
  const geometry = () => a.evaluate(`[...document.querySelectorAll('dialog[open] button')].map(b => {
    const { x, y, width, height } = b.getBoundingClientRect(); return [x, y, width, height]
  })`)
  const originalGeometry = await geometry()
  await a.click('회원 탈퇴', dialog)
  try {
    await waitFor(() => calls().length === 4, 'exactly one pending withdrawal')
    await waitFor(() => a.evaluate(`!!document.querySelector('dialog[open] [data-button-spinner]') &&
      [...document.querySelectorAll('dialog[open] [data-dialog-actions] button')].every(b => b.disabled)`), 'only the submit control spins while dialog buttons are disabled')
    assert.deepEqual(await geometry(), originalGeometry)
    assert.deepEqual(await browserRows(), before)
    await a.evaluate(`(() => {
      const remove = Storage.prototype.removeItem;
      window.n05RestoreStorage = () => { Storage.prototype.removeItem = remove; };
      Storage.prototype.removeItem = function(key) {
        if (key === ${JSON.stringify(settingsKey(userId, '0'))}) throw new DOMException('Synthetic storage failure','SecurityError');
        return remove.call(this,key);
      };
    })()`)
  } finally { gate.resolve() }
  await text(a, '회원 탈퇴를 완료했어요.')
  await text(a, '탈퇴한 계정의 데이터가 남아 있어요')
  assert.equal(calls().at(-1).status, 204)
  assert(await a.evaluate('!!document.querySelector("#auth-email")'))
  await call(secondDevice, 'GET', auth + '/session', 401)
  await a.selectTab(otherTab)
  await waitFor(() => a.evaluate('!!document.querySelector("#auth-email")'), 'confirmed retirement in the other tab')
  await a.closeTabAndSelect(firstTab)
  await a.evaluate('window.n05RestoreStorage(); delete window.n05RestoreStorage')
  await a.click('다시 정리')
  await waitFor(async () => !(await a.text()).includes('탈퇴한 계정의 데이터가 남아 있어요'), 'browser cleanup retry')
  const after = await browserRows()
  for (const rows of [after.attempts, after.workouts, after.copies, after.drafts]) {
    assert(!rows.some(row => row.userId === userId))
    assert(rows.some(row => row.userId === other))
  }
  assert(!after.keys.includes('offlineResume'))
  assert(!after.keys.some(key => Array.isArray(key) && key[1] === userId && key[0] !== 'workoutGeneration'))
  assert(!after.local.some(key => key.includes(userId) && !key.startsWith('overload.workout-generation.v1:')))
  assert(after.local.includes('overload.n05-unscoped-test'))
  assert(after.local.includes(settingsKey(other, '0')))
  assert.equal(after.device, before.device)
  assert.deepEqual(after.caches, before.caches)
  assert.equal(calls().length, 4)

  await a.control('expire-email-proof', {})
  await login(a)
  const fresh = await call(a, 'GET', settingsPath, 200)
  assert.notEqual(fresh.userId, userId)
  assert.deepEqual(fresh.rest.map(row => row.seconds), [180, 150, 120, 90])
  assert.equal((await call(a, 'GET', sessionPath + '/active', 200)).session, null)
  const imported = await call(a, 'POST', routines + '/import', 201,
    { dataGeneration: fresh.dataGeneration, requestId: crypto.randomUUID(), file })
  assert.equal(imported.memoStatus, 'SKIPPED_UNVERIFIED')
  assert.equal(imported.restoredMemoCount, 0)
  assert.equal(imported.routineIds.length, 1)

  await open()
  a.proxy.fault.beforeAccountWithdrawal = null
  a.proxy.fault.dropAccountWithdrawal = true
  await confirm()
  await a.click('회원 탈퇴', dialog)
  await text(a, '회원 탈퇴 요청의 결과를 확인하지 못했어요.')
  assert.equal(calls().at(-1).failure, 'AFTER_BACKEND_204')
  assert.equal(calls().length, 5)
  const lost = await browserRows()
  assert(lost.local.includes(settingsKey(fresh.userId, fresh.dataGeneration)))
  assert(!lost.local.includes('overload.workout-generation.v1:' + fresh.userId))
  assert(await a.evaluate('!!document.querySelector("#auth-email")'))
  console.log(JSON.stringify({ width: [320, 393, 430], withdrawalRequests: calls().length, confirmed: 1, lostAfterCommit: 1 }))
} catch (error) {
  // Closing the browsers can fail too and would hide this one.
  console.error(error)
  throw error
} finally {
  await secondDevice?.close()
  await a.close()
}
