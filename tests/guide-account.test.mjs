import test from 'node:test'
import assert from 'node:assert/strict'
import { GuideAccountSession, GuideApi } from '../src/features/guides/guide-account.ts'
import { decideWorkout } from '../src/features/guides/workout-decision.ts'
import { holdUpdateWrites } from '../src/pwa/update-write-lock.ts'

const owner = '00000000-0000-4000-8000-000000000008'
const states = (workout = 'UNSEEN') => ({ workout, home: 'UNSEEN', records: 'UNSEEN', routine: 'UNSEEN' })
const end = { guide: 'workout', source: 'MANUAL', state: 'COMPLETED' }
const turn = () => new Promise(resolve => setImmediate(resolve))
const json = data => Response.json(data)
const calls = []
const transport = body => new GuideApi(async (url, init) => {
  if (url.endsWith('/csrf')) return json({ headerName: 'X-Test', token: 'test-only' })
  calls.push({ url, init })
  return json(body)
})

test('GET and PATCH verify login owner, enums, monotonic ACK, replay type, transport and update exclusion', async () => {
  const signal = new AbortController().signal
  const api = transport({ userId: owner, states: states('COMPLETED'), showReplayHint: false })
  await api.request(owner, signal)
  await api.request(owner, signal, end)
  const [{ url, init: get }, { init: patch }] = calls
  assert.equal(url, '/api/v1/guide-states')
  assert.equal(get.cache, 'no-store')
  assert.equal(get.credentials, 'include')
  assert.equal(patch.headers['X-Test'], 'test-only')
  assert.equal(patch.method, 'PATCH')
  assert.deepEqual(JSON.parse(patch.body), { expectedUserId: owner, ...end })
  for (const body of [{ userId: owner, states: { ...states(), records: null } },
    { userId: owner, states: states('other') }, { userId: 'different', states: states() }]) {
    await assert.rejects(transport(body).request(owner, signal))
  }
  for (const [state, hint] of [['SKIPPED', false], ['COMPLETED', 0], ['COMPLETED', true]]) {
    await assert.rejects(transport({ userId: owner, states: states(state), showReplayHint: hint }).request(owner, signal, end))
  }
  holdUpdateWrites(true)
  try { await assert.rejects(api.request(owner, signal, end), { code: 'UPDATE_IN_PROGRESS' }) }
  finally { holdUpdateWrites(false) }
})

function fakeSession() {
  const requests = []
  const session = new GuideAccountSession(owner, assert.fail, { request: () => {
    const request = Promise.withResolvers()
    requests.push(request)
    return request.promise
  } })
  return { session, requests }
}

test('UNKNOWN is never authority, older UNSEEN cannot demote and prior login cannot complete a new one', async () => {
  const { session, requests } = fakeSession()
  assert.equal(session.state('workout'), 'UNKNOWN')
  const stale = session.read('workout')
  const current = session.read('workout')
  requests[1].resolve({ states: states('COMPLETED') })
  assert.equal(await current, false)
  requests[0].resolve({ states: { ...states(), routine: 'SKIPPED' } })
  assert.equal(await stale, false)
  assert.equal(session.state('workout'), 'COMPLETED')
  assert.equal(session.state('routine'), 'SKIPPED')
  const older = session.read('home')
  session.close()
  requests[2].resolve({ states: { ...states(), home: 'COMPLETED' } })
  const next = fakeSession().session
  assert.equal(await older, false)
  assert.equal(next.state('home'), 'UNKNOWN')
  assert.equal(session.state('home'), 'UNSEEN')
})

test('a tab may rely on UNSEEN only after an answer in the current foreground stay', async () => {
  const { session, requests } = fakeSession()
  assert.equal(session.unseen('routine'), false)
  const first = session.refresh()
  requests[0].resolve({ states: { ...states(), records: 'SKIPPED' } })
  await first
  assert.deepEqual([session.unseen('routine'), session.unseen('records')], [true, false])
  session.wake()
  assert.equal(session.unseen('routine'), false)
  session.allowRecovery(true)
  requests[1].resolve({ states: states() })
  await turn()
  assert.equal(session.unseen('routine'), true)
  const seen = session.read('routine')
  requests[2].resolve({ states: { ...states(), routine: 'COMPLETED' } })
  assert.equal(await seen, false)
  assert.equal(session.unseen('routine'), false)
  session.close()
})

test('per-account pending markers are independent across sources and outcomes, including lost PATCH', async t => {
  const storage = new Map()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key),
  } })
  t.after(() => { delete globalThis.localStorage })
  const { session, requests } = fakeSession()
  const run = { guide: 'workout', source: 'AUTO', shown: true }
  const lower = session.finish({ ...run, reason: 'close' })
  const higher = session.finish({ ...run, reason: 'complete', source: 'MANUAL' })
  assert.equal(storage.size, 2)
  requests[0].resolve({ states: states('SKIPPED') })
  await lower
  assert.deepEqual([...storage], [['overload.guide-pending.v1:' + owner + ':workout:MANUAL:COMPLETED', '1']])
  requests[1].reject(Error('lost'))
  await higher
  assert.equal(fakeSession().session.suppressed('workout'), true)
  assert.equal(new GuideAccountSession('other', assert.fail).suppressed('workout'), false)
  assert.equal(session.state('workout'), 'SKIPPED')
  assert.equal(session.suppressed('routine'), false)
  session.finish({ ...run, guide: 'home', reason: 'failure' })
  assert.equal(session.suppressed('home'), true)
  assert.equal(fakeSession().session.suppressed('home'), false)
  delete globalThis.localStorage
  session.finish({ ...run, guide: 'records', reason: 'skip' })
  assert.equal(session.suppressed('records'), true)
})

function click() {
  let time = 0, valid = true, suppressed = false
  const log = [], get = Promise.withResolvers(), module = Promise.withResolvers()
  const cancel = decideWorkout({ started: 0, now: () => time, valid: () => valid, suppressed: () => suppressed,
    read: () => get.promise, module: () => module.promise, start: () => log.push('start'), show: () => log.push('guide') })
  return { log, get, module, cancel, advance: ms => { time = ms }, invalidate: () => { valid = false }, block: () => { suppressed = true } }
}

for (const ms of [1, 249, 250, 251, 400]) {
  for (const first of ['module', 'get']) test('delayed timer: ' + first + ' first, ready at ' + ms + 'ms', async () => {
    const c = click()
    c[first].resolve(true)
    await turn()
    c.advance(ms)
    c[first === 'module' ? 'get' : 'module'].resolve(true)
    await turn()
    c.cancel()
    assert.deepEqual(c.log, [ms < 250 ? 'guide' : 'start'])
  })
}
test('timeout, failure, invalidation and confirmation settle exactly once without waiting for the other result', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const mode of ['get', 'module', 'timeout', 'invalid', 'cancel', 'confirmed', 'pending']) {
    const c = click()
    if (mode === 'invalid') c.invalidate()
    if (mode === 'cancel') c.cancel()
    if (mode === 'pending') c.block()
    if (mode === 'module' || mode === 'get') c[mode].reject(Error('failed'))
    if (mode === 'confirmed') c.get.resolve(false)
    if (mode === 'pending') c.module.resolve(true)
    if (mode === 'timeout' || mode === 'invalid') { c.advance(250); t.mock.timers.tick(250) }
    await turn()
    const expected = ['invalid', 'cancel'].includes(mode) ? [] : ['start']
    assert.deepEqual(c.log, expected)
    c.get.resolve(true)
    c.module.resolve(true)
    await turn()
    assert.deepEqual(c.log, expected)
  }
})
