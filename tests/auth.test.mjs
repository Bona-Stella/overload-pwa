import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AuthApi, AuthError } from '../src/features/auth/api.ts'
import { AuthController, loginSummary, returnFlow } from '../src/features/auth/controller.ts'
import { WeeklyScheduleApi } from '../src/features/statistics/weekly-schedule.ts'

const USER = '10000000-1111-4222-8333-000000000001'
const CHALLENGE = '20000000-1111-4222-8333-000000000002'
const DEVICE = '70000000-1111-4222-8333-000000000005'
const EMAIL = 'athlete@example.test'
const csrf = { headerName: 'X-CSRF-TOKEN', token: 'test-csrf-only' }
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } })
const gate = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
function fake() {
  const calls = []
  let session = null
  let now = 1_800_000_000_000
  const api = {
    session: async () => { calls.push('session'); return session },
    refreshCsrf: async () => { calls.push('csrf') },
    requestOtp: async email => { calls.push(['request', email]); return { challengeId: CHALLENGE, localCode: false } },
    verifyOtp: async (...args) => { calls.push(['verify', ...args]); session = { userId: USER } },
    logout: async () => { calls.push('logout'); session = null },
  }
  const navigations = []
  const controller = new AuthController(api, () => now, path => navigations.push(path), undefined, undefined, async () => DEVICE)
  return { api, calls, controller, navigations, setSession: value => { session = value }, advance: ms => { now += ms } }
}

test('public DEMO uses one CSRF-protected login and confirms the server device without OTP', async () => {
  const h = fake()
  h.api.loginPublicDemo = async email => {
    h.calls.push(['demo', email])
    h.setSession({ userId: USER, tier: 'TEST', publicDemoDeviceId: DEVICE })
  }
  await h.controller.start()
  h.calls.length = 0
  await h.controller.requestOtp(' demo@OVERLOAD.TEST ')
  assert.deepEqual(h.calls, [['demo', 'demo@overload.test'], 'session', 'csrf'])
  assert.equal(h.controller.getSnapshot().status, 'authenticated')
  assert.equal(h.controller.getSnapshot().publicDemoDeviceId, DEVICE)
  assert.equal(h.controller.getSnapshot().challenge, null)

  const requests = []
  const api = new AuthApi(async (path, options) => {
    requests.push({ path, method: options.method, headers: options.headers, body: options.body })
    return path.endsWith('/csrf') ? json(csrf) : new Response(null, { status: 204 })
  })
  await api.loginPublicDemo('demo@overload.test')
  assert.deepEqual(requests.map(r => r.path), ['/api/v1/auth/csrf', '/api/v1/auth/public-demo/login'])
  assert.equal(requests[1].method, 'POST')
  assert.equal(requests[1].headers['X-CSRF-TOKEN'], csrf.token)
  assert.deepEqual(JSON.parse(requests[1].body), { email: 'demo@overload.test' })
})

test('DEMO expiration returns to welcome, never recovers a prior device and says when a trial workout is gone', async () => {
  for (const [running, notice] of [
    [false, '데모 이용 시간이 종료됐어요.'],
    [true, '데모 이용 시간이 종료됐어요. 진행 중이던 체험 운동은 저장되지 않아요.'],
  ]) {
    const h = fake()
    h.api.clearCsrf = () => {}
    h.setSession({ userId: USER, tier: 'TEST', publicDemoDeviceId: DEVICE, demoDeadline: 7200000 })
    await h.controller.start()
    h.controller.setDemoWorkout(running)
    await h.controller.checkDemo()
    assert.equal(h.controller.getSnapshot().demoDeadline, 7200000)
    assert.equal(h.calls.filter(call => call !== 'session' && call !== 'csrf').length, 0, 'a check only reads the session')
    h.setSession(null)
    await h.controller.checkDemo()
    const state = h.controller.getSnapshot()
    assert.deepEqual([state.status, state.anonymousEntry.screen, state.localWorkoutUserId, state.demoDeadline, state.notice],
      ['anonymous', 'welcome', null, undefined, notice])
  }
})

test('a DEMO check that fails at the time limit keeps the login until a later check gets an answer', async () => {
  const h = fake()
  h.api.clearCsrf = () => {}
  h.setSession({ userId: USER, tier: 'TEST', publicDemoDeviceId: DEVICE, demoDeadline: 7200000 })
  await h.controller.start()
  h.controller.setDemoWorkout(true)
  const answer = h.api.session
  for (const error of [new AuthError('SERVICE_UNAVAILABLE', 503), new AuthError('NETWORK')]) {
    h.api.session = async () => { throw error }
    await h.controller.checkDemo()
    const { status, demoDeadline, notice } = h.controller.getSnapshot()
    assert.deepEqual([status, demoDeadline, notice], ['authenticated', 7200000, ''])
  }
  h.api.session = answer
  h.setSession(null)
  await h.controller.checkDemo()
  assert.equal(h.controller.getSnapshot().notice, '데모 이용 시간이 종료됐어요. 진행 중이던 체험 운동은 저장되지 않아요.')
})

