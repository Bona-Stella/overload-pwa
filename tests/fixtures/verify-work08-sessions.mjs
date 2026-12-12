import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { readFile, rm } from 'node:fs/promises'
import { isAbsolute, relative, resolve } from 'node:path'
import { promisify } from 'node:util'
import { launchV22Browser, waitFor } from './v22-browser.mjs'
import { isRunId, withV22Connection } from './v22-environment.mjs'
import { logoutReviewBrowser } from './review-session-logout.mjs'
import { applyLocalChange, completeSet, completeWarmup, createLocalWorkout, editDraft, startExercise } from '../../src/features/workout-local/model.ts'
import { sealSnapshot } from '../../src/features/workout-local/sync-state.ts'

const [run, portText = '3086', initialRelease, currentRelease = 'dist', mode] = process.argv.slice(2)
assert(mode === undefined || mode === 'r01')
const r01 = mode === 'r01'
const previousRelease = initialRelease === '-' ? undefined : initialRelease
const port = Number(portText)
assert(isRunId(run) && Number.isSafeInteger(port) && port >= 1024 && port < 65534)
const origin = n => 'http://127.0.0.1:' + n
const auth = '/api/v1/auth'
const devices = auth + '/devices'
const session = auth + '/session'
const email = 'work08-' + crypto.randomUUID() + '@example.invalid'
const runDocker = promisify(execFile)
const profiles = new Map()
const launch = async (n, outDir = currentRelease) => {
  const browser = await launchV22Browser(run, '.', { frontendPort: n, shortProfile: true, captureEvidence: false, outDir })
  profiles.set(browser, origin(n))
  return browser
}
const close = async browser => {
  try { return await browser.close() }
  finally { profiles.delete(browser) }
}
const api = async (browser, method, path, status, input) => {
  const result = await browser.api(method, path, input)
  assert.equal(result.status, status, method + ' ' + path)
  return result.body
}
const currentCookie = async browser => {
  const { cookies } = await browser.send('Network.getCookies', { urls: [profiles.get(browser) + '/'] })
  const value = cookies.find(row => row.name === 'SESSION')?.value
  assert(isRunId(value), 'expected an isolated fixture session cookie')
  return value
}
const statusOf = async (browser, cookie) => withV22Connection(browser.evidence, 'backend', async send => {
  const response = await send(session, { headers: { Cookie: 'SESSION=' + cookie } })
  for await (const _ of response) { /* Discard body. */ }
  return response.statusCode
})
const loginDevice = async browser => {
  const list = await api(browser, 'GET', devices, 200)
  assert.equal(list.devices.filter(row => row.current).length, 1)
  assert(list.devices[0]?.current && list.devices[0].deviceId === list.currentDeviceId)
  return list
}
const localDevice = browser => browser.evaluate(`(async () => {
  if (!(await indexedDB.databases()).some(db => db.name === 'overload.workout.v1')) return null
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open('overload.workout.v1')
    open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error)
  })
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('meta').objectStore('meta').get('editorDeviceId')
      request.onsuccess = () => resolve(request.result ?? null); request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
})()`)
const frozenWorkout = (browser, workoutId) => browser.evaluate(`(async () => {
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open('overload.workout.v1')
    open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error)
  })
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('localWorkouts').objectStore('localWorkouts').getAll()
      request.onsuccess = () => resolve(request.result.find(row => row.sessionId === ${JSON.stringify(workoutId)})?.pendingSnapshot?.requestJson ?? null)
      request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
})()`)
const replaceFixtureWorkout = (browser, workout, expectedPending) => browser.evaluate(`(async () => {
  const next = ${JSON.stringify(workout)}
  const expected = ${JSON.stringify(expectedPending)}
  const key = [next.userId, next.dataGeneration, next.sessionId, next.editorDeviceId, next.writerEpoch]
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open('overload.workout.v1')
    open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error)
  })
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('localWorkouts', 'readwrite')
      const store = transaction.objectStore('localWorkouts')
      const read = store.get(key)
      let previous
      transaction.oncomplete = () => resolve(previous)
      transaction.onabort = () => reject(Error('The isolated fixture workout changed'))
      read.onsuccess = () => {
        previous = read.result
        if (!previous || (previous.pendingSnapshot?.requestJson ?? null) !== expected) transaction.abort()
        else store.put(next)
      }
    })
  } finally { db.close() }
})()`)
const advanceFixtureCooldown = async browser => {
  // Move only the isolated server clock across OTP issuance windows.
  for (let i = 0; i < 2; i++) await browser.control('expire-email-proof', {})
}
async function login(browser, { browserUi = true, first = false, address = email } = {}) {
  if (!first) await advanceFixtureCooldown(browser)
  if (!browserUi) {
    const type = '/reauth/email'
    const { challengeId } = await api(browser, 'POST', auth + type + '/request', 202, {})
    const { code } = await browser.control('otp', { issuanceId: challengeId })
    await api(browser, 'POST', auth + type + '/verify', 204, { challengeId, code })
    return
  }
  await waitFor(() => browser.evaluate('!!document.querySelector("#auth-email:enabled")'), 'email login form')
  await browser.input('#auth-email', address)
  const marker = browser.requests.length
  await browser.click('이메일로 계속하기')
  await waitFor(() => browser.requests.slice(marker).some(row => row.path === auth + '/email-otp/request' && row.status === 202), 'OTP issued')
  const { challengeId } = await browser.responseForLast(auth + '/email-otp/request')
  const { code } = await browser.control('otp', { issuanceId: challengeId })
  await browser.input('#auth-code', code)
  await browser.click('인증하기')
  await waitFor(() => browser.evaluate('!!document.querySelector(".workout-online")'), 'authenticated workspace')
}
async function counts(browser, owner, live, unique, physical = live) {
  assert(isRunId(owner))
  const { containerId, database } = browser.evidence
  const label = await runDocker('docker', ['container', 'inspect', containerId, '--format', '{{index .Config.Labels "com.overload.verification.run"}}'], { windowsHide: true })
  assert.equal(label.stdout.trim(), run)
  const result = await runDocker('docker', [
    'exec', containerId, 'psql', '-U', 'overload_test', '-d', database, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', `
    BEGIN READ ONLY;
    WITH rows AS (
      SELECT s.expiry_time > extract(epoch FROM now()) * 1000 AS live, d.device_id, d.login_started_at, s.expiry_time
      FROM spring_session s LEFT JOIN auth_device_sessions d
        ON d.spring_session_primary_id=s.primary_id AND d.user_id='${owner}'::uuid
      WHERE s.principal_name='${owner}'
    )
    SELECT json_build_object('physical', count(*), 'live', count(*) FILTER (WHERE live),
      'memberships', count(device_id), 'unique', count(DISTINCT device_id) FILTER (WHERE live),
      'loginStart', min(login_started_at), 'jdbcExpiry', max(expiry_time)) FROM rows;
    ROLLBACK;`
  ], { windowsHide: true })
  const actual = JSON.parse(result.stdout)
  assert.deepEqual([actual.physical, actual.live, actual.memberships, actual.unique], [physical, live, physical, unique])
  return actual
}
const assertListed = async (browser, size, here) => {
  const result = await loginDevice(browser)
  assert.equal(result.devices.length, size)
  if (here) assert(result.currentDeviceId === here, 'current login device changed')
  return result
}
const authenticated = browser => waitFor(async () => {
  try { return await browser.evaluate('!!document.querySelector(".workout-online")') }
  catch (error) {
    if (/not attached to an active page|execution context was destroyed/i.test(error.message)) return false
    throw error
  }
}, 'authenticated workspace')
async function deviceScreen(browser, matches = () => true, fromHome = false) {
  if (fromHome) {
    await browser.click('설정', 'nav')
    await browser.click('내 계정', 'section[aria-label="설정"]:not([hidden])')
  } else {
    await browser.send('Page.navigate', { url: profiles.get(browser) + '/account' })
  }
  await browser.click('로그인된 기기 관리')
  return waitFor(async () => {
    const result = await browser.evaluate(`(() => {
      const page = document.querySelector('section[aria-label="로그인된 기기"]')
      if (!page || page.getAttribute('aria-busy') === 'true') return null
      const button = [...page.querySelectorAll('button')].find(item => item.textContent.trim() === '다른 기기 모두 로그아웃')
      return { current: !!page.querySelector('[aria-label="현재 로그인한 기기"]'), text: page.innerText, othersDisabled: button?.disabled }
    })()`)
    return result && matches(result) ? result : null
  }, 'login device screen')
}
async function logOutListedDevice(browser, card) {
  const cookie = await currentCookie(browser)
  await browser.click('이 기기 로그아웃', card)
  await browser.click('로그아웃', 'dialog[open]')
  await waitFor(async () => await statusOf(browser, cookie) === 401, 'listed device logout confirmed')
}
const logOut = async browser => {
  const original = await currentCookie(browser)
  await logoutReviewBrowser(browser)
  assert.equal(await statusOf(browser, original), 401, 'former session cannot authenticate')
  await api(browser, 'GET', devices, 401)
}
const waitWorker = (browser, id) => waitFor(() => browser.evaluate(`new Promise(resolve => {
  const worker = navigator.serviceWorker.controller
  if (!worker) { resolve(false); return }
  const channel = new MessageChannel()
  const timer = setTimeout(() => { channel.port1.close(); resolve(false) }, 600)
  channel.port1.onmessage = e => {
    clearTimeout(timer); channel.port1.close(); resolve(e.data?.id === ${JSON.stringify(id)})
  }
  worker.postMessage({ type: 'GET_RELEASE' }, [channel.port2])
})`), 'active release worker')

const started = Date.now()
let a, b, shared, owner, originalDevice
try {
  a = await launch(port, previousRelease ?? currentRelease)
  await login(a, { first: true })
  owner = (await api(a, 'GET', session, 200)).userId
  originalDevice = (await assertListed(a, 1)).currentDeviceId
  assert(await localDevice(a) === originalDevice)
  await counts(a, owner, 1, 1)
  console.log('PASS first Chrome login: one server session and matching membership/device')
  if (r01) {
    const noWorkout = await deviceScreen(a, view => view.current)
    assert(noWorkout.current)
    assert.doesNotMatch(noWorkout.text, /이 기기에서 운동 진행 중|현재 운동은 읽기 전용/)
    await a.send('Page.navigate', { url: origin(port) + '/' })
    await authenticated(a)
  }

  if (previousRelease) {
    const oldRelease = JSON.parse(await readFile(resolve(previousRelease, 'release.json'), 'utf8'))
    const newRelease = JSON.parse(await readFile(resolve(currentRelease, 'release.json'), 'utf8'))
    assert.notEqual(oldRelease.id, newRelease.id)
    await a.evaluate('navigator.serviceWorker.ready.then(() => true)')
    await a.send('Page.reload')
    await waitWorker(a, oldRelease.id)
    const original = await currentCookie(a)
    await a.serveRelease(currentRelease)
    await a.evaluate('navigator.serviceWorker.getRegistration().then(r => r.update()).then(() => true)')
    await waitFor(() => a.evaluate('navigator.serviceWorker.getRegistration().then(r => !!r.waiting)'), 'new waiting worker')
    await a.restartBrowser()
    await waitWorker(a, newRelease.id)
    await authenticated(a)
    await counts(a, owner, 1, 1)
    await assertListed(a, 1, originalDevice)
    assert(await currentCookie(a) === original && await localDevice(a) === originalDevice)
    console.log('PASS archived PWA worker update ' + oldRelease.version + ' → ' + newRelease.version + ': same session and device')
  }

  const repeatedLogins = r01 ? 0 : 10
  for (let i = 0; i < repeatedLogins; i++) {
    await logOut(a)
    await counts(a, owner, 0, 0)
    await a.send('Page.reload')
    await login(a)
    await counts(a, owner, 1, 1)
    await assertListed(a, 1, originalDevice)
    assert(await localDevice(a) === originalDevice)
  }
  if (repeatedLogins) console.log('PASS ten same-profile logout and login cycles: 1 → 0 → 1 each time; same device')

  const beforeLogin = await counts(a, owner, 1, 1)
  let formerCookie = await currentCookie(a)
  const duplicateLogin = await api(a, 'POST', auth + '/email-otp/request', 409, { email })
  assert.equal(duplicateLogin.code, 'LOGOUT_REQUIRED')
  const afterLogin = await counts(a, owner, 1, 1)
  assert.equal(afterLogin.loginStart, beforeLogin.loginStart)
  assert(await currentCookie(a) === formerCookie)
  assert.equal(await statusOf(a, formerCookie), 200)
  await assertListed(a, 1, originalDevice)
  console.log('PASS active-cookie full login is rejected with LOGOUT_REQUIRED: original session remains valid, no new session')

  const unchanged = await currentCookie(a)
  const refreshes = r01 ? 1 : 3
  for (let i = 0; i < refreshes; i++) {
    await a.send('Page.reload')
    await authenticated(a)
    assert(await currentCookie(a) === unchanged && await localDevice(a) === originalDevice)
  }
  const firstTab = await a.openSecondTab()
  await authenticated(a)
  await assertListed(a, 1, originalDevice)
  assert(await currentCookie(a) === unchanged && await localDevice(a) === originalDevice)
  await a.closeTabAndSelect(firstTab)
  await a.restartBrowser()
  await authenticated(a)
  assert(await currentCookie(a) === unchanged && await localDevice(a) === originalDevice)
  await counts(a, owner, 1, 1)
  console.log('PASS refresh ×' + refreshes + ', a second tab and same-profile Chrome restart: same session and device')

  const rotations = r01 ? 1 : 3
  for (let i = 1; i <= rotations; i++) {
    formerCookie = await currentCookie(a)
    await login(a, { browserUi: false })
    assert(await currentCookie(a) !== formerCookie)
    assert.equal(await statusOf(a, formerCookie), 401)
    await assertListed(a, 1, originalDevice)
    const rotated = await counts(a, owner, 1, 1)
    assert.equal(rotated.loginStart, afterLogin.loginStart)
    // JDBC timestamps use wall time. The fixture advances the policy clock by 1202 s for each issuance.
    assert(Math.abs(rotated.jdbcExpiry + i * 1202000 - afterLogin.jdbcExpiry) < 2500, '90-day deadline drifted across rotation')
  }
  await a.send('Page.reload')
  await authenticated(a)
  console.log('PASS reauthentication ×' + rotations + ': replaced cookie, unchanged device and original deadline')

  await a.setOffline(true)
  b = await launch(port)
  await login(b)
  const otherDevice = (await assertListed(b, 2)).currentDeviceId
  assert(otherDevice !== originalDevice)
  await counts(b, owner, 2, 2)
  await logOut(b)
  await counts(b, owner, 1, 1)
  await b.send('Page.reload')
  await login(b)
  await assertListed(b, 2, otherDevice)
  await counts(b, owner, 2, 2)
  // Failure uses the same finally/close path as a failed scenario.
  await assert.rejects(async () => {
    try { await waitFor(() => false, 'intentional verification timeout', 100) }
    finally { assert.equal(await close(b), 'verified-logout') }
  }, /intentional verification timeout/)
  await counts(a, owner, 1, 1)
  b = null
  await a.setOffline(false)
  await assertListed(a, 1, originalDevice)
  console.log('PASS independent same-origin profile, target-only logout, login and failure-finally cleanup: 1 → 2 → 1 → 2 → 1')

  b = await launch(port + 1)
  await login(b)
  const observer = await assertListed(b, 2)
  const removeCookie = browser => browser.send('Network.deleteCookies', { name: 'SESSION', url: profiles.get(browser) + '/' })
  const clearIndexedDb = browser => browser.send('Storage.clearDataForOrigin', { origin: profiles.get(browser), storageTypes: 'indexeddb' })
  const revokeFromObserver = async (deviceId, sessionsToRevoke) => {
    const outcome = await api(b, 'POST', devices + '/logout', 200, { scope: 'DEVICE', deviceId })
    assert.deepEqual([outcome.revokedDeviceCount, outcome.revokedSessionCount, outcome.currentSessionRevoked], [1, sessionsToRevoke, false])
  }

  formerCookie = await currentCookie(a)
  await removeCookie(a)
  await a.send('Page.reload')
  await login(a)
  const secondCookie = await currentCookie(a)
  assert(secondCookie !== formerCookie && await localDevice(a) === originalDevice)
  await assertListed(a, 2, originalDevice)
  await counts(a, owner, 3, 2)
  assert.equal(await statusOf(a, formerCookie), 200)
  const others = await api(a, 'POST', devices + '/logout', 200, { scope: 'OTHERS' })
  assert.deepEqual([others.revokedSessionCount, others.currentSessionRevoked], [1, false])
  assert.equal(await statusOf(a, formerCookie), 200, 'OTHERS keeps both sessions under the current UUID')
  await counts(a, owner, 2, 1)
  await b.send('Page.reload')
  await login(b)
  await assertListed(b, 2, observer.currentDeviceId)
  await revokeFromObserver(originalDevice, 2)
  assert.equal(await statusOf(a, formerCookie), 401)
  assert.equal(await statusOf(a, secondCookie), 401)
  await counts(b, owner, 1, 1)
  console.log('PASS cookie-only loss: same UUID, two valid sessions grouped; OTHERS kept both and DEVICE revoked both')

  await a.send('Page.reload')
  await login(a)
  await assertListed(a, 2, originalDevice)
  formerCookie = await currentCookie(a)
  await removeCookie(a)
  await clearIndexedDb(a)
  await a.send('Page.reload')
  await login(a)
  const replacement = (await assertListed(a, 3)).currentDeviceId
  assert(replacement !== originalDevice && await localDevice(a) === replacement)
  await counts(a, owner, 3, 3)
  assert.equal(await statusOf(a, formerCookie), 200)
  await revokeFromObserver(originalDevice, 1)
  assert.equal(await statusOf(a, formerCookie), 401)
  console.log('PASS cookie and IndexedDB loss: new UUID and valid separate old environment until explicit revocation')

  const generation = (await api(a, 'GET', '/api/v1/routines', 200)).dataGeneration
  const routineId = crypto.randomUUID()
  await api(a, 'POST', '/api/v1/routines', 201, {
    id: routineId, name: 'WORK 08 session fixture', dataGeneration: generation,
    weightPlacements: [{ id: crypto.randomUUID(), standardExerciseId: a.evidence.catalog.weightExerciseId,
      manufacturerId: null, loadType: 'PLATE', setCount: 2, minReps: 4, maxReps: 5, initialWeightKg: '40' }],
    cardioPlacements: [],
  })
  const date = new Date()
  const workout = await api(a, 'POST', '/api/v1/workout-sessions', 201, {
    id: crypto.randomUUID(), routineId, dataGeneration: generation, editorDeviceId: replacement,
    startedAt: date.toISOString(), workoutDate: date.toISOString().slice(0, 10), startedTimeZone: 'UTC',
  })
  formerCookie = await currentCookie(a)
  if (r01) {
    shared = await launch(port + 2)
    await shared.send('Storage.setCookies', { cookies: [
      { name: 'SESSION', value: formerCookie, url: origin(port + 2) + '/', httpOnly: true },
    ] })
    await shared.send('Page.navigate', { url: origin(port + 2) + '/' })
    await authenticated(shared)
    await shared.click('운동 이어가기', '[aria-label="홈"]')
    await waitFor(() => shared.evaluate('document.querySelector(\'[aria-label="운동 세션 상태"]\')?.innerText.includes("읽기 전용")'), 'shared cookie needs handoff')
    assert(await localDevice(shared) !== replacement)
    const sharedView = await deviceScreen(shared, view => view.text.includes('현재 운동은 읽기 전용'))
    assert(!sharedView.current && sharedView.othersDisabled)
    assert.match(sharedView.text, /현재 기기를 확인할 수 없습니다/)
    assert.match(sharedView.text, /현재 운동은 읽기 전용/)
    assert((await api(shared, 'GET', '/api/v1/workout-sessions/active', 200)).session.writerEpoch === workout.writerEpoch)
    await assertListed(shared, 2, replacement)
    assert.equal(await close(shared), 'no-login')
    shared = null
    assert.equal(await statusOf(a, formerCookie), 200)
    console.log('PASS copied cookie in independent storage: read-only UI, unchanged server membership and epoch')
  }
  await clearIndexedDb(a)
  await a.send('Page.reload')
  await authenticated(a)
  if (r01) {
    const before = await deviceScreen(a, view => view.text.includes('현재 운동은 읽기 전용'), true)
    assert(!before.current && before.othersDisabled)
    assert.match(before.text, /현재 기기를 확인할 수 없습니다/)
    assert.match(before.text, /현재 운동은 읽기 전용/)
    await a.send('Page.navigate', { url: origin(port) + '/' })
  }
  await a.click('운동 이어가기', '[aria-label="홈"]')
  const handoff = '[aria-label="운동 세션 상태"]'
  await waitFor(() => a.evaluate(`document.querySelector('${handoff}')?.innerText.includes('읽기 전용')`), 'read-only workout after local device loss')
  const newLocal = await localDevice(a)
  assert(isRunId(newLocal) && newLocal !== replacement && await currentCookie(a) === formerCookie)
  const beforeTakeover = (await api(a, 'GET', '/api/v1/workout-sessions/active', 200)).session
  assert(beforeTakeover.editorDeviceId === replacement && beforeTakeover.writerEpoch === workout.writerEpoch)
  await assertListed(a, 2, replacement)
  await a.click('이 기기로 운동 가져오기', handoff)
  await waitFor(() => a.evaluate('!!document.querySelector("[data-workout-frame]")'), 'explicit takeover succeeded')
  const taken = (await api(a, 'GET', '/api/v1/workout-sessions/active', 200)).session
  assert(taken.editorDeviceId === newLocal && BigInt(taken.writerEpoch) === BigInt(workout.writerEpoch) + 1n)
  const stale = await api(a, 'POST', '/api/v1/workout-sessions/' + workout.id + '/takeover', 409, {
    dataGeneration: generation, editorDeviceId: replacement, expectedWriterEpoch: workout.writerEpoch,
  })
  assert.equal(stale.code, 'EDITOR_OWNERSHIP_LOST')
  const listed = await assertListed(a, 2, replacement)
  assert(!listed.devices.some(device => device.deviceId === newLocal), 'workout editor is missing from login devices')
  await counts(a, owner, 2, 2)
  if (r01) {
    const after = await deviceScreen(a, view => view.text.includes('이 기기에서 운동 진행 중'))
    assert(!after.current && after.othersDisabled)
    assert.match(after.text, /현재 기기를 확인할 수 없습니다/)
    assert.match(after.text, /이 기기에서 운동 진행 중/)
    assert.doesNotMatch(after.text, /현재 운동은 읽기 전용/)
    // Fixture a completed local set through the existing workout model and exact snapshot serializer.
    // The account screen stays open, so an editor cannot concurrently write this disposable document.
    const now = Date.now()
    const pendingWorkout = applyLocalChange(createLocalWorkout(taken), local => {
      completeWarmup(local, now)
      const exercise = local.currentExerciseId
      startExercise(local, exercise, now)
      editDraft(local, exercise, 1, { reps: '4', weight: '40' })
      completeSet(local, exercise, 1, now)
    })
    sealSnapshot(pendingWorkout)
    const pending = pendingWorkout.pendingSnapshot.requestJson
    const originalWorkout = await replaceFixtureWorkout(a, pendingWorkout, null)
    const currentLoginRow = 'section[aria-label="로그인된 기기"] [class*="deviceList"] > :first-child'
    await a.click('이 기기 로그아웃', currentLoginRow)
    await waitFor(() => a.evaluate(`(() => {
      const dialog = document.querySelector('dialog[open]')
      return dialog?.innerText.includes('이 기기의 모든 로그인 세션에서 로그아웃해요')
        && dialog.innerText.includes('로컬 유지 후 로그아웃')
    })()`), 'matching live login still protects pending workout')
    await a.click('취소', 'dialog[open]')
    assert(await frozenWorkout(a, workout.id) === pending)
    assert.equal((await api(a, 'GET', '/api/v1/workout-sessions/active', 200)).session.snapshot.state.performedSets.length, 0)
    assert.equal(await statusOf(a, formerCookie), 200)
    console.log('PASS scoped logout warning and cancellation retain the pending workout bytes and session')
    // Undo only the injected synthetic document, then exercise the normal protected logout.
    await replaceFixtureWorkout(a, originalWorkout, pending)
    await logOutListedDevice(a, currentLoginRow)
    await counts(a, owner, 1, 1)
    await a.send('Page.reload')
    await login(a)
    await assertListed(a, 2, newLocal)
    assert(!(await loginDevice(a)).devices.some(device => device.deviceId === replacement))
    const reconnected = await deviceScreen(a, view => view.current && view.text.includes('이 기기에서 운동 진행 중'))
    assert(reconnected.current)
    assert.match(reconnected.text, /이 기기에서 운동 진행 중/)
    assert.equal((await api(a, 'GET', '/api/v1/workout-sessions/active', 200)).session.writerEpoch, taken.writerEpoch)
    console.log('PASS protected logout and fresh login link the same local UUID to the login list without changing the editor epoch')
  }
  console.log('PASS IndexedDB-only loss: read-only then explicit takeover, epoch +1; login list still uses the original membership')

  if (r01) {
    await logOutListedDevice(a, '[aria-label="현재 로그인한 기기"]')
  } else {
    const oldProfile = a.profile
    await a.send('Browser.close').catch(() => {})
    await assert.rejects(close(a), /profile preserved/)
    const ownedProfile = relative(resolve('logs/pwa-profiles'), oldProfile)
    assert(!isAbsolute(ownedProfile) && /^browser-profile-[a-f0-9]+$/.test(ownedProfile))
    // Reproduce the retired behavior only after the audited driver has closed this disposable profile.
    await rm(oldProfile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    assert.equal(await statusOf(b, formerCookie), 200)
    await counts(b, owner, 2, 2)
    a = await launch(port)
    await login(a)
    const newProfileDevice = (await assertListed(a, 3)).currentDeviceId
    assert(newProfileDevice !== replacement)
    await counts(a, owner, 3, 3)
    await revokeFromObserver(replacement, 1)
    assert.equal(await statusOf(b, formerCookie), 401)
    await counts(b, owner, 2, 2)
    console.log('PASS legacy profile discard reproduced: session survives and next profile adds one; exact remote cleanup confirmed')
  }
  assert.equal(await close(a), r01 ? 'verified-inactive' : 'verified-logout')
  await counts(b, owner, 1, 1)
  if (r01) {
    await login(b, { browserUi: false })
    const reset = await api(b, 'POST', '/api/v1/account/workout-reset', 200, { expectedDataGeneration: generation })
    assert(BigInt(reset.dataGeneration) === BigInt(generation) + 1n)
    await b.send('Page.navigate', { url: origin(port + 1) + '/' })
    await authenticated(b)
    const active = await api(b, 'GET', '/api/v1/workout-sessions/active', 200)
    assert.equal(active.session, null)
    assert.equal(active.dataGeneration, reset.dataGeneration)
    const view = await deviceScreen(b, result => result.current)
    assert.doesNotMatch(view.text, /이 기기에서 운동 진행 중|현재 운동은 읽기 전용/)
    await b.send('Page.navigate', { url: origin(port + 1) + '/' })
    await authenticated(b)
    await logOut(b)
    await b.send('Page.reload')
    await login(b, { first: true, address: 'work08-boundary-' + crypto.randomUUID() + '@example.invalid' })
    const nextOwner = (await api(b, 'GET', session, 200)).userId
    assert(nextOwner !== owner)
    const nextView = await deviceScreen(b, result => result.current)
    assert.doesNotMatch(nextView.text, /이 기기에서 운동 진행 중|현재 운동은 읽기 전용/)
    await b.send('Page.navigate', { url: origin(port + 1) + '/' })
    await authenticated(b)
    assert.equal(await close(b), 'verified-logout')
    await counts(b, nextOwner, 0, 0)
    console.log('PASS data-generation reset and account change do not carry former workout ownership into device status')
  } else {
    assert.equal(await close(b), 'verified-logout')
  }
  await counts(b, owner, 0, 0)
  console.log('PASS all audit sessions and memberships removed using normal or device-specific logout')
} finally {
  const final = await Promise.allSettled([...profiles.keys()].map(close))
  for (const result of final) if (result.status === 'rejected') console.error(result.reason.message)
  console.log('WORK 08 elapsed: ' + ((Date.now() - started) / 1000).toFixed(1) + ' s')
  if (final.some(result => result.status === 'rejected')) process.exitCode = 1
}
