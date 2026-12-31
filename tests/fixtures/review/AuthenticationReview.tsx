import { useEffect, useRef, useState } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import type { DisplayTheme } from '../../../src/app/types.ts'
import { useScreenHistory } from '../../../src/app/navigation.ts'
import { Button } from '../../../src/components/ui.tsx'
import { LoginScreens } from '../../../src/features/auth/LoginScreens.tsx'
import { AccountSettings } from '../../../src/features/auth/AccountSettings.tsx'
import type { AccountActions } from '../../../src/features/auth/AccountSettings.tsx'
import { AuthError } from '../../../src/features/auth/api.ts'
import type { GoogleSignup } from '../../../src/features/auth/api.ts'
import { emptyAccount } from '../../../src/features/auth/account.ts'
import { authIssue } from '../../../src/features/auth/controller.ts'
import type { AuthState } from '../../../src/features/auth/controller.ts'
import { AuthFeedback } from '../../../src/features/auth/AuthFeedback.tsx'
import { AuthSessionStatus } from '../../../src/features/auth/AuthSessionStatus.tsx'
import { suspensionReasons } from '../../../src/features/auth/suspension.ts'
import type { SuspensionReason } from '../../../src/features/auth/suspension.ts'
import { LegalScreen } from '../../../src/features/auth/LegalScreen.tsx'
import type { LegalDocument } from '../../../src/features/auth/legal-document.ts'
import { DevicesReview } from './DevicesReview.tsx'
import { framed, previewOption } from './preview-mode.ts'
import styles from './CommonUiPreview.module.css'
import '../../../src/features/auth/auth.css'

const scenarios = {
  login: '기본 로그인', 'login-expired': '로그인 만료 안내', entered: '이메일 입력', invalid: '이메일 형식 오류', sending: 'OTP 발송 중',
  sent: 'OTP 발송 성공 · 입력', wrong: 'OTP 오입력', expired: 'OTP 만료', resend: '재전송 가능',
  'issue-limited': '발급 요청 제한 · 최초', 'active-limited': '발급 제한 · 유효한 OTP',
  long: '긴 이메일 주소', verifying: 'OTP 확인 중', checking: '로그인 상태 확인 중', unavailable: '로그인 상태 확인 불가',
  suspended: '이용 정지 안내', 'google-moving': 'Google로 이동 중', 'google-return-failed': 'Google 로그인 실패',
  'google-unconfirmed': 'Google 로그인 결과 확인 불가', 'verify-limited': '검증 요청 제한', failed: '발송 실패', network: '발송 통신 오류',
  'google-existing': 'Google · 기존 계정 발견', 'google-enter': 'Google · 새 이메일 직접 입력',
  'google-enter-valid': 'Google · 유효한 이메일 입력', 'google-requesting': 'Google · 발급 요청 중',
  'google-code': 'Google · 추가 OTP 인증', 'google-preparing': 'Google 연결 준비',
  'google-success': 'Google 연결 성공', 'google-failed': 'Google 연결 실패',
  'google-owned': '이미 사용 중인 Google 계정', 'google-unlink': 'Google 연결 해제 확인',
  account: '계정 · 이메일 연결, Google 미연결', 'account-google': '계정 · 이메일과 Google 연결',
  'account-no-proof': '계정 · 재인증 필요, Google 미연결', 'account-google-no-proof': '계정 · 재인증 필요, Google 연결됨',
  proof: '이메일 재인증 필요', 'proof-code': '이메일 재인증 코드 입력', 'proof-limited': '재인증 발급 제한 · 유효 코드',
  'proof-sending': '재인증 · 발급 요청 중', 'proof-resend': '재인증 · 재전송 가능', 'proof-verifying': '재인증 · 검증 중',
  'proof-verify-limit': '재인증 검증 제한', change: '이메일 변경 입력',
  'change-code': '신규 이메일 코드 확인', 'change-limited': '신규 이메일 발급 제한 · 유효 코드',
  'change-sending': '신규 이메일 · 발급 요청 중', 'change-resend': '신규 이메일 · 재전송 가능', 'change-verifying': '신규 이메일 · 검증 중',
  'change-duplicate': '이메일 중복', 'change-failed': '이메일 변경 실패', 'change-success': '이메일 변경 성공',
  'proof-expired': '재인증 만료', 'account-failed': '계정 조회 실패', devices: '로그인 기기 관리',
} as const
type Scenario = keyof typeof scenarios
const userId = '60000000-0000-4000-8000-000000000010'
const email = 'review@example.test', newEmail = 'new@example.test'
const challengeId = '60000000-0000-4000-8000-000000000011'
const identities = [{ provider: 'email' as const, id: '60000000-0000-4000-8000-000000000012' }]
const google = { provider: 'google' as const, id: '60000000-0000-4000-8000-000000000013' }
const signup = (link: boolean): GoogleSignup => ({ attemptId: challengeId, link, maskedEmail: link ? 'r•••@e•••.test' : '' })
const proof = (now: number) => ({ verifiedAt: new Date(now).toISOString(), validUntil: now + 600_000 })
const issue = (code: string, status = 0) => authIssue(new AuthError(code, status))