test('a DEMO answer that arrives late, out of order or after the login ended never opens the time limit again', async t => {
  const T = 1_800_000_000_000
  t.mock.timers.enable({ apis: ['Date'], now: T - 60_000 })
  const at = seconds => t.mock.timers.setTime(T + seconds * 1000)
  const reads = []
  // Set once a logout starts: its own checks get this answer at once.
  let session = null
  const demo = left => json({ userId: USER, publicDemo: true, deviceId: DEVICE, tier: 'TEST',
    checkedAt: new Date(T).toISOString(), expiresAt: new Date(T + left * 1000).toISOString() })
  const demoLogin = async () => {
    reads.length = 0
    session = null
    at(-60)
    const controller = new AuthController(new AuthApi((path, { method }) => {
      if (path.endsWith('/csrf')) return Promise.resolve(json(csrf))
      if (method === 'POST') { session = () => json({ code: 'AUTHENTICATION_REQUIRED' }, 401); return Promise.resolve(new Response(null, { status: 204 })) }
      if (session) return Promise.resolve(session())
      const read = gate()
      reads.push(read)
      return read.promise
    }), () => Date.now(), () => {}, () => {}, undefined, async () => DEVICE)
    const started = controller.start()
    await until(() => reads.length === 1)
    reads[0].resolve(demo(60))
    await started
    assert.equal(controller.getSnapshot().demoDeadline, T)
    return controller
  }
  const until = async done => { for (let i = 0; i < 50 && !done(); i++) await Promise.resolve(); assert.ok(done()) }
  const usable = controller => Date.now() < controller.getSnapshot().demoDeadline

  await t.test('one slow answer keeps the lock, and a read after the limit opens it', async () => {
    const controller = await demoLogin()
    at(-2)
    const slow = controller.checkDemo()
    at(1)
    reads[1].resolve(demo(2))
    await slow
    assert.equal(controller.getSnapshot().demoDeadline, T)
    assert.equal(usable(controller), false)
    const fresh = controller.checkDemo()
    reads[2].resolve(demo(240))
    await fresh
    assert.equal(controller.getSnapshot().demoDeadline, T + 241_000)
    assert.equal(usable(controller), true)
  })

  await t.test('checks at the same moment share one read, so no older answer is left behind', async () => {
    const controller = await demoLogin()
    at(-2)
    const checks = [controller.checkDemo(), controller.checkDemo(), controller.checkDemo()]
    assert.equal(reads.length, 2)
    at(1)
    reads[1].resolve(json({ code: 'UNAVAILABLE' }, 503))
    await Promise.all(checks)
    assert.equal(usable(controller), false)
    const next = controller.checkDemo()
    assert.equal(reads.length, 3, 'a finished check does not hold back the next one')
    reads[2].resolve(demo(240))
    await next
    assert.equal(usable(controller), true)
  })

  await t.test('an answer from before a renewed check does not replace the newer one', async () => {
    const controller = await demoLogin()
    at(-2)
    const older = controller.checkDemo()
    const renewed = controller.resume()
    await until(() => reads.length === 3)
    reads[2].resolve(demo(240))
    await renewed
    at(1)
    reads[1].resolve(demo(2))
    await older
    assert.equal(controller.getSnapshot().demoDeadline, T + 238_000)
  })

  await t.test('401 and logout end the login whatever answer is still on its way', async () => {
    const expired = await demoLogin()
    const check = expired.checkDemo()
    reads[1].resolve(json({ code: 'AUTHENTICATION_REQUIRED' }, 401))
    await check
    assert.deepEqual([expired.getSnapshot().status, expired.getSnapshot().demoDeadline], ['anonymous', undefined])

    const controller = await demoLogin()
    at(-2)
    const late = controller.checkDemo()
    session = () => demo(240)
    await controller.logout()
    assert.equal(controller.getSnapshot().status, 'anonymous')
    reads[1].resolve(demo(240))
    await late
    assert.deepEqual([controller.getSnapshot().status, controller.getSnapshot().demoDeadline], ['anonymous', undefined])
  })
})

test('a DEMO closed by the server ends on the welcome screen with its own reason, on reload and during use', async () => {
  const closed = () => new AuthError('PUBLIC_DEMO_UNAVAILABLE', 401)
  const reason = '예시 데이터가 새로 준비돼 데모가 종료됐어요.'
  for (const during of ['reload', 'check', 'request']) {
    const h = fake()
    h.api.clearCsrf = () => {}
    if (during !== 'reload') {
      h.setSession({ userId: USER, tier: 'TEST', publicDemoDeviceId: DEVICE, demoDeadline: 7200000 })
      await h.controller.start()
    }
    h.api.session = async () => { throw closed() }
    h.api.workoutRequest = async () => { throw closed() }
    if (during === 'reload') await h.controller.start()
    else if (during === 'check') await h.controller.checkDemo()
    else await assert.rejects(h.controller.workoutRequest(USER, '/api/v1/workout-sessions/active', 'GET', undefined, new AbortController().signal))
    const state = h.controller.getSnapshot()
    assert.deepEqual([state.status, state.anonymousEntry.screen, state.notice, state.issue], ['anonymous', 'welcome', reason, null], during)
  }
})

test('a member login that expired says so on the login screen', async () => {
  const h = fake()
  h.setSession({ userId: USER })
  await h.controller.start()
  h.setSession(null)
  await h.controller.restore()
  const state = h.controller.getSnapshot()
  assert.deepEqual([state.status, state.anonymousEntry.screen, state.notice], ['anonymous', 'login', '로그인이 만료됐어요. 다시 로그인해 주세요.'])
})

