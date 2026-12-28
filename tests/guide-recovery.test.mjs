import test from 'node:test'
import assert from 'node:assert/strict'
import { GuideAccountSession, GuideApi } from '../src/features/guides/guide-account.ts'
import { AuthError } from '../src/features/auth/api.ts'
import { holdUpdateWrites } from '../src/pwa/update-write-lock.ts'

const owner = '00000000-0000-4000-8000-000000000008'
const prefix = 'overload.guide-pending.v1:' + owner + ':'
const key = prefix + 'home:AUTO:SKIPPED'
const run = { guide: 'home', shown: true, source: 'AUTO', reason: 'skip' }
const states = { home: 'SKIPPED', workout: 'UNSEEN', routine: 'UNSEEN', records: 'UNSEEN' }
const ack = { userId: owner, states, showReplayHint: true }
const tick = () => new Promise(resolve => setImmediate(resolve))

function setup(t, request, denied = '') {
  const storage = new Map(), calls = []
  const check = op => { if (denied === op || denied === 'all') throw new DOMException(op, 'SecurityError') }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem(k) { check('read'); return storage.get(k) ?? null },
    setItem(k, v) { check('write'); if (denied === 'quota') throw new DOMException('', 'QuotaExceededError'); storage.set(k, v) },
    removeItem(k) { check('remove'); storage.delete(k) },
  } })
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 5000 })
  let invalid = 0
  const session = new GuideAccountSession(owner, () => invalid++, { request: (user, signal, end) => {
    assert.equal(user, owner)
    calls.push({ time: Date.now(), end, signal })
    return request(end, calls.length)
  } })
  t.after(() => { session.close(); delete globalThis.localStorage; holdUpdateWrites(false) })
  return { storage, calls, session, invalid: () => invalid, advance: async ms => { t.mock.timers.tick(ms); await tick() } }
}

test('storage event survives a fast ACK, ignores foreign or malformed keys and never authorizes a server state', t => {
  const { session } = setup(t, assert.fail)
  for (const bad of [key + ':x', key.replace(owner, 'other'), key.replace('AUTO','BAD'), null]) session.observeMarker(bad, '1')
  session.observeMarker(key, 'true')
  assert.equal(session.suppressed('home'), false)
  session.observeMarker(key, '1')
  session.observeMarker(key, null)
  assert.equal(session.suppressed('home'), true)
  assert.equal(session.state('home'), 'UNKNOWN')
  assert.equal(session.suppressed('routine'), false)
})

test('only allowlisted markers, once per drain, one at a time, no GET acknowledgment, guarded recovery resumes', async t => {
  const first = Promise.withResolvers()
  const { storage, calls, session, advance } = setup(t, (end, i) => i === 1 ? first.promise : ack)
  const other = [key + ':x', key.replace(owner, 'other'), prefix + 'records:AUTO:UNSEEN']
  for (const k of [...other, key, prefix + 'workout:MANUAL:COMPLETED']) storage.set(k, '1')
  storage.set(prefix + 'home:AUTO:COMPLETED', '0')
  session.recover()
  await advance(500)
  assert.equal(calls.length, 0)
  session.allowRecovery(true)
  await advance(0)
  for (let i = 0; i < 10; i++) session.recover()
  await advance(10)
  assert.equal(calls.length, 1)
  session.allowRecovery(false)
  first.resolve(ack)
  await tick()
  await advance(500)
  assert.equal(calls.length, 1)
  assert.equal(storage.has(key), false)
  session.allowRecovery(true)
  await advance(0)
  assert.equal(calls[1].end.source, 'MANUAL')
  assert.deepEqual([...storage.keys()], [...other, prefix + 'home:AUTO:COMPLETED'])
})

test('2s and 10s bounded backoff, Retry-After, foreground burst and logout cancellation', async t => {
  const { storage, calls, session, advance } = setup(t, (end, i) => {
    if (!end) return ack
    throw new AuthError('UNAVAILABLE', 429, i === 1 ? 5 : 0)
  })
  session.allowRecovery(true)
  await session.finish(run)
  await session.finish(run)
  await advance(4999)
  assert.equal(calls.length, 1)
  await advance(1)
  await advance(9999)
  assert.equal(calls.length, 2)
  await advance(1)
  await advance(60000)
  assert.deepEqual(calls.map(x => x.time), [5000, 10000, 20000])
  assert.equal(storage.get(key), '1')
  for (let i = 0; i < 20; i++) session.wake()
  await advance(0)
  assert.deepEqual(calls.slice(3).map(x => !!x.end), [false, true])
  assert.equal(storage.get(key), '1')
  session.close()
  await advance(60000)
  assert.equal(calls.length, 5)
  assert.ok(calls.every(x => x.signal.aborted))
})

for (const denied of ['read', 'write', 'quota', 'remove', 'all']) test('local storage failure: ' + denied, async t => {
  const { session, advance, storage, calls } = setup(t, (_, i) => { if (i === 1) throw Error('network'); return ack }, denied)
  session.allowRecovery(true)
  assert.equal(await session.finish(run), undefined)
  assert.ok(session.suppressed('home'))
  await advance(2000)
  session.recover(true)
  await advance(10000)
  assert.equal(session.state('home'), 'SKIPPED')
  assert.equal(storage.size, +(denied === 'remove'))
  assert.equal(calls.length, 2)
})

