import test from 'node:test'
import assert from 'node:assert/strict'
import { GuideAccountSession, GuideApi } from '../src/features/guides/guide-account.ts'
import { holdUpdateWrites } from '../src/pwa/update-write-lock.ts'

const owner = '00000000-0000-4000-8000-000000000008'
const key = 'overload.guide-pending.v1:' + owner + ':home:AUTO:SKIPPED'
const states = { home: 'SKIPPED', routine: 'UNSEEN', workout: 'UNSEEN', records: 'UNSEEN' }
const ack = () => Response.json({ userId: owner, states, showReplayHint: true })
const refuse = () => Response.json({ code: 'CSRF_INVALID' }, { status: 403 })
const busy = () => Response.json({ code: 'BUSY' }, { status: 429, headers: { 'Retry-After': '5' } })
const down = () => Response.json({ code: 'UNAVAILABLE' }, { status: 503 })

function setup(t, pause, responses = [ack], explicit = false) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 10000 })
  const gate = Promise.withResolvers()
  const storage = new Map(explicit ? [] : [[key, '1']])
  const log = []
  const count = name => log.filter(x => x.name === name).length
  const record = name => log.push({ name, ms: Date.now() - 10000 })
  const stop = async name => {
    record(name)
    if (name + count(name) === pause) await gate.promise
  }
  const previous = ['localStorage', 'window'].map(k => [globalThis, k, Object.getOwnPropertyDescriptor(globalThis, k)])
  previous.push([navigator, 'locks', Object.getOwnPropertyDescriptor(navigator, 'locks')])
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: k => storage.get(k) ?? null,
    setItem: (k, value) => storage.set(k, value),
    removeItem: k => { record('remove'); storage.delete(k) },
  } })
  const locks = { async request(name, options, grant) {
    await stop(name === key ? 'marker-lock' : 'write-lock')
    return grant(pause === 'denied' && name !== key && count('write-lock') === 1 ? null : {})
  } }
  Object.defineProperty(navigator, 'locks', { configurable: true, value: locks })
  globalThis.window = { navigator }
  const api = new GuideApi(async (url, init) => {
    if (url.endsWith('/csrf')) {
      await stop('csrf')
      return Response.json({ token: 'test', headerName: 'X-Test' })
    }
    if (url.endsWith('/session')) {
      await stop('session')
      return Response.json({ userId: owner, tier: 'FREE' })
    }
    if (init.method === 'GET') return Response.json({ userId: owner, states })
    assert.equal(JSON.parse(init.body).expectedUserId, owner)
    await stop('PATCH')
    const result = responses[count('PATCH') - 1]?.() ?? ack()
    record('reply-' + result.status)
    return result
  })
  const session = new GuideAccountSession(owner, assert.fail, api)
  const allow = value => { record(value ? 'allow' : 'protect'); session.allowRecovery(value) }
  const tick = async (ms = 0) => {
    t.mock.timers.tick(ms)
    await new Promise(resolve => setImmediate(resolve))
  }
  const resume = async () => { allow(true); await tick() }
  const release = async () => { record('release'); gate.resolve(); await tick() }
  const saved = () => {
    assert.equal(session.state('home'), 'SKIPPED')
    assert.equal(storage.has(key), false)
    assert.equal(count('remove'), 1)
  }
  t.after(() => {
    t.diagnostic(JSON.stringify(log))
    session.close()
    gate.resolve()
    holdUpdateWrites(false)
    for (const [obj, prop, descriptor] of previous) {
      if (descriptor) Object.defineProperty(obj, prop, descriptor)
      else delete obj[prop]
    }
  })
  return { session, storage, count, allow, tick, resume, release, saved }
}

for (const [name, pause, sent] of [
  ['A initial token', 'csrf1', 0], ['B owner check', 'session1', 1],
  ['C token renewal', 'csrf2', 1], ['D marker lock', 'marker-lock1', 0],
  ['D2 shared app write lock', 'write-lock1', 0], ['D3 renewed write lock', 'write-lock2', 1],
]) {
  test(name + ' pauses before dispatch and F resumes once', async t => {
    const x = setup(t, pause, sent ? [refuse, ack] : [ack])
    await x.resume()
    assert.equal(x.count(pause.slice(0, -1)), Number(pause.at(-1)))
    x.allow(false)
    await x.release()
    await x.tick(5000)
    assert.equal(x.count('PATCH'), sent)
    if (name.startsWith('B')) assert.equal(x.count('csrf'), 1)
    assert.equal(x.storage.get(key), '1')
    assert.ok(x.session.suppressed('home'))
    await x.resume()
    x.saved()
    assert.equal(x.count('PATCH'), sent + 1)
    assert.equal(x.count('session'), sent)
    assert.equal(x.count('csrf'), sent + 1)
  })
}