test('a DEMO PWA reload reuses only the server-confirmed device and displays the expiry notice after 401', async () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const values = new Map()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  } })
  try {
    const first = fake()
    const server = { userId: USER, tier: 'TEST', publicDemoDeviceId: DEVICE, demoDeadline: 7200000 }
    first.setSession(server)
    await first.controller.start()
    assert.deepEqual([...values.values()], ['true'])
    const reopened = fake()
    reopened.setSession(server)
    await reopened.controller.start()
    assert.equal(reopened.controller.getSnapshot().publicDemoDeviceId, DEVICE)
    assert.deepEqual(reopened.calls, ['session', 'csrf'])
    reopened.setSession(null)
    await reopened.controller.restore()
    assert.equal(reopened.controller.getSnapshot().status, 'anonymous')
    assert.equal(reopened.controller.getSnapshot().notice, '데모 이용 시간이 종료됐어요.')
    assert.equal(reopened.controller.getSnapshot().localWorkoutUserId, null)
    assert.equal(values.size, 0)
    first.setSession(server)
    await first.controller.restore()
    const coldExpired = fake()
    await coldExpired.controller.start()
    assert.equal(coldExpired.controller.getSnapshot().notice, '데모 이용 시간이 종료됐어요.')
  } finally {
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior)
    else delete globalThis.localStorage
  }
})

test('disabled public DEMO remains on the existing email screen without falling back to OTP', async () => {
  const h = fake()
  h.api.loginPublicDemo = async () => { throw new AuthError('PUBLIC_DEMO_UNAVAILABLE', 503) }
  await h.controller.start()
  await h.controller.requestOtp('demo@overload.test')
  assert.equal(h.controller.getSnapshot().status, 'anonymous')
  assert.equal(h.controller.getSnapshot().challenge, null)
  assert.equal(h.controller.getSnapshot().issue.code, 'PUBLIC_DEMO_UNAVAILABLE')
  await h.controller.requestOtp(EMAIL)
  assert.ok(h.calls.some(call => Array.isArray(call) && call[0] === 'request' && call[1] === EMAIL))
})

test('a limited public DEMO login keeps its own wait and leaves the email login available', async () => {
  const h = fake()
  h.api.loginPublicDemo = async () => { throw new AuthError('OTP_RATE_LIMITED', 429, 600) }
  await h.controller.start()
  await h.controller.loginPublicDemo()
  const { issue, resendAt, status } = h.controller.getSnapshot()
  assert.equal(status, 'anonymous')
  assert.ok(Math.abs(issue.limitedUntil - Date.now() - 600_000) < 5_000)
  assert.equal(resendAt, 0)
  await h.controller.requestOtp(EMAIL)
  assert.ok(h.calls.some(call => Array.isArray(call) && call[0] === 'request' && call[1] === EMAIL))
})

test('disabled developer email stays anonymous without showing an OTP challenge or retrying', async () => {
  const h = fake()
  h.api.requestOtp = async email => {
    h.calls.push(['request', email])
    throw new AuthError('EMAIL_LOGIN_UNAVAILABLE', 503)
  }
  await h.controller.start()
  h.calls.length = 0
  await h.controller.requestOtp('developer@overload.test')
  assert.deepEqual(h.calls, [['request', 'developer@overload.test']])
  assert.equal(h.controller.getSnapshot().status, 'anonymous')
  assert.equal(h.controller.getSnapshot().challenge, null)
  assert.equal(h.controller.getSnapshot().notice, '')
  assert.equal(h.controller.getSnapshot().issue.code, 'EMAIL_LOGIN_UNAVAILABLE')
})

test('settings account summary uses verified masked contact and linked methods without opening account settings', async () => {
  const { api, controller, setSession } = fake()
  setSession({ userId: USER, tier: 'FREE' })
  await controller.start()
  setSession({ userId: USER, tier: 'PLUS' })
  const signal = new AbortController().signal
  api.identities = async received => { assert.equal(received, signal); return [{id: CHALLENGE, provider: 'email'}] }
  api.contact = async received => { assert.equal(received, signal); return {status: 'VERIFIED', maskedEmail: 'a•••@e•••.test'} }
  api.devices = async () => ({ userId: USER, currentDeviceId: DEVICE, devices: [{ deviceId: DEVICE, current: true }] })
  assert.deepEqual(await controller.readSettingsAccount(USER, signal), {tier:'PLUS',email:'a•••@e•••.test',loginMethods:['email'],deviceCount:1})
  assert.equal(controller.getSnapshot().accountOpen, false)
  const stale = new AbortController()
  stale.abort()
  await assert.rejects(controller.readSettingsAccount(USER, stale.signal), {code:'SESSION_CHANGED'})
})

test('lost START, snapshot and FINISH responses leave a reachable account available for reconciliation', async () => {
  for (const [method, path] of [['POST', '/api/v1/workout-sessions'], ['PUT', `/api/v1/workout-sessions/${CHALLENGE}/snapshot`],
    ['POST', `/api/v1/workout-sessions/${CHALLENGE}/finish`]]) {
    const { api, controller, setSession } = fake()
    setSession({ userId: USER })
    await controller.start()
    let requests = 0
    api.workoutRequest = async () => { requests++; throw new AuthError('NETWORK') }
    await assert.rejects(controller.workoutRequest(USER, path, method, {}, new AbortController().signal), { code: 'NETWORK' })
    assert.equal(requests, 1)
    assert.equal(controller.getSnapshot().status, 'authenticated')
    assert.equal(controller.getSnapshot().userId, USER)
  }
})

test('a timed-out CSRF-protected recent lookup leaves a reachable account available', async () => {
  const { api, controller, setSession } = fake()
  setSession({ userId: USER })
  await controller.start()
  api.workoutRequest = async () => { throw new AuthError('TIMEOUT') }
  await assert.rejects(controller.workoutRequest(USER, '/api/v1/workout-sessions/recent-performance/lookup',
    'POST', { items: [] }, new AbortController().signal), { code: 'TIMEOUT' })
  assert.equal(controller.getSnapshot().status, 'authenticated')
})

