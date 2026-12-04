import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { launchV22Browser, waitFor } from './v22-browser.mjs'

const [run, port = '3094'] = process.argv.slice(2)
const app = '/api/v1/auth'
const devices = app + '/devices'
const contact = app + '/reauth/email/contact'
const email = 'm02-devices-' + crypto.randomUUID() + '@example.invalid'
const screen = '[aria-label="운동 세션 상태"]'
const account = '[aria-label="계정 설정"]'
const devicePage = '[aria-label="로그인된 기기"]'
const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const visible = (driver, css) => driver.evaluate('!!document.querySelector(' + JSON.stringify(css) + ')')
const contains = (driver, value, scope = 'body') => driver.evaluate('document.querySelector(' + JSON.stringify(scope) + ')?.innerText.includes(' + JSON.stringify(value) + ')')
const check = async (driver, method, path, status, body) => {
  const response = await driver.api(method, path, body)
  assert.equal(response.status, status, path)
  return response.body
}
const tapAccount = async driver => {
  await driver.click('설정', 'nav')
  await waitFor(() => driver.evaluate(`(() => {
    const row = [...document.querySelectorAll('button')].find(b => b.querySelector('strong')?.textContent === '내 계정' && b.getClientRects().length && !b.disabled)
    if (!row) return false
    row.click()
    return true
  })()`), 'account navigation')
  await waitFor(() => visible(driver, '#account-email-proof'), 'account data')
}
const shot = async (driver, name) => {
  await waitFor(() => driver.evaluate('document.getElementById("root")?.inert === false'), 'startup splash dismissed')
  await driver.evaluate('scrollTo(0,0)')
  const { data } = await driver.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  await writeFile('logs/m02-m03/after-' + name + '.png', Buffer.from(data, 'base64'))
}
async function requestCode(driver, path, button, input, submit) {
  const mark = driver.requests.length
  await driver.click(button)
  await waitFor(() => driver.requests.slice(mark).some(row => row.path === path && row.status === 202), 'OTP accepted')
  const challenge = await driver.responseForLast(path)
  await waitFor(() => visible(driver, input + ':enabled'), 'OTP form ready')
  await driver.input(input, (await driver.control('otp', { issuanceId: challenge.challengeId })).code)
  await driver.click(submit)
}
async function login(driver) {
  await waitFor(() => visible(driver, '#auth-email'), 'login UI')
  await driver.input('#auth-email', email)
  await requestCode(driver, app + '/email-otp/request', '이메일로 계속하기', '#auth-code', '인증하기')
  await waitFor(() => visible(driver, '.workout-online'), 'authenticated app')
}
async function openHandoff(driver) {
  await driver.click('홈', 'nav')
  await driver.click('운동 이어가기', '[aria-label="홈"]')
  await waitFor(() => visible(driver, screen), 'handoff')
}
async function currentEnvironment(driver, environment) {
  return waitFor(async () => (await check(driver, 'GET', devices, 200)).devices.find(row => row.current)?.executionEnvironment === environment,
    'persisted ' + environment)
}
const a = await launchV22Browser(run, '.', { frontendPort: Number(port), shortProfile: true })
let b
try {
  await mkdir('logs/m02-m03', { recursive: true })
  await a.send('Network.setUserAgentOverride', { userAgent: phone })
  await login(a)
  const issuedAt = Date.now()
  await currentEnvironment(a, 'BROWSER')
  const initial = (await check(a, 'GET', devices, 200)).devices[0]
  assert.deepEqual([initial.os, initial.browser, initial.deviceType], ['iOS', 'Safari', 'MOBILE'])
  await tapAccount(a)
  assert(!await contains(a, '계정 정보 새로 확인', account))
  const mark = a.requests.length
  await a.click('연결 상태 확인', account)
  await waitFor(() => a.requests.slice(mark).some(row => row.path === contact && row.status === 200), 'read-only status')
  assert(!a.requests.slice(mark).some(row => row.method === 'POST'))
  await requestCode(a, app + '/reauth/email/request', '이메일로 재인증', '#account-code', '코드 확인')
  await waitFor(() => contains(a, '최근 확인됨', account), 'server-backed OTP displayed')
  const afterOtp = (await check(a, 'GET', contact, 200)).emailProof
  assert(afterOtp.valid && afterOtp.verifiedAt && afterOtp.expiresAt)
  await a.send('Page.reload')
  await waitFor(() => contains(a, '최근 확인됨', account), 'server-backed proof restored on reload')
  const reread = (await check(a, 'GET', contact, 200)).emailProof
  assert.equal(reread.verifiedAt, afterOtp.verifiedAt)
  assert.equal(reread.expiresAt, afterOtp.expiresAt)
  await a.evaluate('window.originalNow = Date.now; Date.now = () => window.originalNow() + 600001')
  await waitFor(() => contains(a, '이메일 재인증이 만료됐어요.', account), 'countdown expiry')
  await a.evaluate('Date.now = window.originalNow')
  const date = new Date()
  const generation = (await check(a, 'GET', '/api/v1/routines', 200)).dataGeneration
  const routineId = crypto.randomUUID()
  await check(a, 'POST', '/api/v1/routines', 201, {
    id: routineId, name: 'M02 device handoff', dataGeneration: generation,
    weightPlacements: [{ id: crypto.randomUUID(), standardExerciseId: a.evidence.catalog.weightExerciseId,
      manufacturerId: null, loadType: 'PLATE', setCount: 2, minReps: 4, maxReps: 5, initialWeightKg: '40' }],
    cardioPlacements: [],
  })
  const exercise = await check(a, 'POST', '/api/v1/workout-sessions', 201, {
    id: crypto.randomUUID(), dataGeneration: generation, routineId,
    editorDeviceId: initial.deviceId, startedAt: date.toISOString(), workoutDate: date.toISOString().slice(0, 10), startedTimeZone: 'UTC',
  })
  console.log('PASS OTP readback, reload, expiry display, and read-only EMAIL confirmation')
  b = await launchV22Browser(run, '.', { frontendPort: Number(port) + 1, shortProfile: true })
  await b.send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true })
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.fixtureStandalone = !location.pathname.includes('/link/')
    Object.defineProperty(navigator, 'standalone', { get: () => window.fixtureStandalone })
  ` })
  await b.send('Page.reload')
  await waitFor(() => Date.now() - issuedAt >= 61_000, 'normal same-address OTP cooldown', 75_000)
  await login(b)
  await currentEnvironment(b, 'STANDALONE')
  const list = await check(b, 'GET', devices, 200)
  const remote = list.devices.find(row => row.deviceId === initial.deviceId)
  assert.equal(list.devices.length, 2)
  assert.deepEqual([remote.os, remote.browser, remote.deviceType, remote.executionEnvironment], ['iOS', 'Safari', 'MOBILE', 'BROWSER'])
  assert.notEqual(list.currentDeviceId, initial.deviceId)
  const beforeReturn = b.requests.length
  await b.send('Page.navigate', { url: 'http://127.0.0.1:' + (Number(port) + 1) + '/account/link/failed' })
  await waitFor(() => visible(b, '#account-email-proof'), 'React on an OAuth return document')
  await waitFor(() => b.evaluate('document.getElementById("root")?.inert === false'), 'OAuth return loaded')
  await currentEnvironment(b, 'STANDALONE')
  assert(!b.requests.slice(beforeReturn).some(row => row.path === devices + '/current' && row.method === 'PATCH'))
  assert.notEqual((await check(b, 'GET', contact, 200)).emailProof.verifiedAt, afterOtp.verifiedAt)
  await b.send('Page.navigate', { url: 'http://127.0.0.1:' + (Number(port) + 1) + '/account' })
  await waitFor(() => visible(b, '#account-email-proof'), 'account re-entry')
  await b.evaluate('window.fixtureStandalone = false; document.dispatchEvent(new Event("visibilitychange"))')
  await currentEnvironment(b, 'BROWSER')
  await b.evaluate('window.fixtureStandalone = true; document.dispatchEvent(new Event("visibilitychange"))')
  await currentEnvironment(b, 'STANDALONE')
  await shot(b, 'account')
  await b.click('로그인된 기기 관리')
  await waitFor(() => contains(b, '현재 운동은 읽기 전용', devicePage), 'editing device matches live login membership')
  assert(await contains(b, '운동 진행 중', devicePage))
  assert(await contains(b, '일반 브라우저', devicePage))
  assert(await contains(b, '설치형 PWA', devicePage))
  const actionStyle = await b.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('button')]
    const read = label => {
      const button = buttons.find(item => item.textContent.trim() === label)
      const css = getComputedStyle(button)
      return [css.borderTopColor, css.borderTopWidth, button.getBoundingClientRect().height]
    }
    return ['다른 기기 모두 로그아웃', '모든 기기에서 로그아웃', '이 기기 로그아웃'].map(read)
  })()`)
  assert.equal(new Set(actionStyle.map(style => style[0])).size, 3)
  assert(actionStyle.every(style => style[1] === '1px' && style[2] === actionStyle[0][2]))
  await shot(b, 'devices')
  await openHandoff(b)
  await waitFor(() => contains(b, 'iOS', screen), 'editor operating system')
  const summary = await b.evaluate(`(() => {
    const current = document.querySelector('[data-current]'), previous = current?.parentElement.firstElementChild
    const row = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '루틴 상세 보기')
    return { current: current?.textContent, previous: previous?.textContent, selected: getComputedStyle(current).borderColor,
      normal: getComputedStyle(previous).borderColor, arrows: row.querySelectorAll('svg').length, font: getComputedStyle(row).fontSize,
      arrowRight: row.getBoundingClientRect().right - row.querySelector('svg').getBoundingClientRect().right }
  })()`)
  assert(summary.current.includes('읽기 전용') && summary.previous.includes('편집 권한 보유'))
  assert.notEqual(summary.selected, summary.normal)
  assert.equal(summary.arrows, 1)
  assert.equal(summary.font, '14px')
  assert(summary.arrowRight >= 0 && summary.arrowRight <= 20)
  await shot(b, 'handoff')
  await check(a, 'POST', app + '/logout', 204, {})
  await check(a, 'GET', devices, 401)
  await b.click('이전 화면으로', 'main')
  await openHandoff(b)
  await waitFor(() => contains(b, 'OS 미확인', screen), 'no membership after logout')
  await b.click('이전 화면으로', 'main')
  const blockedMark = b.requests.length
  await b.send('Network.setBlockedURLs', { urls: ['*/api/v1/auth/devices'] })
  await openHandoff(b)
  await waitFor(() => b.requests.slice(blockedMark).some(row => row.path === devices && row.canceled !== undefined), 'device request blocked')
  assert(await contains(b, '실행 환경 미확인', screen))
  await b.click('이 기기로 운동 가져오기', screen)
  await waitFor(() => visible(b, '[data-workout-frame]'), 'takeover still available when login device lookup fails')
  const current = (await check(b, 'GET', '/api/v1/workout-sessions/active', 200)).session
  assert.equal(current.editorDeviceId, list.currentDeviceId)
  assert.equal(BigInt(current.writerEpoch), BigInt(exercise.writerEpoch) + 1n)
  console.log('PASS device identity, OAuth return, remote editor UI, no membership fallback and handoff despite lookup failure')
} finally {
  try { if (b) await b.close() } finally { await a.close() }
}
