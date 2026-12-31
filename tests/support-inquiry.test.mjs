import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AuthApi, AuthError } from '../src/features/auth/api.ts'
import { AuthController } from '../src/features/auth/controller.ts'
import { inquiryFailure, inquiryText, keepInquiryDraft, readInquiryDraft, sendInquiry } from '../src/features/support/inquiry.ts'

const USER = '10000000-1111-4222-8333-000000000001'
const OTHER = '10000000-1111-4222-8333-000000000002'
const uuid = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } })
const lost = () => { throw new AuthError('NETWORK', 0, 0, 'network') }
function sender(...replies) {
  const requests = []
  return { requests, userId: USER, submit: async request => { requests.push(structuredClone(request)); await replies.shift()?.() } }
}
const details = () => ({ title: '저장하지 못했어요.', occurredAt: '2026-12-26T01:02:03.000Z', feature: '운동', status: 503,
  buildVersion: '1.2.3', releaseId: 'a'.repeat(24), execution: 'browser', requestId: USER, proxyRequestId: undefined,
  diagnostic: { event: 'client.http.failed', errorCode: 'HTTP', occurredAt: '2026-12-26T01:02:03.000Z', receipt: { receivedId: () => OTHER, subscribe: () => () => {} } } })

test('an unanswered inquiry is repeated unchanged and a changed one gets a new ID', async () => {
  const incident = details(), member = sender(lost, lost, lost)
  keepInquiryDraft(USER, 'BUG', '  첫 줄\r\n둘째 줄  ')
  await assert.rejects(sendInquiry(member, 'BUG', incident), { code: 'NETWORK' })
  assert.equal(readInquiryDraft(USER, 'BUG'), '  첫 줄\r\n둘째 줄  ', 'a failed inquiry keeps its text')
  // A diagnostic receipt that arrives between attempts must not turn the retry into another inquiry.
  incident.diagnostic.receipt.receivedId = () => USER
  await assert.rejects(sendInquiry(member, 'BUG', incident))
  assert.deepEqual(member.requests[1], member.requests[0])
  await assert.rejects(sendInquiry(member, 'BUG'), undefined, 'removing the error changes the inquiry')
  assert.equal(member.requests[2].error, undefined)
  keepInquiryDraft(USER, 'BUG', '고친 내용')
  await sendInquiry(member, 'BUG')
  assert.equal(new Set(member.requests.map(request => request.requestId)).size, 3)
  assert.equal(readInquiryDraft(USER, 'BUG'), '', 'an accepted inquiry clears its text')

  const { requestId, ...first } = member.requests[0]
  assert.match(requestId, uuid)
  assert.deepEqual(first, { expectedUserId: USER, kind: 'BUG', body: '첫 줄\n둘째 줄', appVersion: undefined, execution: 'browser',
    error: { title: '저장하지 못했어요.', occurredAt: '2026-12-26T01:02:03.000Z', feature: '운동', status: 503, releaseId: 'a'.repeat(24),
      requestId: USER, proxyRequestId: undefined, errorCode: 'HTTP', event: 'client.http.failed', diagnosticId: OTHER } })
})

test('a conflicting ID is replaced once and drafts never move to another account', async () => {
  const conflict = () => { throw new AuthError('REQUEST_CONFLICT', 409) }
  const member = sender(conflict)
  keepInquiryDraft(USER, 'GENERAL', '질문')
  await sendInquiry(member, 'GENERAL')
  assert.equal(member.requests.length, 2)
  assert.notEqual(member.requests[0].requestId, member.requests[1].requestId)
  keepInquiryDraft(USER, 'GENERAL', '질문')
  const repeated = sender(conflict, conflict)
  await assert.rejects(sendInquiry(repeated, 'GENERAL'), { code: 'REQUEST_CONFLICT' })
  assert.equal(repeated.requests.length, 2)
  assert.equal(readInquiryDraft(OTHER, 'GENERAL'), '')
  assert.equal(readInquiryDraft(USER, 'GENERAL'), '')
})

test('inquiry text drops characters the server cannot store', () => {
  assert.equal(inquiryText(' 가\u0000나\r\n\t다\ud800😀\u000b '), '가나\n\t다😀')
  assert.equal(inquiryText(' \n\u0007 '), '')
})

test('each refusal explains what the member can do next', () => {
  const limited = new AuthError('INQUIRY_TOO_SOON', 429, 42)
  assert.equal(inquiryFailure(limited).retryAt, Date.parse(limited.occurredAt) + 42_000)
  for (const [code, message] of [['INQUIRY_DAILY_LIMIT', /5건.*내일/], ['INQUIRY_OPEN_LIMIT', /3건.*처리가 끝난 뒤/], ['ACCOUNT_CHANGED', /계정이 바뀌었어요/]]) {
    const failure = inquiryFailure(new AuthError(code, 429))
    assert.match(failure.message, message)
    assert.equal(failure.offerEmail, undefined)
  }
  for (const code of ['NETWORK', 'INQUIRY_UNAVAILABLE', 'UPDATE_IN_PROGRESS', 'AUTHENTICATION_REQUIRED']) {
    assert.deepEqual(inquiryFailure(new AuthError(code)), { message: '문의를 보내지 못했어요. 작성한 내용은 그대로 있어요.', offerEmail: true })
  }
})

test('an inquiry is sent with CSRF, survives one expired token and must confirm its own ID', async () => {
  const request = { requestId: OTHER, expectedUserId: USER, kind: 'FEATURE', body: '건의' }
  const calls = [], replies = [() => json({ code: 'CSRF_INVALID' }, 403), () => json({ id: OTHER, createdAt: '2026-12-26T00:00:00Z' }, 201),
    () => json({ id: USER, createdAt: '2026-12-26T00:00:00Z' }, 201)]
  let token = 0
  const api = new AuthApi(async (path, options) => {
    calls.push([options.method, path, options.headers['X-CSRF-TOKEN'], options.body && JSON.parse(options.body)])
    return path.endsWith('/csrf') ? json({ headerName: 'X-CSRF-TOKEN', token: 'token-' + ++token }) : replies.shift()()
  })
  await api.submitInquiry(request)
  const inquiries = '/api/v1/support/inquiries', csrf = ['GET', '/api/v1/auth/csrf', undefined, undefined]
  assert.deepEqual(calls, [csrf, ['POST', inquiries, 'token-1', request], csrf, ['POST', inquiries, 'token-2', request]])
  await assert.rejects(api.submitInquiry(request), { code: 'RESPONSE_INVALID' })
})

test('only the signed-in member who started the inquiry can send it', async () => {
  const sent = []
  let session = { userId: USER, tier: 'FREE' }
  const controller = new AuthController({ session: async () => session, refreshCsrf: async () => {}, submitInquiry: async request => { sent.push(request) } })
  const request = { requestId: OTHER, expectedUserId: USER, kind: 'GENERAL', body: '질문' }
  await assert.rejects(controller.submitInquiry(request), { code: 'REQUEST_FAILED' })
  await controller.start()
  await controller.submitInquiry(request)
  await assert.rejects(controller.submitInquiry({ ...request, expectedUserId: OTHER }), { code: 'ACCOUNT_CHANGED' })
  controller.networkUnavailable()
  await assert.rejects(controller.submitInquiry(request), { code: 'REQUEST_FAILED' })
  assert.deepEqual(sent, [request])
})