test('recent lookup uses the session CSRF token and refreshes after a rejection', async () => {
  const requests = []
  let currentToken = 'first-token'
  const path = '/api/v1/workout-sessions/recent-performance/lookup'
  const api = new AuthApi(async (url, init) => {
    requests.push(url)
    if (url === '/api/v1/auth/session') return json({ userId: USER, tier: 'TEST' })
    if (url === '/api/v1/auth/csrf') return json({ ...csrf, token: currentToken })
    assert.equal(url, path)
    assert.equal(init.method, 'POST')
    assert.equal(init.credentials, 'include')
    return init.headers[csrf.headerName] === currentToken
      ? json({ userId: USER, dataGeneration: '0', items: [] }) : json({ code: 'CSRF_INVALID' }, 403)
  })
  const controller = new AuthController(api)
  await controller.start()
  requests.length = 0
  const lookup = () => controller.workoutRequest(USER, path, 'POST', { items: [] }, new AbortController().signal)
  assert.equal((await lookup()).status, 200)
  assert.deepEqual(requests, [path])
  requests.length = 0
  currentToken = 'rotated-token'
  assert.equal((await lookup()).status, 200)
  assert.deepEqual(requests, [path, '/api/v1/auth/session', '/api/v1/auth/csrf', '/api/v1/auth/session', path])
})

test('recent lookup rejects a different owner and denies local account access', async () => {
  const { api, controller, setSession, calls } = fake()
  setSession({ userId: USER, tier: 'TEST' })
  await controller.start()
  calls.length = 0
  api.workoutRequest = async () => ({ status: 200, data: { userId: DEVICE, dataGeneration: '0', items: [] } })
  await assert.rejects(controller.workoutRequest(USER, '/api/v1/workout-sessions/recent-cardio/lookup',
    'POST', { items: [] }, new AbortController().signal), { code: 'SESSION_CHANGED' })
  assert.equal(controller.getSnapshot().status, 'unavailable')
  assert.equal(controller.getSnapshot().localWorkoutUserId, null)
  assert.deepEqual(calls, [])
})

test('session 401 is anonymous with credentialed uncached fetch, not a fabricated local login', async () => {
  let options
  const api = new AuthApi(async (path, init) => { assert.equal(path, '/api/v1/auth/session'); options = init; return json({ code: 'AUTHENTICATION_REQUIRED' }, 401) })
  assert.equal(await api.session(), null)
  assert.equal(options.credentials, 'include'); assert.equal(options.cache, 'no-store'); assert.equal(options.redirect, 'error')
})
test('workout transport rejects retired personal routes and preserves current reads and CSRF-protected settings writes', async () => {
  const calls = [], signal = new AbortController().signal
  const api = new AuthApi(async (path, init) => { calls.push({ path, init }); return json(path.endsWith('/csrf') ? csrf : {}) })
  for (const path of ['/api/v1/exercises', '/api/v1/exercises/20000000-1111-4222-8333-000000000002', 'https://untrusted.test/api/v1/workout-settings']) {
    await assert.rejects(api.workoutRequest(path, 'GET', undefined, signal), { code: 'INVALID_REQUEST', status: 400 })
  }
  assert.equal(calls.length, 0)
  for (const path of ['/api/v1/workout-settings', '/api/v1/standard-exercises/search-data', '/api/v1/manufacturers']) {
    assert.equal((await api.workoutRequest(path, 'GET', undefined, signal)).status, 200)
    assert.equal(calls.at(-1).init.credentials, 'include'); assert.equal(calls.at(-1).init.cache, 'no-store')
  }
  const count = calls.length, body = { dataGeneration: '0', expectedVersion: '0', rest: [{ minReps: 1, maxReps: null, seconds: 17 }] }
  await assert.rejects(api.workoutRequest('/api/v1/workout-settings', 'PATCH', body, signal), { code: 'CSRF_INVALID', status: 403 })
  assert.equal(calls.length, count)
  await api.refreshCsrf()
  await api.workoutRequest('/api/v1/workout-settings', 'PATCH', body, signal)
  assert.equal(calls.at(-1).init.headers[csrf.headerName], csrf.token)
  assert.deepEqual(JSON.parse(calls.at(-1).init.body), body)
})