function sample(scenario: Scenario, now: number): AuthState {
  const state: AuthState = { status: 'anonymous', userId: null, pending: null, challenge: null, resendAt: 0,
    verifyAt: 0, issue: null, notice: '', updatedAt: now, accountOpen: false, account: emptyAccount() }
  const loginChallenge = { id: challengeId, email, expiresAt: now + 300_000 }
  if (['sent', 'wrong', 'expired', 'resend', 'active-limited', 'verify-limited', 'google-code', 'long', 'verifying'].includes(scenario)) {
    state.challenge = { ...loginChallenge, ...(scenario === 'long' ? { email: 'overload-review-'.repeat(4) + 'sets@training.example.test' } : {}), expiresAt: scenario === 'expired' ? now : now + 300_000 }
    state.resendAt = scenario === 'sent' ? now + 60_000 : 0
  }
  if (scenario === 'login-expired') state.notice = issue('AUTHENTICATION_REQUIRED', 401).message
  if (scenario === 'sending') state.pending = 'request'
  if (scenario === 'verifying') state.pending = 'verify'
  if (scenario === 'google-moving') state.pending = 'google'
  if (scenario === 'google-return-failed') state.issue = issue('GOOGLE_FAILED')
  if (scenario === 'google-unconfirmed') state.issue = issue('GOOGLE_NOT_CONFIRMED')
  if (scenario === 'checking') { state.status = 'checking'; state.pending = 'restore' }
  if (scenario === 'unavailable') { state.status = 'unavailable'; state.issue = issue('NETWORK') }
  if (scenario === 'suspended') {
    const failure = new AuthError('ACCOUNT_SUSPENDED', 403)
    failure.suspension = previewOption<SuspensionReason>('reason', suspensionReasons, 'POLICY_VIOLATION')
    state.issue = authIssue(failure)
  }
  if (scenario === 'wrong') state.issue = issue('OTP_INVALID', 401)
  if (scenario === 'failed') state.issue = issue('OTP_UNAVAILABLE', 503)
  if (scenario === 'network') state.issue = issue('NETWORK')
  if (scenario === 'issue-limited' || scenario === 'active-limited') {
    state.resendLimited = true
    state.resendAt = now + 2_172_000
  }
  if (scenario === 'verify-limited') { state.verifyAt = now + 120_000; state.issue = issue('OTP_RATE_LIMITED', 429) }
  if (scenario === 'google-existing') state.signup = signup(true)
  if (['google-enter', 'google-enter-valid', 'google-requesting', 'google-code'].includes(scenario)) state.signup = signup(false)
  if (scenario === 'google-requesting') state.pending = 'request'
  const accountScenario = ['google-preparing', 'google-success', 'google-failed', 'google-owned', 'google-unlink',
    'account', 'account-google', 'account-no-proof', 'account-google-no-proof', 'proof', 'proof-code', 'proof-limited', 'proof-verify-limit', 'proof-sending', 'proof-resend', 'proof-verifying',
    'change', 'change-code', 'change-sending', 'change-resend', 'change-verifying',
    'change-limited', 'change-duplicate', 'change-failed', 'change-success', 'proof-expired', 'account-failed', 'devices'].includes(scenario)
  if (!accountScenario) return state
  state.status = 'authenticated'
  state.userId = userId
  state.accountOpen = true
  state.account = { ...emptyAccount(), identities: [...identities], loaded: true,
    contact: { status: 'VERIFIED', maskedEmail: 'r•••@e•••.test', emailProof: proof(now) } }
  const account = state.account
  if (['account-google', 'account-google-no-proof', 'google-success', 'google-unlink'].includes(scenario)) account.identities.push(google)
  if (['account-no-proof', 'account-google-no-proof'].includes(scenario)) {
    account.contact = { status: 'VERIFIED', maskedEmail: 'r•••@e•••.test', emailProof: null }
  }
  if (['proof', 'proof-code', 'proof-limited', 'proof-verify-limit', 'proof-expired', 'proof-sending', 'proof-resend', 'proof-verifying'].includes(scenario)) {
    account.action = 'change'
    account.contact = { status: 'VERIFIED', maskedEmail: 'r•••@e•••.test', emailProof: null }
  }
  if (['change', 'change-code', 'change-limited', 'change-duplicate', 'change-failed', 'change-sending', 'change-resend', 'change-verifying'].includes(scenario)) account.action = 'change'
  if (['proof-code', 'proof-limited', 'proof-verify-limit', 'proof-resend', 'proof-verifying'].includes(scenario)) {
    account.challenge = { id: challengeId, expiresAt: now + 300_000 }
    account.resendAt = scenario === 'proof-resend' ? 0 : now + 60_000
  }
  if (['change-code', 'change-limited', 'change-resend', 'change-verifying'].includes(scenario)) {
    account.challenge = { id: challengeId, changeEmail: newEmail, expiresAt: now + 300_000 }
    account.changeResendAt = scenario === 'change-resend' ? 0 : now + 60_000
  }
  if (scenario === 'proof-sending') state.pending = 'proof-request'
  if (scenario === 'change-sending') state.pending = 'email-change-request'
  if (scenario === 'proof-verifying' || scenario === 'change-verifying') state.pending = 'proof-verify'
  if (scenario === 'proof-limited') { account.resendAt = now + 2_172_000; account.resendLimited = true }
  if (scenario === 'change-limited') { account.changeResendAt = now + 2_172_000; account.changeResendLimited = true }
  if (scenario === 'proof-verify-limit') { account.verifyAt = now + 120_000; state.issue = issue('OTP_RATE_LIMITED', 429) }
  if (scenario === 'google-preparing') { account.action = 'link'; state.pending = 'link' }
  if (scenario === 'google-unlink') { account.action = 'unlink'; account.unlink = { userId, identity: google } }
  if (scenario === 'google-success') state.accountSuccess = { id: 1, message: 'Google 로그인 수단을 연결했어요.' }
  if (scenario === 'google-failed') state.issue = issue('GOOGLE_LINK_FAILED')
  if (scenario === 'google-owned') state.issue = issue('IDENTITY_ALREADY_OWNED', 409)
  if (scenario === 'change-duplicate') state.issue = issue('EMAIL_UNAVAILABLE', 409)
  if (scenario === 'change-failed') state.issue = issue('OTP_UNAVAILABLE', 503)
  if (scenario === 'change-success') {
    account.contact = { status: 'VERIFIED', maskedEmail: 'n•••@e•••.test', emailProof: proof(now) }
    state.accountSuccess = { id: 1, message: '이메일을 변경했어요.' }
  }
  if (scenario === 'account-failed') { state.account = emptyAccount(); state.issue = issue('NETWORK') }
  return state
}

