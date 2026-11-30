import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { AuthApi } from '../src/features/auth/api.ts'
import { WorkoutApi } from '../src/features/workout-online/api.ts'
import { CombinationMemoSession } from '../src/features/workout-online/combination-memo-session.ts'
import { memoKey } from '../src/features/workout-online/combination-memo-storage.ts'
import { normalizeMemoText, validMemoText } from '../src/features/workout-online/combination-memo-contract.ts'

const owner = { userId: 'aaa00000-0000-4000-8000-000000000001', dataGeneration: '0' }
const combination = { exerciseId: 'bbb00000-0000-4000-8000-000000000001', manufacturerId: null, loadType: 'STACK' }
const view = (text, version, scope = owner) => ({ ...scope, text, version, updatedAt: version === '0' ? null : '2026-12-01T00:00:00.000Z' })
const result = (text, version) => ({ ...view(text, version), outcome: 'APPLIED' })
const deferred = () => Promise.withResolvers()
async function until(read) {
  for (let n = 0; n < 250; n++) {
    const value = read()
    if (value) return value
    await sleep(4)
  }
  assert.fail('Memo state did not reach the expected condition')
}

class MemoTestStore {
  docs = new Map()
  fail = false
  key = (scope, item) => JSON.stringify([scope.userId, scope.dataGeneration, memoKey(item)])
  async list(scope, allowed) {
    return allowed() ? [...this.docs.values()].filter(doc => doc.userId === scope.userId && doc.dataGeneration === scope.dataGeneration) : []
  }
  async document(scope, item, allowed, change) {
    if (!allowed()) return null
    if (this.fail) throw new Error('Storage unavailable')
    const key = this.key(scope, item)
    const doc = this.docs.get(key)
    if (!change) return structuredClone(doc ?? null)
    const base = doc ? structuredClone(doc) : { ...scope, combination: item, writerId: crypto.randomUUID(),
      revision: '0', confirmed: null, draft: null, queued: null, frozen: null }
    const next = change(base)
    if (next !== base) this.docs.set(key, structuredClone(next))
    return next === base && !doc ? null : structuredClone(next)
  }
}

test('memo API uses exact dimensions and checks the returned account and generation', async () => {
  const calls = []
  let response = view(null, '0')
  const api = new WorkoutApi({ workoutRequest: async (...args) => { calls.push(args); return { status: 200, data: response } } })
  const signal = new AbortController().signal
  await api.combinationMemo(owner, combination, signal)
  assert.deepEqual(calls[0], [owner.userId, '/api/v1/exercise-combination-memos/' + combination.exerciseId + '?loadType=STACK', 'GET', undefined, signal])
  response = result('의자 2\n그립 3', '1')
  const edit = { writerRevision: '1', writerId: crypto.randomUUID(), text: response.text, dataGeneration: '0' }
  assert.deepEqual(await api.saveCombinationMemo(owner, { ...combination, loadType: null }, edit, signal), response)
  assert.deepEqual(calls[1], [owner.userId, '/api/v1/exercise-combination-memos/' + combination.exerciseId, 'PUT', edit, signal])
  response = { ...response, dataGeneration: '2' }
  await assert.rejects(api.combinationMemo(owner, combination, signal), { code: 'DATA_GENERATION_MISMATCH' })
  response = { ...view(null, '0'), userId: crypto.randomUUID() }
  await assert.rejects(api.combinationMemo(owner, combination, signal), { code: 'OWNER_MISMATCH' })
})

test('memo transport permits authenticated GET and CSRF PUT for the exact path', async () => {
  const requests = []
  const api = new AuthApi(async (path, request) => {
    requests.push([path, request])
    return new Response(JSON.stringify({ token: 'csrf-value', headerName: 'X-CSRF-TOKEN' }), { headers: { 'Content-Type': 'application/json' } })
  })
  const signal = new AbortController().signal
  const path = '/api/v1/exercise-combination-memos/' + combination.exerciseId
  await api.workoutRequest(path, 'GET', undefined, signal)
  await assert.rejects(api.workoutRequest(path, 'PUT', {}, signal), { code: 'CSRF_INVALID' })
  await api.refreshCsrf()
  await api.workoutRequest(path + '?manufacturerId=' + crypto.randomUUID(), 'PUT', {}, signal)
  assert.equal(requests[2][1].headers['X-CSRF-TOKEN'], 'csrf-value')
  for (const suffix of ['?owner=other', '?loadType=STACK&loadType=PLATE', '?manufacturerId=', '?loadType=OTHER']) {
    await assert.rejects(api.workoutRequest(path + suffix, 'GET', undefined, signal), { code: 'INVALID_REQUEST' })
  }
})