test('default browser fetch is called without binding AuthApi as its native receiver', async t => {
  t.mock.method(globalThis, 'fetch', function () { assert.ok(!(this instanceof AuthApi)); return Promise.resolve(json({ userId: USER, tier: 'FREE' })) })
  assert.equal((await new AuthApi().session()).userId, USER)
})
test('session validates UUID and distinguishes network/server/protocol errors from anonymous', async () => {
  for (const response of [json({ userId: 'untrusted' }), json({ code: 'UNAVAILABLE' }, 503), new Response('broken')]) {
    await assert.rejects(new AuthApi(async () => response).session(), AuthError)
  }
  await assert.rejects(new AuthApi(async () => { throw Error('private transport detail') }).session(), e => e.code === 'NETWORK' && !e.message.includes('private'))
  for (const tier of ['TEST', 'FREE', 'PLUS']) {
    assert.deepEqual(await new AuthApi(async () => json({ userId: USER, tier })).session(), { userId: USER, tier })
  }
  const checkedAt = new Date().toISOString()
  const session = { userId: USER, publicDemo: true, deviceId: DEVICE, tier: 'TEST', checkedAt,
    expiresAt: new Date(Date.parse(checkedAt) + 7200000).toISOString() }
  const demo = await new AuthApi(async () => json(session)).session()
  assert.equal(demo.publicDemoDeviceId, DEVICE)
  assert.ok(demo.demoDeadline >= Date.parse(checkedAt) + 7200000)
  await assert.rejects(new AuthApi(async () => json({ ...session, expiresAt: checkedAt })).session(), { code: 'RESPONSE_INVALID' })
  for (const tier of [undefined, 'ADMIN', 'plus', null]) {
    await assert.rejects(new AuthApi(async () => json({ userId: USER, tier })).session(), { code: 'RESPONSE_INVALID' })
  }
  await assert.rejects(new AuthApi(async () => json({ ...session, tier: 'PLUS' })).session(), { code: 'RESPONSE_INVALID' })
})
test('OTP calls use the server header name and clear old CSRF on 204 session rotation', async () => {
  let generation = 0
  const requests = []
  const api = new AuthApi(async (path, init) => {
    requests.push([path, init])
    if (path.endsWith('/csrf')) return json({ headerName: 'X-TEST-CSRF', token: `csrf-${++generation}` })
    assert.equal(init.headers['X-TEST-CSRF'], `csrf-${generation}`)
    if (path.endsWith('/request')) return json({ status: 'ACCEPTED', challengeId: CHALLENGE }, 202)
    return new Response(null, { status: 204 })
  })
  assert.deepEqual(await api.requestOtp(EMAIL), { challengeId: CHALLENGE, localCode: false })
  await api.verifyOtp(EMAIL, CHALLENGE, '123456', DEVICE)
  await api.logout()
  assert.equal(generation, 2)
  assert.deepEqual(JSON.parse(requests.find(([p]) => p.endsWith('/verify'))[1].body), { email: EMAIL, challengeId: CHALLENGE, code: '123456', deviceId: DEVICE })
})
test('403 CSRF_INVALID never retries a write and the next explicit call fetches a new token', async () => {
  const paths = []
  const api = new AuthApi(async path => { paths.push(path); return path.endsWith('/csrf') ? json(csrf) : json({ code: 'CSRF_INVALID' }, 403) })
  await assert.rejects(api.requestOtp(EMAIL), e => e.code === 'CSRF_INVALID')
  assert.equal(paths.filter(p => p.endsWith('/request')).length, 1)
  await assert.rejects(api.requestOtp(EMAIL), AuthError)
  assert.equal(paths.filter(p => p.endsWith('/csrf')).length, 2)
})
test('429 carries Retry-After and OTP_INVALID is not mistaken for a session endpoint 401', async () => {
  const api = new AuthApi(async path => path.endsWith('/csrf') ? json(csrf) : json({ code: 'OTP_RATE_LIMITED' }, 429, { 'Retry-After': '120' }))
  await assert.rejects(api.requestOtp(EMAIL), e => e.retryAfter === 120 && e.status === 429)
  const invalid = new AuthApi(async path => path.endsWith('/csrf') ? json(csrf) : json({ code: 'OTP_INVALID' }, 401))
  await assert.rejects(invalid.verifyOtp(EMAIL, CHALLENGE, '654321', DEVICE), e => e.code === 'OTP_INVALID')
})
test('unexpected status/schema/header name are rejected instead of claiming delivery', async () => {
  const invalidHeader = new AuthApi(async () => json({ headerName: 'Cookie', token: 'fake' }))
  await assert.rejects(invalidHeader.requestOtp(EMAIL), e => e.code === 'RESPONSE_INVALID')
  for (const reply of [{ status: 'PENDING', challengeId: CHALLENGE }, { status: 'ACCEPTED', challengeId: 'not-a-uuid' }]) {
    const api = new AuthApi(async path => path.endsWith('/csrf') ? json(csrf) : json(reply, 202))
    await assert.rejects(api.requestOtp(EMAIL), e => e.code === 'RESPONSE_INVALID')
  }
})
const aborted = signal => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Error('aborted')), { once: true }))
test('timeouts include stalled headers and bodies, with no retry', async () => {
  for (const mode of ['headers', 'body']) {
    let count = 0
    const api = new AuthApi(async (_, { signal }) => { count++; return mode === 'headers' ? aborted(signal) : { status: 200, ok: true, json: () => aborted(signal) } }, 10)
    await assert.rejects(api.session(), e => e.code === 'TIMEOUT')
    assert.equal(count, 1)
  }
})
test('initial restoration is deduplicated under StrictMode and refresh uses the server session', async () => {
  const f = fake(); await Promise.all([f.controller.start(), f.controller.start()])
  assert.equal(f.controller.getSnapshot().status, 'anonymous'); assert.deepEqual(f.calls, ['session', 'csrf'])
  const next = fake(); next.setSession({ userId: USER }); await next.controller.start()
  assert.equal(next.controller.getSnapshot().userId, USER)
})