// This adapter changes only the React state of this preview tab. It does not
// construct an AuthApi, AuthController, storage client, or navigation request.
export function AuthenticationReviewContent({ initial = 'login', onBack, responseDelay = 0 }: { initial?: Scenario; onBack: () => void; responseDelay?: number }) {
  const [scenario, setScenario] = useState<Scenario>(initial)
  const [state, setState] = useState(() => sample(initial, Date.now()))
  const [now, setNow] = useState(Date.now)
  const [revision, setRevision] = useState(0)
  const [legal, setLegal] = useState<LegalDocument | null>(null)
  const [, setDevicesOpen] = useScreenHistory('account-devices:' + userId, false)
  const timer = useRef<number | undefined>(undefined)
  const offset = useRef(0)
  const challengeRevision = useRef(0)
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now() + offset.current), 1000)
    return () => { window.clearInterval(interval); window.clearTimeout(timer.current) }
  }, [])
  const choose = (next: Scenario) => {
    window.clearTimeout(timer.current)
    offset.current = 0
    setDevicesOpen(false, true)
    const at = Date.now()
    setScenario(next); setNow(at); setState(sample(next, at)); setRevision(value => value + 1); setLegal(null)
  }
  const update = (patch: Partial<AuthState>) => setState(current => ({ ...current, ...patch, updatedAt: Date.now() }))
  const updateAccount = (patch: Partial<AuthState['account']>, outer: Partial<AuthState> = {}) =>
    setState(current => ({ ...current, ...outer, account: { ...current.account, ...patch }, updatedAt: Date.now() }))
  const waitForAccount = async (pending: AuthState['pending']) => {
    if (!responseDelay) return
    update({ pending })
    await new Promise<void>(resolve => { timer.current = window.setTimeout(resolve, responseDelay) })
  }
  const link = () => {
    updateAccount({ action: 'link', challenge: null,
      contact: { status: 'VERIFIED', maskedEmail: 'r•••@e•••.test', emailProof: proof(now) } }, { pending: 'link', issue: null })
    timer.current = window.setTimeout(() => updateAccount({ action: undefined, identities: [...identities, google] }, {
      pending: null, accountSuccess: { id: Date.now(), message: 'Google 로그인 수단을 연결했어요.' },
    }), 600)
  }
  const fakeAccount: AccountActions = {
    refreshAccountEmailProof: async () => {},
    cancelAction: async () => {
      await waitForAccount('email-change-cancel')
      updateAccount({ action: undefined, challenge: null, verifyAt: 0, unlink: null }, { issue: null, pending: null })
      return true
    },
    closeAccount: () => choose('login'),
    openAccount: async () => choose('account'),
    dismissAccountSuccess: () => update({ accountSuccess: undefined }),
    startSecurityAction: async action => {
      if (action === 'link' && (state.account.contact?.emailProof?.validUntil ?? 0) > now) { link(); return }
      updateAccount({ action, challenge: null, unlink: action === 'unlink' ? { userId, identity: google } : null }, { issue: null })
    },
    requestEmailProof: async () => {
      await waitForAccount('proof-request')
      updateAccount({ challenge: { id: challengeId + ':' + ++challengeRevision.current, expiresAt: now + 300_000 },
        resendAt: now + 60_000, resendLimited: false }, { issue: null, pending: null })
    },
    requestEmailChange: async address => {
      await waitForAccount('email-change-request')
      updateAccount({ challenge: { id: challengeId + ':' + ++challengeRevision.current, changeEmail: address, expiresAt: now + 300_000 },
        changeResendAt: now + 60_000, changeResendLimited: false }, { issue: null, pending: null })
    },
    verifyEmailProof: async code => {
      await waitForAccount('proof-verify')
      if (code !== '123456') { update({ issue: issue('OTP_INVALID', 401), pending: null }); return false }
      if (state.account.challenge?.changeEmail) {
        updateAccount({ action: undefined, challenge: null, contact: {
          status: 'VERIFIED', maskedEmail: 'n•••@e•••.test', emailProof: proof(now),
        } }, { issue: null, pending: null, accountSuccess: { id: Date.now(), message: '이메일을 변경했어요.' } })
        return true
      }
      if (state.account.action === 'link') { link(); return true }
      updateAccount({ challenge: null, contact: { status: 'VERIFIED', maskedEmail: 'r•••@e•••.test', emailProof: proof(now) } }, { issue: null, pending: null })
      return true
    },
    confirmGoogle: async () => updateAccount({ action: undefined, identities: [...identities], unlink: null }, {
      issue: null, accountSuccess: { id: Date.now(), message: 'Google 계정 연결을 해제했어요.' },
    }),
    cachedDevices: () => null,
    readDevices: async () => ({ userId, currentDeviceId: null, devices: [] }),
    logoutOtherDevices: async () => true,
  }
  return <>
    <details open data-preview-tools><summary>인증 상태 선택 · 합성 데이터</summary>
      <div className={styles.controls}>
        <label>화면 및 상태<select value={scenario} onChange={event => choose(event.target.value as Scenario)}>
          {Object.entries(scenarios).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
        </select></label>
        <Button onClick={() => choose(scenario)}>다시 시작</Button>
        <Button onClick={() => { offset.current += 60_000; setNow(Date.now() + offset.current) }}>1분 경과</Button>
        <Button onClick={() => { offset.current += 301_000; setNow(Date.now() + offset.current) }}>5분 경과</Button>
        <Button onClick={onBack}>검수 메뉴</Button>
      </div>
      <p className="muted small">합성 인증코드 123456 · 실제 메일, API, Google 이동 없음</p>
    </details>
    {state.status === 'authenticated' ? scenario === 'devices' ? <DevicesReview onBack={() => choose('account')} />
      : <AccountSettings key={revision} state={state} controller={fakeAccount} now={now} onBack={() => choose('login')} DevicesPage={DevicesReview} />
      : state.status !== 'anonymous' ? <><AuthFeedback state={{ ...state, issue: null }} />
        <AuthSessionStatus checking={state.status === 'checking'} busy={state.pending !== null} issue={state.issue} onRetry={() => choose('login')} /></>
      : <LoginScreens key={revision} state={state} now={now} hidden={!!legal} onLegal={setLegal} onDemo={() => {}}
        legalLinks={{ terms: '?authAccount=1#terms', privacy: '?authAccount=1#privacy' }}
        initialEmail={scenario === 'invalid' ? 'abc@' : ['entered', 'failed', 'network', 'issue-limited', 'sending', 'google-enter-valid', 'google-requesting'].includes(scenario) ? email : ''}
        controller={{
          requestOtp: async address => {
            update({ pending: 'request', issue: null })
            timer.current = window.setTimeout(() => update({ pending: null, challenge: { id: challengeId, email: address || email, expiresAt: Date.now() + 300_000 },
              resendAt: Date.now() + 60_000, resendLimited: false }), 600)
          },
          verifyOtp: async code => { if (code === '123456') choose('account'); else update({ issue: issue('OTP_INVALID', 401) }) },
          cancelOtp: async () => update({ challenge: null, issue: null, signup: state.signup?.link ? undefined : state.signup }),
          googleLogin: async () => choose('google-existing'),
        }} />}
    {legal && <LegalScreen document={legal} example={[{ heading: '검수용 예시', text: '합성 화면입니다.' }]} onBack={() => setLegal(null)} />}
  </>
}

export default function AuthenticationReview() {
  const query = new URLSearchParams(location.search)
  const initial = previewOption<Scenario>('scenario', scenarios, 'login')
  const [theme, setTheme] = useState<DisplayTheme>(query.get('theme') === 'deload' ? 'deload' : 'normal')
  return <AppShell tab="settings" authenticated={false} displayTheme={theme} onNavigate={() => {}}>
    <div className={styles.controls} aria-label="인증 Preview 테마" data-preview-tools>
      <Button aria-pressed={theme === 'normal'} onClick={() => setTheme('normal')}>일반</Button>
      <Button aria-pressed={theme === 'deload'} onClick={() => setTheme('deload')}>디로딩</Button>
    </div>
    <AuthenticationReviewContent initial={initial} responseDelay={query.has('slowAccount') ? 500 : 0} onBack={() => { if (!framed) location.href = './common-ui-preview.html' }} />
  </AppShell>
}
