import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AuthController } from '../src/features/auth/controller.ts'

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
  for (const part of ['inputMode="numeric"', 'autoComplete="one-time-code"', 'maxLength="6"', '5:00', '60초 후 재전송', '이메일 주소 변경', '최대 5회 입력']) assert.ok(html.includes(part), part)
  assert.match(login({ ...state, challenge: { ...state.challenge, expiresAt: NOW } }), /코드 만료/)
  assert.match(login({ ...state, pending: 'request' }), /인증코드를 보내는 중/)
})
test('request limit shows the exact minute and second countdown and releases resend at zero', () => {
  const state = { ...initial, resendLimited: true, resendAt: NOW + 872_000,
    challenge: { id: null, email: 'athlete@example.test', expiresAt: NOW + 300_000 } }
  const limited = login(state)
  assert.match(limited, /지금은 더 요청할 수 없어요\./)
  assert.match(limited, /14분 32초 후 다시 시도해 주세요\./)
  assert.match(limited, /<button[^>]*disabled=""[^>]*>재전송/)
  const released = login({ ...state, updatedAt: state.resendAt })
  assert.doesNotMatch(released, /지금은 더 요청할 수 없어요|<button[^>]*disabled=""[^>]*>재전송/)
  assert.match(released, /<button[^>]*>재전송/)
})
test('a stale interval tick cannot display 5:01 or a spurious 61-second resend delay', () => {
  const html = login({ ...initial, updatedAt: NOW + 500, resendAt: NOW + 60_500, challenge: { id: 'test', email: 'athlete@example.test', expiresAt: NOW + 300_500 } })
  assert.match(html, /5:00/); assert.match(html, /60초 후 재전송/); assert.doesNotMatch(html, /5:01|61초 후/)
})
test('unaccepted requests never present an active code lifetime or enabled verification input', () => {
  const html = login({ ...initial, challenge: { id: null, email: 'athlete@example.test', expiresAt: NOW + 300_000 } })
  assert.match(html, /발송 완료 후 5분간 유효/); assert.doesNotMatch(html, /유효시간 5:00/)
  assert.doesNotMatch(html, /이메일로 전송된 6자리 코드/)
  assert.match(html, /disabled=""/)
})
test('verification Retry-After disables code input and shows a separate verification wait', () => {
  const html = login({ ...initial, verifyAt: NOW + 120_000, challenge: { id: 'test', email: 'athlete@example.test', expiresAt: NOW + 300_000 } })
  assert.match(html, /120초 후 인증 가능/); assert.match(html, /disabled=""/)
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
    account: emptyAccount(), accountSuccess: { id: 1, message: '이메일 재인증을 완료했습니다.' } }
  const html = render(state)
  assert.doesNotMatch(html, /id="auth-feedback"/)
  assert.equal([...html.matchAll(/data-tone="success"/g)].length, 1)
  assert.match(html, /aria-hidden="true">이메일 재인증을 완료했습니다/)
  assert.doesNotMatch(render({ ...state, accountOpen: false }), /data-tone="success"/)
})
test('initial checking, connection failure, processing and logged-out states stay distinct', () => {
  const startup = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  assert.match(startup, /<html[^>]*style="background-color: #111216; color-scheme: dark"/)
  assert.match(startup, /<div id="root" inert><\/div>/)
  assert.match(startup, /id="startup-splash" role="status"/)
  assert.match(startup, /<img src="\/src\/assets\/OVERLOAD_white_transparent_4x\.png" alt="" width="3624" height="428"/)
  assert.match(startup, /prefers-reduced-motion: reduce/)
  assert.match(render({ ...initial, status: 'checking' }), /class="sr-only">로그인 상태를/)
  const offline = render({ ...initial, status: 'unavailable', userId: 'known-user', issue: { message: '연결 실패', code: 'NETWORK' } })
  assert.match(offline, /로그인 상태 다시 확인/); assert.doesNotMatch(offline, /Google로 계속하기|로그아웃했습니다|known-user/)
  assert.doesNotMatch(render(initial), /로그아웃했습니다/)
  assert.match(render({ ...initial, issue: { code: 'SESSION_REVOKED', message: '다른 기기에서 로그아웃했어요.' } }), /다른 기기에서 로그아웃했어요/)
  assert.match(login({ ...initial, pending: 'google' }), /Google로 이동 중/)
})
test('login and OTP render the same official wordmark and slogan', () => {
  for (const html of [login(initial), login({ ...initial, challenge: { id: 'test', email: 'athlete@example.test', expiresAt: NOW + 1_000 } })]) {
    assert.match(html, /OVERLOAD_white_transparent_4x\.png" width="3624" height="428" alt="OVERLOAD"/)
    assert.match(html, /기록하고, 더 강해지다\./)
    assert.doesNotMatch(html, /CHECK YOUR EMAIL|YOUR PROGRESS, TOGETHER/)
  }
})

const accountHtml = (patch = {}, statePatch = {}) => renderToStaticMarkup(React.createElement(AccountSettings, { state: { ...initial, status: 'authenticated', updatedAt: NOW, accountOpen: true, account: { ...emptyAccount(), loaded: true, ...patch }, ...statePatch }, controller, now: NOW }))
const ID='30000000-1111-4222-8333-000000000003'
for (const providers of [['email'], ['google'], ['email','google'], []]) test(`account read-only UI: ${providers.join('+') || 'no identities'}`, () => {
  const html=accountHtml({ identities: providers.map(provider => ({ id: ID, provider })), contact: { status: 'VERIFIED', maskedEmail: 'a•••@e•••.test' } })
  assert.match(html,/계정 설정|로그인 수단/);assert.match(html,/a•••@e•••\.test/);assert.doesNotMatch(html,new RegExp(ID))
  assert.doesNotMatch(html,/로그인 수단 연결|Google 연결|이메일 연결|해제 버튼|issuer|sub=/)
  assert.match(html,/보안 설정 변경 시 재인증이 필요해요\./)
  if(!providers.length)assert.match(html,/연결된 로그인 수단을 확인할 수 없습니다/)
})
test('REQUIRED with EMAIL-only explains normal OTP login instead of inventing an address-registration form',()=>{
  const html=accountHtml({identities:[{id:ID,provider:'email'}],contact:{status:'REQUIRED'}})
  assert.match(html,/대표 이메일 등록 필요/);assert.match(html,/같은 이메일로 다시 로그인/)
  assert.doesNotMatch(html,/REQUIRED|type="email"|Google로 등록 이메일 확인|>이메일로 재인증<\/button>/)
})
test('Google CONTACT has a single submit action in the fixed native POST form',()=>{
  const html=accountHtml({identities:[{id:ID,provider:'google'}],contact:{status:'REQUIRED'}})
  assert.match(html,/action="\/oauth2\/contact\/google" method="post"/);assert.match(html,/type="hidden" name="_csrf"/);assert.match(html,/type="hidden" name="identityId"/)
  assert.match(html, /type="submit"[^>]*>Google로 등록 이메일 확인<\/button>/)
  assert.doesNotMatch(html,/연결된 Google 계정을 선택해 주세요|Google에서 이메일 확인 계속|대표 이메일 등록 취소/)
  assert.doesNotMatch(html,/type="email"|\/oauth2\/link\/|\/oauth2\/reauth\/|Google 비밀번호 재인증을 강제합니다/)
})
test('candidate UI remains REQUIRED until OTP success and uses only masked address',()=>{
  const html=accountHtml({identities:[{id:ID,provider:'google'}],contact:{status:'REQUIRED',candidate:{id:ID,maskedEmail:'g•••@e•••.test'}}})
  assert.match(html,/후보 이메일로 등록 코드 요청|아직 등록되지 않았습니다|대표 이메일 등록 취소/);assert.doesNotMatch(html,/등록 완료 · VERIFIED|type="email"/)
})
test('proof OTP field, local expiration, resend wait and verification budget are visible',()=>{
  const account={identities:[{id:ID,provider:'google'}],contact:{status:'VERIFIED',maskedEmail:'g•••@e•••.test'},challenge:{id:ID,expiresAt:NOW+300_000},resendAt:NOW+60_000}
  const html=accountHtml(account)
  for(const text of ['autoComplete="one-time-code"','inputMode="numeric"','maxLength="6"','5:00','최대 5회 입력','60초 후 요청 가능'])assert.ok(html.includes(text),text)
  assert.match(accountHtml({...account,verifyAt:NOW+120_000}),/120초 후 코드 확인/)
  assert.match(accountHtml({...account,challenge:{id:ID,expiresAt:NOW}}),/코드가 만료됐어요/)
})
test('email proof shows current permission and identical pending states after expiry or revocation', () => {
  const proof = { verifiedAt: new Date(NOW - 508_000).toISOString(), validUntil: NOW + 92_000 }
  const contact = { status: 'VERIFIED', maskedEmail: 'a•••@e•••.test', emailLoginLinked: true, emailProof: proof }
  const valid = accountHtml({ contact })
  assert.match(valid, /이메일 재인증 상태/)
  assert.match(valid, /data-positive="true"[^>]*>.*확인 완료/s)
  assert.match(valid, /보안 설정을 변경할 수 있어요/)
  assert.match(valid, /남은 시간 01:32/)
  const expired = accountHtml({ contact }, { updatedAt: proof.validUntil })
  const missing = accountHtml({ contact: { ...contact, emailProof: null } })
  for (const html of [expired, missing]) {
    assert.match(html, /재인증 필요/)
    assert.match(html, /보안 설정 변경 시 재인증이 필요해요/)
    assert.match(html, /재인증 후 10분간 유효해요/)
    assert.doesNotMatch(html, /남은 시간|확인 완료|이메일 재인증이 만료/)
  }
  assert.match(valid, /<button[^>]*data-action-shape="pill"[^>]*>[\s\S]*?이메일로 재인증<\/button>/)
  assert.match(valid, /<button[^>]*data-action-shape="pill"[^>]*>대표 이메일 변경<\/button>/)
})
test('account shows the two masked emails and offers replacement only with a current proof and one identity', () => {
  const contact = { status: 'VERIFIED', maskedEmail: 'n•••@e•••.test', emailLoginLinked: false,
    emailLogin: { identityId: ID, maskedEmail: 'a•••@e•••.test', canReplace: true, contactVersion: ID },
    emailProof: { verifiedAt: new Date(NOW - 10).toISOString(), validUntil: NOW + 100 } }
  const email = { id: ID, provider: 'email' }
  const html = accountHtml({ identities: [email], contact })
  assert.match(html, /n•••@e•••\.test/)
  assert.match(html, /a•••@e•••\.test/)
  assert.match(html, /대표 이메일 변경/)
  assert.match(html, /이메일 로그인 주소 교체/)
  assert.doesNotMatch(accountHtml({ identities: [email], contact: { ...contact, emailProof: null } }), />이메일 로그인 주소 교체</)
  assert.doesNotMatch(accountHtml({ identities: [email, { ...email, id: 'other' }], contact }), />이메일 로그인 주소 교체</)
})

test('account loading and retryable lookup failure are distinct and contain no private identifiers',()=>{
  assert.match(accountHtml({loaded:false},{pending:'account'}),/계정 정보를 확인하고 있어요/)
  assert.match(accountHtml({loaded:false}),/data-content-state="error".*계정 정보를 불러오지 못했어요.*새로고침/s)
})

test('identity management keeps VERIFIED contact separate and offers explicit actions without raw identifiers',()=>{
  const html=accountHtml({identities:[{id:ID,provider:'google'}],contact:{status:'VERIFIED',maskedEmail:'g•••@e•••.test'}})
  for(const label of ['이메일 로그인 연결','Google 로그인 추가 연결','Google 계정 연결 해제','대표 재인증 이메일','10분 이내에 이메일로 재인증'])assert.ok(html.includes(label),label)
  assert.doesNotMatch(html,new RegExp(ID));assert.doesNotMatch(html,/type="email"/)
})
test('Google LINK renders fixed form POST containing only CSRF and never identityId or returnUrl',()=>{
  const html=accountHtml({identities:[{id:ID,provider:'email'}],contact:{status:'VERIFIED',maskedEmail:'e•••@e•••.test'},linkForm:{csrf:'test-only-csrf'}})
  assert.match(html,/action="\/oauth2\/link\/google" method="post"/);assert.match(html,/type="hidden" name="_csrf"/)
  assert.doesNotMatch(html,/name="identityId"|name="next"|name="returnUrl"/)
})
for(const provider of ['email','google'])test(`${provider} unlink confirmation explains new account, sessions, contact preservation, and explicit final action`,()=>{
  const html=accountHtml({identities:[{id:ID,provider}],contact:{status:'VERIFIED',maskedEmail:'a•••@e•••.test'},unlink:{userId:'private-user',identity:{id:ID,provider}}})
  for(const label of ['연결 해제','취소','새 계정이 생성될 수','다른 기기는 모두 즉시 로그아웃되지는','대표 재인증 이메일과 운동 기록은 유지'])assert.ok(html.includes(label),label)
  assert.doesNotMatch(html,/private-user/);assert.doesNotMatch(html,new RegExp(ID))
})
test('multiple same-provider identities expose neither guessed addresses nor an arbitrary unlink button',()=>{
  const html=accountHtml({identities:[{id:ID,provider:'google'},{id:'50000000-1111-4222-8333-000000000005',provider:'google'}],contact:{status:'VERIFIED',maskedEmail:'g•••@e•••.test'}})
  assert.match(html,/2개 연결됨/);assert.match(html,/개별 연결을 해제할 수 없어요/);assert.doesNotMatch(html,/Google 계정 연결 해제|sub=|example\.test/)
})
test('account settings disables the last identity and exposes both unlink actions when two are listed', () => {
  const email = { id: ID, provider: 'email' }
  const google = { id: '50000000-1111-4222-8333-000000000005', provider: 'google' }
  for (const identities of [[email], [google], [email, google]]) {
    const markup = accountHtml({ identities, contact: { status: 'VERIFIED', maskedEmail: 'a•••@e•••.test' } })
    const buttons = markup.match(/<button\b[^>]*>[\s\S]*?<\/button>/g)
    const unlink = buttons.filter(button => />(?:Google 계정 )?연결 해제<\/button>/.test(button))
    assert.equal(unlink.length, identities.length)
    assert.ok(unlink.every(button => /\bdisabled\b/.test(button) === (identities.length === 1)))
    assert.match(markup, /보안 설정 변경 시 재인증이 필요해요\..*aria-label="로그인된 기기 관리"/s)
    assert.doesNotMatch(markup, /\d대|새로고침/)
  }
})
test('a failed device read leaves counts unset and remote actions disabled', () => {
  const markup = renderToStaticMarkup(React.createElement(LoggedInDevices, { onBack: () => {}, state: { status: 'error' }, onRetry: () => {} }))
  assert.match(markup, /로그인 현황.*로그인된 기기를 불러오지 못했어요/s)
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
  assert.match(missing, /현재 기기를 확인할 수 없습니다/)
  assert.doesNotMatch(missing, /aria-label="현재 로그인한 기기"|현재 운동은 읽기 전용/)
  const beforeHandoff = view(localId, loginId)
  assert.match(beforeHandoff, /현재 운동은 읽기 전용.*운동 진행 중/s)
  assert.doesNotMatch(beforeHandoff, /aria-label="현재 로그인한 기기"/)
  const afterHandoff = view(localId, localId)
  assert.match(afterHandoff, /현재 기기를 확인할 수 없습니다.*이 기기에서 운동 진행 중/s)
  assert.doesNotMatch(afterHandoff, /aria-label="현재 로그인한 기기"|현재 운동은 읽기 전용/)
  assert.match(afterHandoff, /<button\b[^>]*disabled=""[^>]*>[^<]*(?:(?!<\/button>).)*다른 기기 모두 로그아웃<\/button>/s)
})
test('server proof refusal keeps the existing email reauthentication section without a jump link',()=>{
  const html=accountHtml({identities:[{id:ID,provider:'google'}],contact:{status:'VERIFIED',maskedEmail:'g•••@e•••.test'}},{issue:{code:'EMAIL_OWNERSHIP_PROOF_REQUIRED',message:'재인증 필요'}})
  assert.doesNotMatch(html,/href="#account-email-proof"/);assert.match(html,/id="account-email-proof"/);assert.equal((html.match(/>이메일로 재인증</g)||[]).length,1)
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
  assert.match(login(initial), /계속하기를 선택하면.*동의하게 됩니다/s)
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