test('initial session retries a transient GET before publishing login or an error', async () => {
  const f = fake()
  const retry = Promise.withResolvers()
  let reads = 0
  f.api.session = async () => {
    if (++reads === 1) throw new AuthError('UNAVAILABLE', 503)
    return retry.promise
  }
  const states = []
  f.controller.subscribe(() => states.push(f.controller.getSnapshot().status))
  const startup = f.controller.start()
  await new Promise(done => setImmediate(done))
  assert.equal(f.controller.getSnapshot().status, 'checking')
  await f.controller.resume()
  retry.resolve({ userId: USER })
  await startup
  assert.equal(reads, 2)
  assert.deepEqual([...new Set(states)], ['checking', 'authenticated'])
})
test('network failure retains known identity and has an explicit recovery state', async () => {
  const f = fake(); f.setSession({ userId: USER }); await f.controller.start()
  const read = f.api.session; f.api.session = async () => { throw new AuthError('NETWORK') }
  await f.controller.restore(); assert.equal(f.controller.getSnapshot().status, 'unavailable'); assert.equal(f.controller.getSnapshot().userId, USER)
  f.api.session = read; await f.controller.restore(); assert.equal(f.controller.getSnapshot().status, 'authenticated')
})
test('weekly schedule never publishes a response across a shared-cookie account change', async () => {
  const f = fake(); f.setSession({ userId: USER }); await f.controller.start()
  f.api.workoutRequest = async () => {
    f.setSession({ userId: CHALLENGE })
    return { status: 200, data: { userId: CHALLENGE, dataGeneration: '0', stateVersion: '0', activePresetId: USER, autoEnabled: false,
      timeZone: null, nextRotationAt: null, appliedScheduleVersion: null, appliedAt: null,
      presets: [{ id: USER, displayOrder: 1, presetVersion: '0', rotationIncluded: false, assignments: [], name: '01 주간 일정' }] } }
  }
  const weekly = new WeeklyScheduleApi(f.controller)
  await assert.rejects(weekly.read({ userId: USER, dataGeneration: '0' }, new AbortController().signal), { code: 'OWNER_MISMATCH' })
})
test('rapid duplicate send clicks produce one request and no timer-based resend', async () => {
  const f = fake(); await f.controller.start(); const wait = gate(); let sends = 0
  f.api.requestOtp = async () => { sends++; await wait.promise; return { challengeId: CHALLENGE, localCode: false } }
  const first = f.controller.requestOtp(EMAIL); await f.controller.requestOtp(EMAIL)
  assert.equal(sends, 1); wait.resolve(); await first
  assert.equal(f.controller.getSnapshot().challenge.id, CHALLENGE)
  f.advance(600_000); assert.equal(sends, 1)
})
test('ambiguous send failure has no guessed deadline and never auto sends', async () => {
  const f = fake(); await f.controller.start(); let sends = 0
  f.api.requestOtp = async () => { sends++; throw new AuthError('NETWORK') }
  await f.controller.requestOtp(EMAIL); f.advance(5)
  assert.equal(sends, 1); assert.equal(f.controller.getSnapshot().challenge, null)
  assert.match(f.controller.getSnapshot().issue.message, /발송 결과를 확인할 수 없어요/)
  assert.equal(f.controller.getSnapshot().resendAt, 0)
  f.controller.cancelOtp(); await f.controller.requestOtp('other@example.test'); assert.equal(sends, 2)
})
test('a rejected send stays on email entry and a failed resend retains the issued screen', async () => {
  const f = fake(); await f.controller.start()
  f.api.requestOtp = async () => { throw new AuthError('REVIEW_ACCOUNT_ONLY', 403) }
  await f.controller.requestOtp(EMAIL)
  assert.equal(f.controller.getSnapshot().challenge, null)
  f.api.requestOtp = async () => ({ challengeId: CHALLENGE, localCode: false })
  await f.controller.requestOtp(EMAIL)
  f.advance(60_001)
  f.api.requestOtp = async () => { throw new AuthError('NETWORK') }
  await f.controller.requestOtp(EMAIL)
  assert.equal(f.controller.getSnapshot().challenge.id, CHALLENGE)
  assert.equal(f.controller.getSnapshot().challenge.verificationUnavailable, true)
})
test('rate limits remain across cancel/address changes and honor the server retry window', async () => {
  const f = fake(); await f.controller.start(); let sends = 0
  f.api.requestOtp = async () => { sends++; throw new AuthError('OTP_RATE_LIMITED', 429, 120) }
  await f.controller.requestOtp(EMAIL); f.advance(60_001); f.controller.cancelOtp(); await f.controller.requestOtp(EMAIL); assert.equal(sends, 1)
  f.advance(60_000); await f.controller.requestOtp(EMAIL); assert.equal(sends, 2)
})
test('approved local code can be reissued and used again right after logout', async () => {
  const transport = new AuthApi(async path => path.endsWith('/csrf') ? json(csrf)
    : json({ status: 'ACCEPTED', challengeId: CHALLENGE, localCode: true }, 202))
  const result = await transport.requestOtp(EMAIL)
  assert.deepEqual(result, { challengeId: CHALLENGE, localCode: true })
  const f = fake()
  let issued = 0
  f.api.requestOtp = async () => { issued++; return result }
  await f.controller.start()
  await f.controller.requestOtp(EMAIL)
  assert.equal(f.controller.getSnapshot().resendAt, 0)
  assert.equal(f.controller.getSnapshot().notice, '')
  await f.controller.requestOtp(EMAIL)
  await f.controller.verifyOtp('123456')
  assert.equal(await f.controller.logout(), true)
  await f.controller.requestOtp(EMAIL)
  await f.controller.verifyOtp('123456')
  assert.equal(f.controller.getSnapshot().userId, USER)
  assert.equal(issued, 3)
})
test('normalizes address, handles wrong OTP without logout, and blocks locally expired codes', async () => {
  const f = fake(); await f.controller.start(); await f.controller.requestOtp(' ATHLETE@EXAMPLE.TEST ')
  assert.equal(f.controller.getSnapshot().challenge.email, 'ATHLETE@example.test')
  f.api.verifyOtp = async () => { throw new AuthError('OTP_INVALID', 401) }
  await f.controller.verifyOtp('000000'); assert.equal(f.controller.getSnapshot().status, 'anonymous'); assert.equal(f.controller.getSnapshot().issue.code, 'OTP_INVALID')
  f.advance(300_000); await f.controller.verifyOtp('000000'); assert.equal(f.controller.getSnapshot().issue.code, 'CODE_EXPIRED')
})
test('successful verification confirms session and refreshes CSRF, clearing OTP challenge', async () => {
  const f = fake(); await f.controller.start(); await f.controller.requestOtp(EMAIL); await f.controller.verifyOtp('123456')
  assert.equal(f.controller.getSnapshot().status, 'authenticated'); assert.equal(f.controller.getSnapshot().userId, USER); assert.equal(f.controller.getSnapshot().challenge, null)
  assert.deepEqual(f.calls.slice(-2), ['session', 'csrf'])
})
test('consumed OTP is not verified again when session restoration fails, retry is read-only', async () => {
  const f = fake(); await f.controller.start(); await f.controller.requestOtp(EMAIL)
  let verifies = 0; f.api.verifyOtp = async () => { verifies++ }; f.api.session = async () => { throw new AuthError('NETWORK') }
  await f.controller.verifyOtp('123456'); assert.equal(f.controller.getSnapshot().status, 'unavailable'); assert.equal(f.controller.getSnapshot().challenge, null)
  f.api.session = async () => ({ userId: USER }); await f.controller.restore()
  assert.equal(verifies, 1); assert.equal(f.controller.getSnapshot().status, 'authenticated')
})
test('verification 429 blocks verification without extending the independent resend deadline', async () => {
  const f = fake(); await f.controller.start(); await f.controller.requestOtp(EMAIL); let verifies = 0
  f.api.verifyOtp = async () => { verifies++; throw new AuthError('OTP_RATE_LIMITED', 429, 120) }
  await f.controller.verifyOtp('123456'); await f.controller.verifyOtp('123456'); assert.equal(verifies, 1)
  assert.ok(f.controller.getSnapshot().resendAt < f.controller.getSnapshot().verifyAt)
  f.advance(60_001); await f.controller.verifyOtp('123456'); assert.equal(verifies, 1)
  f.advance(60_000); await f.controller.verifyOtp('123456'); assert.equal(verifies, 2)
})
test('ambiguous verification results require read-only session recovery, never another OTP submission', async () => {
  for (const error of [new AuthError('NETWORK'), new AuthError('TIMEOUT'), new AuthError('OTP_UNAVAILABLE', 503)]) {
    const f = fake(); await f.controller.start(); await f.controller.requestOtp(EMAIL); let verifies = 0
    f.api.verifyOtp = async () => { verifies++; throw error }; await f.controller.verifyOtp('123456')
    assert.equal(f.controller.getSnapshot().status, 'unavailable'); assert.equal(f.controller.getSnapshot().challenge, null)
    await f.controller.verifyOtp('123456'); assert.equal(verifies, 1)
    f.setSession({ userId: USER }); await f.controller.restore(); assert.equal(f.controller.getSnapshot().userId, USER)
  }
})
test('successful logout requires server 401 and refreshes CSRF after clearing account state', async () => {
  const f = fake(); f.setSession({ userId: USER }); await f.controller.start(); await f.controller.logout()
  assert.equal(f.controller.getSnapshot().status, 'anonymous'); assert.equal(f.controller.getSnapshot().userId, null)
  assert.deepEqual(f.calls.slice(-3), ['logout', 'session', 'csrf']); assert.equal(f.controller.getSnapshot().notice, '')
})
test('unconfirmed or failed logout never pretends to be signed out', async () => {
  for (const mode of ['stillAuthenticated', 'network', 'csrf']) {
    const f = fake(); f.setSession({ userId: USER }); await f.controller.start()
    f.api.logout = async () => { if (mode !== 'stillAuthenticated') throw new AuthError(mode === 'csrf' ? 'CSRF_INVALID' : 'NETWORK', mode === 'csrf' ? 403 : 0) }
    assert.equal(await f.controller.logout(), false)
    assert.equal(f.controller.getSnapshot().status, 'authenticated')
    assert.equal(f.controller.getSnapshot().issue.code, 'LOGOUT_UNCONFIRMED')
    assert.equal(f.controller.getSnapshot().userId, USER)
  }
})
test('Google uses fixed top-level navigation and no OAuth fetch', async () => {
  const f = fake(); await f.controller.start(); const before = f.calls.length
  await Promise.all([f.controller.googleLogin(), f.controller.googleLogin()])
  assert.deepEqual(f.navigations, ['/oauth2/authorization/google?deviceId=' + DEVICE + '&termsVersion=1.0&privacyNoticeVersion=1.0']); assert.equal(f.calls.length, before)
  await f.controller.resume(); assert.equal(f.controller.getSnapshot().status, 'anonymous')
})
test('callback path cannot authenticate by itself and failures are explicit', async () => {
  assert.equal(returnFlow('/auth/complete'), 'complete'); assert.equal(returnFlow('/auth/failed'), 'failed'); assert.equal(returnFlow('/external'), 'none')
  const f = fake(); await f.controller.start('complete'); assert.equal(f.controller.getSnapshot().status, 'anonymous'); assert.equal(f.controller.getSnapshot().issue.code, 'GOOGLE_NOT_CONFIRMED')
  const failure = fake(); await failure.controller.start('failed'); assert.equal(failure.controller.getSnapshot().issue.code, 'GOOGLE_FAILED'); assert.equal(failure.controller.getSnapshot().status, 'anonymous')
  const success = fake(); success.setSession({ userId: USER }); await success.controller.start('complete'); assert.equal(success.controller.getSnapshot().userId, USER)
})
test('a proven sign-in to a suspended account ends the attempt with one known reason', async () => {
  const suspended = body => new AuthApi(async path => path.endsWith('/csrf') ? json(csrf) : json({ code: 'ACCOUNT_SUSPENDED', ...body }, 403))
  for (const [reason, expected] of [['POLICY_VIOLATION', 'POLICY_VIOLATION'], ['USER_REQUEST', 'USER_REQUEST'], ['OPERATIONS', 'OPERATIONS'], ['<b>x</b>', 'OPERATIONS'], [undefined, 'OPERATIONS']]) {
    await assert.rejects(suspended({ reason }).verifyOtp(EMAIL, CHALLENGE, '123456', DEVICE), { code: 'ACCOUNT_SUSPENDED', suspension: expected })
    assert.equal(returnFlow('/auth/failed', '?google=suspended' + (reason ? '&reason=' + encodeURIComponent(reason) : '')), 'suspended:' + expected)
  }
  assert.equal(returnFlow('/auth/failed', '?google=other&reason=USER_REQUEST'), 'failed')
  assert.equal(returnFlow('/auth/complete', '?google=signup'), 'signup')
  assert.equal(returnFlow('/auth/complete', '?google=suspended'), 'complete')

  const f = fake(); await f.controller.start(); await f.controller.requestOtp(EMAIL)
  f.api.verifyOtp = async () => { throw Object.assign(new AuthError('ACCOUNT_SUSPENDED', 403), { suspension: 'USER_REQUEST' }) }
  await f.controller.verifyOtp('123456')
  const { status, challenge, issue } = f.controller.getSnapshot()
  assert.deepEqual([status, challenge], ['anonymous', null])
  assert.deepEqual(issue, { code: 'ACCOUNT_SUSPENDED', message: '이용이 정지된 계정이에요', suspension: 'USER_REQUEST' })
  const google = fake(); await google.controller.start('suspended:POLICY_VIOLATION')
  assert.equal(google.controller.getSnapshot().issue.suspension, 'POLICY_VIOLATION')
  assert.equal(google.controller.getSnapshot().anonymousEntry.screen, 'login')
})
test('auth remains usable without browser storage and subscriptions detach', async () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('Auth must not touch demo/auth storage') } })
  try {
    const f = fake(); let updates = 0; const stop = f.controller.subscribe(() => updates++)
    await f.controller.start(); assert.ok(updates > 0); stop(); const count = updates
    await f.controller.requestOtp(EMAIL); await f.controller.verifyOtp('123456'); await f.controller.logout(); assert.equal(updates, count)
  } finally { if (prior) Object.defineProperty(globalThis, 'localStorage', prior); else delete globalThis.localStorage }
})