test('E a dispatched PATCH still settles while protected', async t => {
  const x = setup(t, 'PATCH1')
  await x.resume()
  assert.equal(x.count('PATCH'), 1)
  x.allow(false)
  await x.release()
  x.saved()
  await x.resume()
  assert.equal(x.count('PATCH'), 1)
})

test('G repeated transitions while paused neither multiply sends nor schedule polling', async t => {
  const x = setup(t, 'csrf1')
  await x.resume()
  for (let i = 0; i < 12; i++) { x.allow(false); await x.resume() }
  x.allow(false)
  await x.release()
  await x.tick(60000)
  assert.equal(x.count('PATCH'), 0)
  await x.resume()
  x.saved()
  assert.equal(x.count('marker-lock'), 2)
})

for (const pause of ['csrf1', 'write-lock1', 'PATCH1']) test('H retired login at ' + pause, async t => {
  const x = setup(t, pause)
  await x.resume()
  x.session.close()
  const other = new GuideAccountSession(owner.replace(/8$/, '7'), assert.fail, { request: assert.fail })
  t.after(() => other.close())
  other.allowRecovery(true)
  await x.release()
  assert.equal(x.count('PATCH'), Number(pause === 'PATCH1'))
  assert.equal(x.storage.get(key), '1')
  assert.equal(other.state('home'), 'UNKNOWN')
  assert.equal(x.session.state('home'), 'UNKNOWN')
})

test('I update held after CSRF does not spend backoff or spin', async t => {
  const x = setup(t, 'csrf1')
  await x.resume()
  holdUpdateWrites(true)
  await x.release()
  await x.tick(13000)
  assert.equal(x.count('PATCH'), 0)
  assert.equal(x.count('marker-lock'), 1)
  holdUpdateWrites(false)
  await x.resume()
  x.saved()
})

test('I2 an exclusive update lock defers until the next valid opportunity', async t => {
  const x = setup(t, 'denied')
  await x.resume()
  await x.tick(60000)
  assert.equal(x.count('write-lock'), 1)
  assert.equal(x.count('PATCH'), 0)
  assert.equal(x.storage.get(key), '1')
  await x.resume()
  x.saved()
})

test('D4 last live eligibility check catches a synchronous guard before React commits', async t => {
  const x = setup(t, 'write-lock1')
  let safe = true
  x.session.allowRecovery(true, () => safe)
  await x.tick()
  safe = false
  await x.release()
  await x.tick(30000)
  assert.equal(x.count('PATCH'), 0)
  assert.equal(x.count('write-lock'), 1)
  safe = true
  await x.resume()
  x.saved()
})

test('J a protection transition cannot bypass Retry-After', async t => {
  const x = setup(t, '', [busy, ack])
  await x.resume()
  x.allow(false)
  await x.tick(2500)
  await x.resume()
  await x.tick(2499)
  assert.equal(x.count('PATCH'), 1)
  await x.tick(1)
  x.saved()
})

test('K defer the last permitted retry without exhausting it', async t => {
  const x = setup(t, 'write-lock3', [down, down, ack])
  await x.resume()
  await x.tick(2000)
  x.allow(false)
  await x.tick(9999)
  await x.resume()
  assert.equal(x.count('marker-lock'), 2)
  await x.tick(1)
  assert.equal(x.count('write-lock'), 3)
  x.allow(false)
  await x.release()
  assert.equal(x.count('PATCH'), 2)
  await x.resume()
  x.saved()
  assert.equal(x.count('PATCH'), 3)
})

test('L renewed token rejected after deferral is terminal for this login', async t => {
  const x = setup(t, 'csrf2', [refuse, refuse])
  await x.resume()
  x.allow(false)
  await x.release()
  assert.equal(x.count('PATCH'), 1)
  await x.resume()
  x.session.wake()
  await x.tick(30000)
  assert.equal(x.count('PATCH'), 2)
  assert.equal(x.count('session'), 1)
  assert.equal(x.count('csrf'), 2)
  assert.equal(x.storage.get(key), '1')
  assert.ok(x.session.suppressed('home'))
})

test('L2 defer the owner check itself if the first 403 arrived during protection', async t => {
  const x = setup(t, 'PATCH1', [refuse, refuse])
  await x.resume()
  x.allow(false)
  await x.release()
  assert.equal(x.count('session'), 0)
  await x.resume()
  assert.equal(x.count('session'), 1)
  assert.equal(x.count('PATCH'), 2)
  await x.resume()
  await x.tick(30000)
  assert.equal(x.count('PATCH'), 2)
  assert.equal(x.storage.get(key), '1')
})

test('explicit exit is distinct from background recovery', async t => {
  const x = setup(t, 'csrf1', [ack], true)
  const response = x.session.finish({ guide: 'home', source: 'AUTO', reason: 'skip', shown: true })
  await x.tick()
  x.allow(false)
  await x.release()
  assert.equal((await response).showReplayHint, true)
  x.saved()
})
