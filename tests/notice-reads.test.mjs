import assert from 'node:assert/strict'
import { test } from 'node:test'
import { demoNoticeRead, markDemoNoticeRead } from '../src/features/notices/demo-reads.ts'
import { AuthApi } from '../src/features/auth/api.ts'
import { isUnreadImportantNotice } from '../src/features/notices/contract.ts'

const id = '19ba717d-5187-4386-bdaa-89945b66be68'
const owner = '30000000-1111-4222-8333-000000000003'
const notice = { id, revision: 1, title: 'Test', type: 'POLICY', importance: 'NORMAL',
  publishedAt: '2026-12-20T00:00:00Z', updatedAt: '2026-12-18T01:00:00Z',
  effectiveOn: null, termsVersion: '1.0', privacyVersion: '1.0', read: false }
const response = data => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } })

test('WORK F keeps read revisions and removes the alert after all important notices are read', async () => {
  const existing = { ...notice, revision: 2 }
  const important = { ...notice, id: '19ba717d-5187-4386-bdaa-89945b66be69', importance: 'IMPORTANT' }
  const api = new AuthApi(async () => response({ userId: owner, items: [existing, important] }))
  const signal = new AbortController().signal
  const items = await api.noticeList(owner, signal)
  assert.deepEqual(items[0], existing)
  assert.equal(items.some(isUnreadImportantNotice), true)
  const unlabelled = new AuthApi(async () => response({ userId: owner, items: [{ ...notice, importance: undefined }] }))
  await assert.rejects(unlabelled.noticeList(owner, signal), { code: 'RESPONSE_INVALID' })
  important.read = true
  assert.equal((await api.noticeList(owner, signal)).some(isUnreadImportantNotice), false)
})

test('DEMO read marker stays scoped to the browser and old acknowledgements never lower its revision', () => {
  const store = () => {
    const values = new Map()
    return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  }
  const first = store(), other = store()
  assert.equal(demoNoticeRead(notice, first), false)
  markDemoNoticeRead(notice, first)
  assert.equal(demoNoticeRead(notice, first), true)
  assert.equal(demoNoticeRead(notice, other), false)
  const updated = { ...notice, revision: 2 }
  assert.equal(demoNoticeRead(updated, first), false)
  markDemoNoticeRead(updated, first)
  markDemoNoticeRead(notice, first)
  assert.equal(demoNoticeRead(updated, first), true)
  assert.throws(() => markDemoNoticeRead(notice, { ...other, setItem: () => { throw Error('storage unavailable') } }), /storage unavailable/)
  assert.equal(demoNoticeRead(notice, other), false)
})

test('notice API separates list/detail from read acknowledgement and validates owner and revision', async () => {
  const calls = []
  const api = new AuthApi(async (path, init) => {
    calls.push([path, init])
    if (path.endsWith('/csrf')) return response({ headerName: 'X-CSRF-TOKEN', token: 'test' })
    if (path.endsWith('/read')) return new Response(null, { status: 204 })
    if (path.endsWith(id)) return response({ userId: owner, notice, body: '<script>test</script>' })
    return response({ userId: owner, items: [notice] })
  })
  const signal = new AbortController().signal
  assert.deepEqual(await api.noticeList(owner, signal), [notice])
  assert.equal((await api.noticeDetail(owner, id, signal)).notice.id, id)
  assert.deepEqual(calls.map(([, options]) => options.method), ['GET', 'GET'])
  await assert.rejects(api.noticeList(id, signal), { code: 'RESPONSE_INVALID' })
  await api.markNoticeRead(owner, id, 1, signal)
  const [path, options] = calls.at(-1)
  assert.equal(path, '/api/v1/notices/' + id + '/read')
  assert.equal(options.method, 'PUT')
  assert.equal(options.headers['X-CSRF-TOKEN'], 'test')
  assert.deepEqual(JSON.parse(options.body), { expectedUserId: owner, revision: 1 })
  await assert.rejects(api.markNoticeRead(owner, id, 0, signal), { code: 'INVALID_REQUEST' })
})