test('a lost OTHERS result reads current devices and never replays against a new login', async () => {
  const f = fake()
  f.setSession({ userId: USER })
  await f.controller.start()
  let writes = 0, reads = 0
  f.api.devices = async () => ({ userId: USER, currentDeviceId: DEVICE, devices: [
    { current: true, deviceId: DEVICE }, { current: false, deviceId: ++reads === 1 ? CHALLENGE : USER },
  ] })
  f.api.logoutDevices = async () => { writes++; throw new AuthError('TIMEOUT') }
  assert.equal(await f.controller.logoutOtherDevices({ scope: 'OTHERS' }, DEVICE), false)
  assert.equal(writes, 1)
  assert.equal(reads, 2)
  assert.equal(f.controller.getSnapshot().issue.code, 'LOGOUT_UNCONFIRMED')
})

test('a lost ALL response confirms the current session once without resending revocation', async () => {
  const f = fake()
  f.setSession({ userId: USER })
  await f.controller.start()
  f.api.devices = async () => ({ userId: USER, currentDeviceId: DEVICE, devices: [{ current: true, deviceId: DEVICE }] })
  let writes = 0
  f.api.logoutDevices = async () => { writes++; f.setSession(null); throw new AuthError('TIMEOUT') }
  assert.equal(await f.controller.logout({ scope: 'ALL' }), true)
  assert.equal(f.controller.getSnapshot().status, 'anonymous')
  assert.equal(writes, 1)
})