test('late GET and a lost response cannot replace a draft or change a frozen revision', async () => {
  const store = new MemoTestStore()
  const get = deferred()
  const writes = []
  const api = { combinationMemo: () => get.promise, saveCombinationMemo: async (scope, item, body) => {
    const ack = deferred(); writes.push({ body, ack }); return ack.promise
  } }
  const session = new CombinationMemoSession(owner, api, () => true, () => true, assert.fail, store)
  session.visit(combination)
  session.change(combination, '의자 3\n그립 2')
  await session.stage(combination)
  const first = await until(() => writes[0])
  session.change(combination, '그립 4')
  get.resolve(view('오래된 서버 조회', '1'))
  first.ack.reject(new Error('Response lost after commit'))
  await until(() => session.snapshot(combination).issue === 'write')
  assert.equal(session.snapshot(combination).text, '그립 4')
  await session.stage(combination)
  const replay = await until(() => writes[1])
  assert.deepEqual(replay.body, first.body)
  assert.equal(replay.body.writerRevision, '1')
  session.change(combination, '그립 5')
  replay.ack.resolve({ ...result('의자 3\n그립 2', '2'), outcome: 'CONFIRMED' })
  const next = await until(() => writes[2])
  assert.equal(next.body.writerId, first.body.writerId)
  assert.equal(next.body.writerRevision, '2')
  assert.equal(next.body.text, '그립 4')
  next.ack.resolve(result(next.body.text, '3'))
  assert.equal(session.snapshot(combination).text, '그립 5')
  await session.stage(combination)
  const last = await until(() => writes[3])
  assert.equal(last.body.writerRevision, '3')
  last.ack.resolve(result(last.body.text, '4'))
  await until(() => !session.snapshot(combination).pending)
  assert.equal(session.snapshot(combination).text, '그립 5')
})

test('offline edits restore only for the same scope, including combinations no longer open', async () => {
  const store = new MemoTestStore()
  let available = true
  let online = false
  const writes = []
  const api = { combinationMemo: async () => view(null, '0'), saveCombinationMemo: async (scope, item, edit) => {
    writes.push([scope, item, edit]); return result(edit.text, '1')
  } }
  const first = new CombinationMemoSession(owner, api, () => available, () => online, assert.fail, store)
  first.change(combination, '오프라인\n시트 3')
  await first.stage(combination)
  assert.equal(first.snapshot(combination).pending, true)
  available = false
  assert.equal(first.snapshot(combination).text, '')
  first.change(combination, '권한 없는 변경')
  online = true
  await first.resume()
  for (const scope of [{ ...owner, dataGeneration: '1' }, { ...owner, userId: crypto.randomUUID() }]) {
    const other = new CombinationMemoSession(scope, api, () => true, () => true, assert.fail, store)
    other.watch(combination, () => {})
    await other.resume()
    await until(() => other.snapshot(combination).loaded)
    assert.equal(other.snapshot(combination).text, '')
  }
  assert.equal(writes.length, 0)
  const restored = new CombinationMemoSession(owner, api, () => true, () => true, assert.fail, store)
  await restored.resume()
  await until(() => restored.snapshot(combination).saved && !restored.snapshot(combination).pending)
  assert.equal(writes[0][2].text, '오프라인\n시트 3')
  assert.equal(restored.snapshot(combination).text, '오프라인\n시트 3')
})

test('a local write failure retains the visible draft and the retry sends normalized deletion', async () => {
  const store = new MemoTestStore()
  let edit
  const api = { combinationMemo: async () => view('시트 3', '1'), saveCombinationMemo: async (scope, item, value) => {
    edit = value; return result(null, '2')
  } }
  const session = new CombinationMemoSession(owner, api, () => true, () => true, assert.fail, store)
  session.visit(combination)
  await until(() => session.snapshot(combination).saved)
  store.fail = true
  session.change(combination, ' \n\u00a0')
  assert.equal(await session.stage(combination), false)
  assert.equal(session.snapshot(combination).text, ' \n\u00a0')
  assert.equal(session.snapshot(combination).issue, 'storage')
  store.fail = false
  assert.equal(await session.stage(combination), true)
  await until(() => !session.snapshot(combination).pending)
  assert.equal(edit.text, null)
  assert.equal(session.snapshot(combination).text, '')
  assert.equal(validMemoText('🏋'.repeat(500)), true)
  assert.equal(validMemoText('🏋'.repeat(501)), false)
  assert.equal(normalizeMemoText(' \r\n실제 내용 '), ' \r\n실제 내용 ')
})

test('a remounted provider retries the aborted memo read for the same scope', async () => {
  const store = new MemoTestStore()
  let reads = 0
  const api = { combinationMemo: (scope, item, signal) => {
    if (++reads === 1) return new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
    return Promise.resolve(view('재마운트 후 조회', '1'))
  }, saveCombinationMemo: assert.fail }
  const session = new CombinationMemoSession(owner, api, () => true, () => true, assert.fail, store)
  const closeFirst = session.connect()
  session.visit(combination)
  closeFirst()
  const closeSecond = session.connect()
  try {
    session.visit(combination)
    await until(() => session.snapshot(combination).saved)
    assert.equal(reads, 2)
    assert.equal(session.snapshot(combination).text, '재마운트 후 조회')
  } finally { closeSecond() }
})
