import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AuthApi, AuthError } from '../src/features/auth/api.ts'
import { AuthController } from '../src/features/auth/controller.ts'

const owner = () => crypto.randomUUID()
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

test('withdrawal transports the frozen scope and accepts the empty 204 exactly once', async () => {
  const expected = owner(), requests = []
  const api = new AuthApi(async (path, init) => {
    requests.push([path, init])
    return path.endsWith('/csrf') ? json({ headerName: 'X-CSRF-TOKEN', token: 'test' }) : new Response(null, { status: 204 })
  })
  await api.refreshCsrf()
  await api.withdrawAccount(expected, '2')
  const [path, request] = requests.at(-1)
  assert.equal(path, '/api/v1/account')
  assert.equal(request.method, 'DELETE')
  assert.equal(request.credentials, 'include')
  assert.equal(request.headers['X-CSRF-TOKEN'], 'test')
  assert.deepEqual(JSON.parse(request.body), { expectedUserId: expected, expectedDataGeneration: '2' })
  await assert.rejects(api.withdrawAccount(expected, '2'), { code: 'CSRF_INVALID' })
  assert.equal(requests.length, 2)
})

async function fixture() {
  const userId = owner(), calls = []
  let session = { userId }
  const api = { session: async () => { if (session instanceof Error) throw session; return session }, refreshCsrf: async () => {}, clearCsrf() {} }
  const boundary = { identity: async id => calls.push(['identity', id]), denyOwner: async id => calls.push(['deny', id]) }
  const controller = new AuthController(api, Date.now, undefined, () => {}, boundary)
  await controller.start()
  return { controller, calls, api, userId, scope: { userId, dataGeneration: '0' }, change: next => { session = next } }
}

test('a confirmed withdrawal clears the account and ignores a stale session for the retired UUID', async () => {
  const { controller, api, scope } = await fixture()
  let sends = 0
  api.withdrawAccount = async () => { sends++ }
  assert.deepEqual(await controller.withdrawAccount(scope), { kind: 'confirmed' })
  assert.equal(controller.getSnapshot().status, 'anonymous')
  assert.equal(controller.getSnapshot().localWorkoutUserId, null)
  await controller.restore()
  assert.equal(controller.getSnapshot().status, 'anonymous')
  assert.equal((await controller.withdrawAccount(scope)).kind, 'rejected')
  assert.equal(sends, 1)
})

test('withdrawal rejects a different account before sending or replacing the original UUID', async () => {
  const { controller, api, scope, change } = await fixture()
  const newUser = owner()
  change({ userId: newUser })
  api.withdrawAccount = () => { assert.fail('unexpected delete') }
  assert.deepEqual(await controller.withdrawAccount(scope), { kind: 'rejected', code: 'SESSION_CHANGED' })
  assert.equal(controller.getSnapshot().userId, newUser)
})

test('a definite rejection leaves the current account and local access intact', async () => {
  const { controller, api, scope, calls } = await fixture()
  api.withdrawAccount = async () => { throw new AuthError('DATA_GENERATION_MISMATCH', 409) }
  assert.deepEqual(await controller.withdrawAccount(scope), { kind: 'rejected', code: 'DATA_GENERATION_MISMATCH' })
  assert.equal(controller.getSnapshot().userId, scope.userId)
  assert.deepEqual(calls, [['identity', scope.userId]])
})

test('a lost response or server error cannot confirm deletion from the authentication result', async () => {
  for (const [code, status, session, expectedStatus] of [
    ['NETWORK', 0, null, 'anonymous'],
    ['AUTHENTICATION_REQUIRED', 401, { userId: owner() }, 'authenticated'],
    ['ACCOUNT_WITHDRAWAL_UNAVAILABLE', 503, new Error('unavailable'), 'unavailable'],
    ['ACCOUNT_WITHDRAWAL_UNAVAILABLE', 503, 'same', 'authenticated'],
  ]) {
    const { controller, api, scope, change, calls } = await fixture()
    api.withdrawAccount = async () => {
      change(session === 'same' ? { userId: scope.userId } : session)
      throw new AuthError(code, status)
    }
    assert.deepEqual(await controller.withdrawAccount(scope), { kind: 'unconfirmed', sameAccount: session === 'same' })
    assert.equal(controller.getSnapshot().status, expectedStatus)
    assert.equal(controller.getSnapshot().localWorkoutUserId ?? null, null)
    assert.equal(calls.some(row => row[0] === 'deny'), session !== 'same')
  }
})