test('device response rejects duplicate or inconsistent memberships', async () => {
  const device = { deviceId: DEVICE, current: true, status: 'SIGNED_IN', os: 'macOS', browser: 'Chrome',
    deviceType: 'DESKTOP', executionEnvironment: 'BROWSER', loginStartedAt: '2026-11-01T00:00:00Z', lastAuthenticatedAt: '2026-11-01T00:30:00Z' }
  const list = devices => new AuthApi(async () => json({ userId: USER, currentDeviceId: DEVICE, devices }))
  assert.deepEqual((await list([device]).devices()).devices, [device])
  await assert.rejects(list([device, device]).devices(), { code: 'RESPONSE_INVALID' })
  await assert.rejects(list([{ ...device, current: false }]).devices(), { code: 'RESPONSE_INVALID' })
})
test('the settings summary follows the login methods confirmed in account details', () => {
  const contact = { status: 'VERIFIED', maskedEmail: 'n•••@example.test' }
  assert.deepEqual(loginSummary({ identities: [{ provider: 'email' }, { provider: 'google' }, { provider: 'google' }], contact }),
    { email: contact.maskedEmail, loginMethods: ['email', 'google'] })
  assert.deepEqual(loginSummary({ identities: [], contact: null }), { email: undefined, loginMethods: [] })
})
