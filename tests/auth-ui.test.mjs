import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AuthController, authIssue } from '../src/features/auth/controller.ts'
import { AuthError } from '../src/features/auth/api.ts'

registerHooks({
  resolve(specifier, context, nextResolve) {
    try { return nextResolve(specifier, context) } catch (error) {
      if (!specifier.startsWith('.')) throw error
      for (const extension of ['.ts', '.tsx']) { try { return nextResolve(specifier + extension, context) } catch { /* Try supported extension. */ } }
      throw error
    }
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.md?raw')) return { format: 'module', source: 'export default ' + JSON.stringify(readFileSync(fileURLToPath(url), 'utf8')), shortCircuit: true }
    if (url.endsWith('.css')) return { format: 'module', source: 'export default ""', shortCircuit: true }
    if (url.endsWith('.png')) return { format: 'module', source: `export default ${JSON.stringify(new URL(url).pathname)}`, shortCircuit: true }
    if (url.endsWith('.tsx')) return { format: 'module', shortCircuit: true, source: ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8').replaceAll('import.meta.env.', '({ PROD: false }).'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 } }).outputText }
    return nextLoad(url, context)
  },
})
const { LoginScreens } = await import('../src/features/auth/LoginScreens.tsx')
const { AuthApp } = await import('../src/features/auth/AuthApp.tsx')
const { AuthContext } = await import('../src/features/auth/context.ts')
const { AccountSettings } = await import('../src/features/auth/AccountSettings.tsx')
const { LoggedInDevices } = await import('../src/features/auth/LoggedInDevices.tsx')
const { emptyAccount } = await import('../src/features/auth/account.ts')
test('WORK F shows both importance tags, alerts only for unread important notices, and escapes notice bodies', async () => {
  const { NoticeDetailScreen, NoticeListScreen } = await import('../src/features/notices/NoticeScreen.tsx')
  const notice = { id: '30000000-1111-4222-8333-000000000003', revision: 1, title: '정책 안내', type: 'POLICY',
    importance: 'NORMAL', publishedAt: '2026-12-20T00:00:00Z', termsVersion: '1.0', privacyVersion: '1.0', read: false }
  const props = { onBack: () => {}, onRetry: () => {}, loading: false, issue: '' }
  const list = (importance, read) => renderToStaticMarkup(React.createElement(NoticeListScreen, {
    ...props, items: [{ ...notice, importance, read }], onOpen: () => {}, returnId: null, backLabel: '설정으로',
  }))
  assert.match(list('NORMAL', false), /data-kind="neutral">일반/)
  assert.doesNotMatch(list('NORMAL', false), /미확인 공지/)
  assert.match(list('IMPORTANT', false), /미확인 공지/)
  assert.match(list('IMPORTANT', true), /data-kind="error">중요/)
  assert.doesNotMatch(list('IMPORTANT', true), /미확인 공지/)
  const html = renderToStaticMarkup(React.createElement(NoticeDetailScreen, {
    ...props, detail: { notice, body: '<script>alert(1)</script>' }, onLegal: () => {}, markRead: async () => {},
  }))
  assert.doesNotMatch(html, /<script>/)
  assert.match(html, /&lt;script&gt;/)
  assert.match(html, /href="\/terms">이용약관/)
  assert.match(html, /href="\/privacy">개인정보 처리방침/)
})

const NOW = 1_800_000_000_000
const controller = new AuthController()
const initial = { status: 'anonymous', userId: null, account: emptyAccount(), updatedAt: 0, pending: null, challenge: null, resendAt: 0, issue: null, notice: '' }
const render = state => renderToStaticMarkup(React.createElement(AuthContext, { value: { state, controller } }, React.createElement(AuthApp)))
const login = state => renderToStaticMarkup(React.createElement(LoginScreens, { state, controller, now: NOW, onLegal: () => {} }))

test('expired public DEMO uses the existing login notice', () => {
  const html = login({ ...initial, notice: '데모 이용 시간이 종료됐어요. 진행 중이던 운동은 서버에 저장된 기록까지만 남아요.' })
  assert.match(html, /role="status"><p>데모 이용 시간이 종료됐어요\.<\/p><p>진행 중이던 운동은 서버에 저장된 기록까지만 남아요\.<\/p>/)
  assert.doesNotMatch(html, /<dialog/)
})

test('OTP shows the first letters and extension, and never renders the submitted address', () => {
  const email = 'Display.Name@Group.example.COM'
  const html = login({ ...initial, challenge: { id: 'test', email, expiresAt: NOW + 300_000 } })
  assert.match(html, /D•••@g•••\.com/)
  assert.equal(html.includes(email), false)
  assert.match(login(initial), /id="auth-email" type="email"/)
})

test('login uses the wordmark, Korean slogan, Google-first layout and legal links', () => {
  const html = login(initial)
  for (const label of ['OVERLOAD', '기록하고, 더 강해지다.', 'Google로 계속하기', '또는', '이메일로 계속하기']) assert.ok(html.includes(label), label)
  assert.ok(html.indexOf('Google로 계속하기') < html.indexOf('auth-email'))
  assert.match(html, /type="email"/); assert.match(html, /autoComplete="email"/)
  assert.match(html, /href="\/terms">이용약관/); assert.match(html, /href="\/privacy">개인정보 처리방침/)
  assert.match(html, /<button[^>]*disabled=""[^>]*type="submit"[^>]*>이메일로 계속하기/)
  assert.doesNotMatch(html, /가상 계정|프리뷰 전용 코드|123456|Apple로|게스트로|type="password"/)
})
test('OTP uses one numeric/autofill field and displays the current validity and resend wait', () => {
  const state = { ...initial, resendAt: NOW + 60_000, challenge: { id: 'test', email: 'athlete@example.test', expiresAt: NOW + 300_000 } }
  const html = login(state)
  for (const part of ['inputMode="numeric"', 'autoComplete="one-time-code"', 'maxLength="6"', '5:00', '1분 후 재전송 가능', '이메일 입력으로', '최대 5회 입력']) assert.ok(html.includes(part), part)
  assert.match(html, /<header[^>]*>[\s\S]*?<h1[^>]*>이메일 인증<\/h1>/)
  assert.match(login({ ...state, challenge: { ...state.challenge, expiresAt: NOW } }), /코드가 만료됐어요/)
  assert.match(login({ ...state, pending: 'request' }), /인증코드를 보내는 중/)
})
test('request limit shows the exact minute and second countdown and releases resend at zero', () => {
  const state = { ...initial, resendLimited: true, resendAt: NOW + 872_000,
    challenge: { id: 'test', email: 'athlete@example.test', expiresAt: NOW + 300_000 } }
  const limited = login(state)
  assert.doesNotMatch(limited, /role="alert"|지금은 더 요청할 수 없어요/)
  assert.match(limited, /14분 32초 후 재전송 가능/)
  assert.doesNotMatch(limited.match(/<input[^>]*id="auth-code"[^>]*>/)?.[0] ?? '', /disabled/)
  const initialLimit = login({ ...state, challenge: null })
  assert.match(initialLimit, /지금은 더 요청할 수 없어요/)
  assert.match(initialLimit, /14분 32초 후 다시 시도해 주세요/)
  assert.doesNotMatch(limited, /<button[^>]*>인증코드 재전송/)
  const released = login({ ...state, updatedAt: state.resendAt })
  assert.doesNotMatch(released, /지금은 더 요청할 수 없어요|<button[^>]*disabled=""[^>]*>인증코드 재전송/)
  assert.match(released, /<button[^>]*>인증코드 재전송/)
})
test('a limited demo login shows the remaining time until it ends', async () => {
  const { AuthFeedback } = await import('../src/features/auth/AuthFeedback.tsx')
  const show = limitedUntil => renderToStaticMarkup(React.createElement(AuthFeedback, {
    state: { issue: { code: 'OTP_RATE_LIMITED', message: '', limitedUntil }, notice: '', challenge: null } }))
  assert.match(show(Date.now() + 600_000), /지금은 더 요청할 수 없어요\.[\s\S]*(?:10분|9분 5\d초) 후 다시 시도해 주세요/)
  assert.doesNotMatch(show(Date.now() - 1), /더 요청할 수 없어요|다시 시도해 주세요/)
})
test('a stale interval tick cannot display 5:01 or a spurious 61-second resend delay', () => {
  const html = login({ ...initial, updatedAt: NOW + 500, resendAt: NOW + 60_500, challenge: { id: 'test', email: 'athlete@example.test', expiresAt: NOW + 300_500 } })
  assert.match(html, /5:00/); assert.match(html, /1분 후 재전송 가능/); assert.doesNotMatch(html, /5:01|1분 1초 후/)
})
test('a rejected initial request keeps the email form with a single alert and its detail action', () => {
  const html = login({ ...initial, issue: authIssue(new AuthError('REVIEW_ACCOUNT_ONLY', 403)) })
  assert.match(html, /id="auth-email"/)
  assert.doesNotMatch(html, /id="auth-code"|유효시간|최대 5회 입력/)
  assert.equal([...html.matchAll(/role="alert"/g)].length, 1)
  assert.match(html, /role="alert">[\s\S]*?오류 자세히/)
})
test('a suspended account sees the reason and how to object without retry actions', () => {
  const html = login({ ...initial, issue: { code: 'ACCOUNT_SUSPENDED', message: '이용이 정지된 계정이에요', suspension: 'POLICY_VIOLATION' } })
  assert.match(html, /role="alert"><p><strong>이용이 정지된 계정이에요<\/strong><\/p><p>사유: 이용약관 위반<\/p>/)
  assert.match(html, /고객지원 이메일로 문의해 주세요/)
  assert.doesNotMatch(html, /오류 자세히|새 코드|문의하기/)
})
test('verification Retry-After disables code input and shows a separate verification wait', () => {
  const html = login({ ...initial, verifyAt: NOW + 120_000, challenge: { id: 'test', email: 'athlete@example.test', expiresAt: NOW + 300_000 } })
  assert.match(html, /2분 후 인증 가능/); assert.match(html, /disabled=""/)
})
test('authenticated UI is separated from demo data and identity-management preview actions', () => {
  const html = render({ ...initial, status: 'authenticated', userId: 'a-private-user' })
  assert.match(html, /aria-label="기본 탐색"/)
  for (const label of ['홈', '루틴', '기록', '설정']) assert.match(html, new RegExp('aria-label="' + label + '"'))
  assert.doesNotMatch(html, /앱 설치·오프라인 준비|로그아웃|다시 만나 반가워요/)
  assert.match(html, /data-loading-skeleton="home-recent"/)
  assert.doesNotMatch(html, /a-private-user|Google 연결|이메일 인증코드 해제|나의 루틴|>최근 운동<|운동 시작 ↗/)
})
test('verified account success renders one common toast outside the persistent auth feedback', () => {
  const state = { ...initial, status: 'authenticated', userId: ID, updatedAt: NOW, accountOpen: true,
    account: emptyAccount(), accountSuccess: { id: 1, message: '이메일 재인증을 완료했어요.' } }
  const html = render(state)
  assert.doesNotMatch(html, /id="auth-feedback"/)
  assert.equal([...html.matchAll(/data-tone="success"/g)].length, 1)
  assert.match(html, /aria-hidden="true">이메일 재인증을 완료했어요/)
  assert.doesNotMatch(render({ ...state, accountOpen: false }), /data-tone="success"/)
})
test('initial checking, connection failure, processing and logged-out states stay distinct', () => {
  const startup = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  assert.match(startup, /<html[^>]*style="background-color: #111216; color-scheme: dark"/)
  assert.match(startup, /<div id="root" inert><\/div>/)
  assert.match(startup, /id="startup-splash" role="status"/)
  assert.match(startup, /<img src="\/src\/assets\/OVERLOAD_white_transparent\.png" alt="" width="906" height="107"/)
  assert.match(startup, /prefers-reduced-motion: reduce/)
  assert.match(render({ ...initial, status: 'checking' }), /class="sr-only">로그인 상태를/)
  const offline = render({ ...initial, status: 'unavailable', userId: 'known-user', issue: { message: '연결 실패', code: 'NETWORK' } })
  assert.match(offline, /연결 실패[\s\S]*다시 확인/); assert.doesNotMatch(offline, /Google로 계속하기|로그아웃했습니다|known-user/)
  assert.doesNotMatch(render(initial), /로그아웃했습니다/)
  assert.match(render({ ...initial, issue: { code: 'SESSION_REVOKED', message: '다른 기기에서 로그아웃했어요.' } }), /다른 기기에서 로그아웃했어요/)
  assert.match(login({ ...initial, pending: 'google' }), /Google로 이동 중/)
})
test('login and OTP render the same official wordmark and slogan', () => {
  for (const html of [login(initial), login({ ...initial, challenge: { id: 'test', email: 'athlete@example.test', expiresAt: NOW + 1_000 } })]) {
    assert.match(html, /OVERLOAD_white_transparent\.png" width="906" height="107" alt="OVERLOAD"/)
    assert.match(html, /기록하고, 더 강해지다\./)
    assert.doesNotMatch(html, /CHECK YOUR EMAIL|YOUR PROGRESS, TOGETHER/)
  }
})

const accountHtml = (patch = {}, statePatch = {}) => renderToStaticMarkup(React.createElement(AccountSettings, { state: { ...initial, status: 'authenticated', updatedAt: NOW, accountOpen: true, account: { ...emptyAccount(), loaded: true, ...patch }, ...statePatch }, controller, now: NOW }))
const ID='30000000-1111-4222-8333-000000000003'
test('account loading and retryable lookup failure are distinct and contain no private identifiers',()=>{
  assert.match(accountHtml({loaded:false},{pending:'account'}),/계정 정보를 확인하고 있어요/)
  assert.match(accountHtml({loaded:false}),/data-content-state="error".*계정 정보를 불러오지 못했어요.*다시 시도/s)
})

test('a failed device read leaves counts unset and remote actions disabled', () => {
  const markup = renderToStaticMarkup(React.createElement(LoggedInDevices, { onBack: () => {}, state: { status: 'error' }, onRetry: () => {} }))
  assert.match(markup, /로그인 현황.*로그인 기기 목록.*불러오지 못했어요.*다시 시도/s)
  assert.doesNotMatch(markup, /iPhone|MacBook|\d대|검토용|<dialog/)
  const buttons = markup.match(/<button\b[^>]*>[\s\S]*?<\/button>/g)
  assert.equal(buttons.filter(button => /로그아웃.*<\/button>/.test(button) && /\bdisabled\b/.test(button)).length, 2)
})
test('login device labels require the local UUID while workout ownership follows the active editor', () => {
  const loginId = '10000000-0000-4000-8000-000000000001'
  const localId = '10000000-0000-4000-8000-000000000002'
  const now = new Date(NOW).toISOString()
  const device = { deviceId: loginId, current: true, status: 'SIGNED_IN', os: 'Windows', browser: 'Chrome',
    deviceType: 'DESKTOP', executionEnvironment: 'BROWSER', loginStartedAt: now, lastAuthenticatedAt: now }
  const view = (localDeviceId, editorDeviceId) => renderToStaticMarkup(React.createElement(LoggedInDevices, {
    onBack() {}, onRetry() {}, localDeviceId, editorDeviceId,
    state: { status: 'ready', observedAt: NOW, snapshot: { userId: ID, currentDeviceId: loginId, devices: [device] } },
  }))
  const matched = view(loginId, loginId)
  assert.match(matched, /aria-label="현재 로그인한 기기".*이 기기에서 운동 진행 중/s)
  const missing = view(null, null)
  assert.match(missing, /현재 기기를 확인할 수 없어요/)
  assert.doesNotMatch(missing, /aria-label="현재 로그인한 기기"|현재 운동은 읽기 전용/)
  const beforeHandoff = view(localId, loginId)
  assert.match(beforeHandoff, /현재 운동은 읽기 전용.*운동 진행 중/s)
  assert.doesNotMatch(beforeHandoff, /aria-label="현재 로그인한 기기"/)
  const afterHandoff = view(localId, localId)
  assert.match(afterHandoff, /현재 기기를 확인할 수 없어요.*이 기기에서 운동 진행 중/s)
  assert.doesNotMatch(afterHandoff, /aria-label="현재 로그인한 기기"|현재 운동은 읽기 전용/)
  assert.match(afterHandoff, /<button\b[^>]*disabled=""[^>]*>[^<]*(?:(?!<\/button>).)*다른 기기 모두 로그아웃<\/button>/s)
})
test('review documents show v1.0, the planned date and the current processing policies', async () => {
  const { LegalScreen } = await import('../src/features/auth/LegalScreen.tsx')
  for (const document of ['terms', 'privacy']) {
    const html = renderToStaticMarkup(React.createElement(LegalScreen, { document, onBack: () => {} }))
    assert.match(html, /버전 1\.0 · 시행 예정일 2026\.12\.20/)
    assert.match(html, /김상규/)
    assert.match(html, /bona\.stella\.91@gmail\.com/)
    assert.match(html, /공개 전 검수용/)
    assert.match(html, /목표 심박수/)
    assert.match(html, /파기/)
    if (document === 'privacy') {
      assert.match(html, /<code>openid<\/code>, <code>email<\/code>/)
      assert.doesNotMatch(html, /<code>profile<\/code>|WORK 20 확인 예정/)
    }
  }
  assert.match(login(initial), /만 14세 이상.*무료 공개 테스트베드.*데이터가 초기화/s)
  assert.match(login(initial), /계속하기를 선택하면.*동의하게 돼요/s)
})

test('WORK 19 average BPM field retains its disabled layout and hides old values', async () => {
  const { CardioActualFields } = await import('../src/features/workout-online/CardioActualFields.tsx')
  const html = renderToStaticMarkup(React.createElement(CardioActualFields, {
    time: null, draft: { distance: '2', speed: '8' }, activeMs: 1000, motion: true, incline: false,
    bpm: '142', bpmConfirmed: true, onBpm: () => {},
  }))
  assert.match(html, /평균 심박수/)
  assert.match(html, /정식 서비스에서 제공할 예정이에요/)
  assert.doesNotMatch(html, />142</)
  assert.match(html, /실제 평균 속도/)
})

test('account presents only one email and one Google action, with no persistent proof UI', () => {
  const contact = { status:'VERIFIED', maskedEmail:'a•••@e•••.test', emailProof:null }
  for (const linked of [false,true]) {
    const identities = [{ id: ID, provider:'email' }, ...(linked ? [{ id:'other', provider:'google' }] : [])]
    const html = accountHtml({ contact, identities })
    assert.match(html, /이메일 변경/)
    assert.equal((html.match(/data-positive="true"/g) ?? []).length, linked ? 2 : 1)
    assert.match(html, linked ? />Google 계정 연결 해제</ : />Google 계정 연결</)
    assert.doesNotMatch(html,/대표|이메일 재인증 상태|추가 연결|이메일 로그인 해제|oauth2/)
    const proof = accountHtml({ contact, identities, action:'change' })
    assert.match(proof,/이메일 재인증/)
    assert.doesNotMatch(proof,/새 이메일 주소/)
    assert.match(proof, /이메일 재인증[\s\S]*a•••@e•••\.test[\s\S]*계속하려면 이 이메일로 인증해 주세요\.[\s\S]*data-appearance="secondary"[\s\S]*data-appearance="primary"/)
    const proofCode = accountHtml({ contact, identities, action:'change', resendAt:NOW+59_000,
      challenge:{ id:ID, expiresAt:NOW+299_000 } })
    assert.match(proofCode, /이메일 재인증[\s\S]*이메일로 전송된 인증코드를 입력해 주세요\.<[\s\S]*<hr[\s\S]*6자리 인증코드[\s\S]*남은 시간 <strong>04:59<\/strong>[\s\S]*최대 5회 입력[\s\S]*취소[\s\S]*확인[\s\S]*59초 후 재전송 가능/)
    const verified = { ...contact, emailProof: { validUntil: NOW+600000 } }
    const first = accountHtml({ contact:verified, identities, action:'change' })
    assert.match(first,/새 이메일 주소/)
    assert.match(first,/이메일 변경[\s\S]*a•••@e•••\.test[\s\S]*현재 로그인 이메일[\s\S]*<hr[\s\S]*새 이메일 주소[\s\S]*placeholder="example@email.com"[\s\S]*변경한 이메일은 로그인과 보안 인증에 사용돼요\./)
    assert.doesNotMatch(first,/one-time-code/)
    const code = accountHtml({ contact:verified, identities, action:'change', changeResendAt:NOW+20000,
      challenge:{ id:ID, changeEmail:'private@example.test', expiresAt:NOW+300000 } })
    assert.match(code,/one-time-code/)
    assert.match(code,/새 이메일로 전송된 인증코드를 입력해 주세요\./)
    assert.match(code,/20초 후 재전송 가능/)
    assert.match(code,/확인 및 변경/)
    assert.doesNotMatch(code,/private@example.test|새 이메일 주소/)
  }
})

test('proof expiry keeps the submitted account step visible until its pending request settles', () => {
  const contact = { status: 'VERIFIED', maskedEmail: 'a•••@e•••.test', emailProof: { validUntil: NOW } }
  const identities = [{ id: ID, provider: 'email' }]
  const challenge = { id: ID, changeEmail: 'new@example.test', expiresAt: NOW + 300_000 }
  const change = { contact, identities, action: 'change', challenge }
  for (const pending of ['email-change-request', 'proof-verify', 'email-change-cancel']) {
    assert.match(accountHtml(change, { pending }), /data-account-stage="change-code"/)
  }
  assert.match(accountHtml(change), /data-account-stage="proof-request"/)
  assert.match(accountHtml({ contact, identities, action: 'change' }, { pending: 'email-change-request' }), /data-account-stage="change-email"/)
  assert.match(accountHtml({ contact, identities, action: 'link' }, { pending: 'link-navigation' }), /data-account-stage="google-link"/)
  assert.match(accountHtml({ contact, identities, action: 'unlink' }, { pending: 'identity-unlink' }), /data-account-stage="google-unlink"/)
})

test('account issued-code limits distinguish resend from verification and remove the Google confirmation', () => {
  const contact = { status: 'VERIFIED', maskedEmail: 'a•••@e•••.test', emailProof: { validUntil: NOW + 600_000 } }
  const identities = [{ id: ID, provider: 'email' }]
  const change = { contact, identities, action: 'change', changeResendAt: NOW + 2_172_000, changeResendLimited: true,
    challenge: { id: ID, changeEmail: 'new@example.test', expiresAt: NOW + 300_000 } }
  const html = accountHtml(change)
  assert.match(html, /36분 12초 후 재전송 가능/)
  assert.doesNotMatch(html, /지금은 더 요청할 수 없어요/)
  assert.doesNotMatch(html.match(/<input[^>]*id="account-code"[^>]*>/)?.[0] ?? '', /disabled/)
  assert.match(accountHtml({ ...change, verifyAt: NOW + 60_000 }), /1분 후 확인/)
  const link = accountHtml({ contact, identities, action: 'link' })
  assert.doesNotMatch(link, /Google로 이동|다른 Google 계정/)
  assert.match(link, /Google 연결을 준비하고 있어요/)
})
test('Google collision offers consent and a fixed masked recipient', () => {
  const html = login({ ...initial, signup:{ attemptId:ID,link:true,maskedEmail:'g•••@e•••.test' } })
  assert.match(html,/기존 계정이 있어요/)
  assert.match(html,/인증코드 요청/)
  assert.doesNotMatch(html,/type="email"|Google로 계속하기/)
})