test('stale GET and lower late ACK preserve higher and unrelated states, sources and markers', async t => {
  const requests = Array.from({ length: 3 }, () => Promise.withResolvers())
  const { session, storage } = setup(t, (_, i) => requests[i - 1].promise)
  const stale = session.read('home')
  const lower = session.finish(run)
  const higher = session.finish({ ...run, source: 'MANUAL', reason: 'complete' })
  requests[2].resolve({ states: { ...states, home: 'COMPLETED', workout: 'COMPLETED' } })
  await higher
  assert.deepEqual([...storage.keys()], [key])
  requests[1].resolve(ack)
  await lower
  requests[0].resolve({ states: { ...states, home: 'UNSEEN', records: 'SKIPPED' } })
  assert.equal(await stale, false)
  assert.deepEqual(['home','workout','records'].map(x => session.state(x)), ['COMPLETED','COMPLETED','SKIPPED'])
  assert.equal(storage.size, 0)
})

for (const [status, code] of [[400,'INVALID_REQUEST'],[403,'ACCESS_DENIED'],[415,'UNSUPPORTED_MEDIA_TYPE'],
  [401,'AUTHENTICATION_REQUIRED'],[409,'GUIDE_OWNER_MISMATCH'],[403,'CSRF_INVALID'],[500,'INTERNAL_ERROR'],[400,'RESPONSE_INVALID']]) {
  test('response disposition ' + status + ' ' + code, async t => {
    const api = new GuideApi(async url => {
      if (url.endsWith('/csrf')) return Response.json({ token: 'test', headerName: 'X-Test' })
      if (url.endsWith('/session')) return Response.json({ userId: owner, tier: 'FREE' })
      return code === 'RESPONSE_INVALID' ? new Response('gateway', { status }) : Response.json({ code }, { status })
    })
    const { session, storage, calls, advance, invalid } = setup(t, end => api.request(owner, new AbortController().signal, end))
    session.allowRecovery(true)
    await session.finish(run)
    await advance(3000)
    assert.equal(calls.length, ['INTERNAL_ERROR','RESPONSE_INVALID'].includes(code) ? 2 : 1)
    assert.equal(invalid(), +[401,409].includes(status))
    assert.equal(storage.has(key), !['INVALID_REQUEST','ACCESS_DENIED','UNSUPPORTED_MEDIA_TYPE'].includes(code))
    assert.ok(session.suppressed('home'))
  })
}

for (const endpoint of ['csrf', 'session', 'wrong MIME']) {
  test('preserve marker on ambiguous refusal from ' + endpoint, async t => {
    const api = new GuideApi(async url => {
      if (url.endsWith('/' + endpoint)) return Response.json({ code: 'ACCESS_DENIED' }, { status: 403 })
      if (url.endsWith('/csrf')) return Response.json({ token: 'test', headerName: 'X-Test' })
      if (endpoint === 'session') return Response.json({ code: 'CSRF_INVALID' }, { status: 403 })
      return new Response(JSON.stringify({ code: 'INVALID_REQUEST' }), { status: 400 })
    })
    const { session, storage } = setup(t, end => api.request(owner, new AbortController().signal, end))
    await session.finish(run)
    assert.equal(storage.get(key), '1')
  })
}

test('CSRF rechecks same owner before token renewal and retries once only', async () => {
  for (const mode of ['renew', 'switched', 'rejected']) {
    const calls = []
    const api = new GuideApi(async (url, init) => {
      const part = url.split('/').at(-1)
      calls.push(part)
      if (part === 'csrf') return Response.json({ token: 'test', headerName: 'X-Test' })
      if (part === 'session') return Response.json({ userId: mode === 'switched' ? owner.replace(/8$/, '7') : owner, tier: 'FREE' })
      assert.equal(JSON.parse(init.body).expectedUserId, owner)
      return mode === 'renew' && calls.length === 5 ? Response.json(ack) : Response.json({ code: 'CSRF_INVALID' }, { status: 403 })
    })
    const result = api.request(owner, new AbortController().signal, { guide:'home', source:'AUTO', state:'SKIPPED' })
    if (mode === 'renew') assert.equal((await result).showReplayHint, true)
    else await assert.rejects(result, { code: mode === 'switched' ? 'GUIDE_OWNER_MISMATCH' : 'CSRF_INVALID' })
    assert.deepEqual(calls, ['csrf','guide-states','session', ...(mode === 'switched' ? [] : ['csrf','guide-states'])])
  }
})

test('wrong content type, proxy HTML, non-200 and malformed ACKs are never accepted', async () => {
  for (const result of [new Response(JSON.stringify(ack)), new Response('<html>'), Response.json(ack, { status: 201 }),
    Response.json({ ...ack, states: { ...states, records: null } }), Response.json({ ...ack, showReplayHint: 1 })]) {
    const api = new GuideApi(async url => url.endsWith('csrf') ? Response.json({ headerName:'X-Test', token:'test' }) : result)
    await assert.rejects(api.request(owner, new AbortController().signal, { guide:'home', source:'AUTO', state:'SKIPPED' }))
  }
})

test('worker write protection and late ACK from a previous login cannot clear the next login marker', async t => {
  const late = Promise.withResolvers()
  const { session, storage, advance, calls } = setup(t, () => late.promise)
  session.allowRecovery(true)
  holdUpdateWrites(true)
  await session.finish(run)
  assert.equal(calls.length, 0)
  assert.equal(storage.get(key), '1')
  holdUpdateWrites(false)
  await advance(2000)
  session.close()
  late.resolve(ack)
  await tick()
  assert.equal(storage.get(key), '1')
  assert.equal(session.state('home'), 'UNKNOWN')
})
