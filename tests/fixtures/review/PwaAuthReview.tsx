import { useEffect, useRef, useState } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import { RecordSubpageHeader } from '../../../src/components/RecordSubpageHeader.tsx'
import { Button } from '../../../src/components/ui.tsx'
import { Toast } from '../../../src/components/common-ui/Toast.tsx'
import { useSuccessToast } from '../../../src/components/common-ui/useSuccessToast.ts'
import { LoginScreens } from '../../../src/features/auth/LoginScreens.tsx'
import { maskEmail } from '../../../src/features/auth/email-display.ts'
import { AuthFeedback } from '../../../src/features/auth/AuthFeedback.tsx'
import { AuthSessionStatus } from '../../../src/features/auth/AuthSessionStatus.tsx'
import { LegalScreen } from '../../../src/features/auth/LegalScreen.tsx'
import type { LegalExample } from '../../../src/features/auth/LegalScreen.tsx'
import type { LegalDocument } from '../../../src/features/auth/legal-document.ts'
import type { AuthState } from '../../../src/features/auth/controller.ts'
import { authIssue } from '../../../src/features/auth/controller.ts'
import { AuthError } from '../../../src/features/auth/api.ts'
import { emptyAccount } from '../../../src/features/auth/account.ts'
import { useAccountTier } from '../../../src/features/auth/context.ts'
import { usePreviewHref } from './preview-tier.ts'
import { SettingsMain } from '../../../src/features/settings/SettingsMain.tsx'
import { PwaStatusView } from '../../../src/pwa/PwaStatus.tsx'
import { AppUpdateView } from '../../../src/pwa/AppUpdateBoundary.tsx'
import { previewReleaseNotes } from './pwa-update-notes.ts'
import type { UpdateBlock } from '../../../src/pwa/PwaStatus.tsx'
import type { PwaVersion } from '../../../src/pwa/registration.ts'
import { navigateBack, useScreenHistory } from '../../../src/app/navigation.ts'
import styles from './CommonUiPreview.module.css'
import assetStyles from './PwaAuthReview.module.css'
import '../../../src/features/auth/auth.css'

const reviewEmail = 'review@example.test'
const reviewLegalLinks = { terms: '?pwaAuth=1#terms', privacy: '?pwaAuth=1#privacy' }
const authCases = {
  login: '기본 로그인',
  sent: '발송 완료 · 재전송 대기',
  failed: '발송 실패',
  wrong: '잘못된 코드',
  expired: '유효시간 만료',
  limited: '입력 제한',
  resend: '재전송 가능',
  long: '긴 이메일 주소',
  sending: '인증코드 발송 중',
  verifying: '인증코드 검증 중',
  'google-moving': 'Google로 이동 중',
  'google-failed': 'Google 복귀 실패',
  'google-unconfirmed': 'Google 로그인 결과 확인 불가',
  checking: '세션 확인 중',
  unavailable: '세션 확인 불가',
} as const
type AuthCase = keyof typeof authCases

const legalExample: Record<LegalDocument, LegalExample> = {
  terms: [
    { heading: '제1조 목적', text: '이용약관의 목적이 들어갈 자리입니다.' },
    { heading: '제2조 서비스 이용', text: '운동 기록 서비스 이용에 관한 조항이 들어갈 자리입니다.' },
  ],
  privacy: [
    { heading: '제1조 처리방침 안내', text: '개인정보 처리방침의 주요 안내가 들어갈 자리입니다.' },
    { heading: '제2조 이용자의 권리', text: '이용자의 권리와 관련 절차를 안내할 자리입니다.' },
  ],
}

function authExample(scenario: AuthCase, now: number, email = reviewEmail): AuthState {
  const failed = scenario === 'failed'
  const limited = scenario === 'limited'
  const message = failed ? '발송 요청이 완료되지 않았습니다.' : limited ? '입력 제한에 도달했습니다. 안내된 시간이 지난 뒤 다시 시도해 주세요.' :
    scenario === 'wrong' ? '코드가 맞지 않거나 만료됐습니다. 받은 메일과 유효시간을 확인해 주세요.' : ''
  const otp = ['sent', 'failed', 'wrong', 'expired', 'limited', 'resend', 'long', 'sending', 'verifying'].includes(scenario)
  const challenge = !otp ? null : {
    id: failed || scenario === 'sending' ? null : 'review-challenge',
    email: scenario === 'long' ? `${'overload-review-'.repeat(4)}sets@training.example.test` : email,
    expiresAt: scenario === 'expired' ? now : now + 300_000,
  }
  const issue = scenario === 'google-failed' ? authIssue(new AuthError('GOOGLE_FAILED'))
    : scenario === 'google-unconfirmed' ? authIssue(new AuthError('GOOGLE_NOT_CONFIRMED'))
      : scenario === 'unavailable' ? authIssue(new AuthError('NETWORK')) : message ? { code: scenario, message } : null
  return {
    status: scenario === 'checking' ? 'checking' : scenario === 'unavailable' ? 'unavailable' : 'anonymous',
    userId: null, pending: scenario === 'sending' ? 'request' : scenario === 'verifying' ? 'verify'
      : scenario === 'google-moving' ? 'google' : scenario === 'checking' ? 'restore' : null,
    challenge, verifyAt: limited ? now + 120_000 : 0,
    resendAt: limited ? now + 120_000 : scenario === 'sent' || failed ? now + 57_000 : 0,
    issue, notice: '', updatedAt: now, accountOpen: false, account: emptyAccount(),
  }
}

function AuthReview({ onBack, initialLegal }: { onBack: () => void; initialLegal: LegalDocument | null }) {
  const [scenario, setScenario] = useState<AuthCase>('login')
  const [state, setState] = useState(() => authExample('login', Date.now()))
  const [clock, setClock] = useState(() => Date.now())
  const [reset, setReset] = useState(0)
  const [legal, setLegal] = useScreenHistory<LegalDocument | null>('pwa-auth-legal-review', initialLegal)
  const feedback = useSuccessToast('pwa-auth-review')
  const retry = useRef<number | undefined>(undefined)
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000)
    return () => { window.clearInterval(timer); window.clearTimeout(retry.current) }
  }, [])
  const load = (next: AuthCase) => {
    window.clearTimeout(retry.current)
    setScenario(next)
    setState(authExample(next, Date.now()))
  }
  return <>
    {!legal && <details open>
      <summary>인증 상태 선택 · Mock</summary>
      <div className={styles.controls}>
        <label>인증 상태 <select value={scenario} onChange={event => load(event.target.value as AuthCase)}>
          {Object.entries(authCases).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <Button onClick={() => { load('login'); setReset(value => value + 1) }}>초기화</Button>
        <Button onClick={onBack}>검토 메뉴</Button>
      </div>
    </details>}
    {state.status === 'anonymous' ? <LoginScreens key={reset} state={state} now={clock} hidden={!!legal} legalLinks={reviewLegalLinks} onLegal={setLegal} controller={{
      requestOtp: async email => setState(authExample('sent', Date.now(), email.trim())),
      verifyOtp: async () => setState(current => ({ ...current, issue: authExample('wrong', Date.now()).issue })),
      cancelOtp: () => load('login'),
      googleLogin: () => feedback.show('Mock에서 Google 로그인 선택을 확인했어요.', 'info'),
    }} /> : <>
      <AuthFeedback state={state} />
      <AuthSessionStatus checking={state.status === 'checking'} busy={state.pending !== null} onRetry={() => {
        setState(current => ({ ...current, pending: 'restore', issue: null }))
        retry.current = window.setTimeout(() => load('login'), 450)
      }} />
    </>}
    {legal && <LegalScreen document={legal} example={legalExample[legal]} onBack={() => navigateBack(() => setLegal(null, true))} />}
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} />
  </>
}

const versionCases = {
  unconfirmed: '버전 미확인', checking: '확인 중', current: '최신 버전', preparing: '다운로드 및 검증 중',
  waiting: '업데이트 가능', workout: '운동 진행 중', unsaved: '미저장·미전송', updating: '업데이트 적용 중', failed: '확인 실패',
} as const
type VersionCase = keyof typeof versionCases

export function PwaStatusReview({ onBack }: { onBack: () => void }) {
  const [mode, setMode] = useState<VersionCase>('unconfirmed')
  const [platform, setPlatform] = useState('ios')
  const [prompt, setPrompt] = useState(false)
  const feedback = useSuccessToast('pwa-install-review')
  const updateBlock: UpdateBlock | undefined = mode === 'workout' || mode === 'unsaved' ? mode : undefined
  const version: PwaVersion = mode === 'workout' || mode === 'unsaved' ? 'waiting' : mode
  return <>
    <details open>
      <summary>앱 관리 상태 선택 · Mock</summary>
      <div className={styles.controls}>
        <label>실행 환경 <select value={platform} onChange={event => setPlatform(event.target.value)}>
          <option value="ios">iOS Safari</option>
          <option value="native">네이티브 설치를 지원하는 브라우저</option>
          <option value="unsupported">설치 이벤트가 없는 브라우저</option>
          <option value="standalone">설치형 PWA</option>
        </select></label>
        <label>앱 버전 상태 <select value={mode} onChange={event => { setPrompt(false); setMode(event.target.value as VersionCase) }}>
          {Object.entries(versionCases).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <Button onClick={onBack}>검토 메뉴</Button>
      </div>
    </details>
    <AppUpdateView currentVersion="0.1.0" state={{ version, prompt, applying: version === 'updating',
      kind: 'optional', issue: updateBlock, notes: previewReleaseNotes,
      policy: { latestVersion: '0.2.2', minimumSupportedVersion: '0.1.0' } }}
      onDismiss={() => setPrompt(false)} onApply={() => { if (!updateBlock) setMode('updating') }}>
      <PwaStatusView version={version} release="v0.1.0" ios={platform === 'ios'} standalone={platform === 'standalone'}
        updateAvailable={version === 'waiting'} onCheck={async () => {
          if (version === 'waiting') { setPrompt(true); return { latest: false } }
          setMode('checking')
          await new Promise(resolve => window.setTimeout(resolve, 650))
          setMode('current')
          return { latest: true }
        }}
        onInstall={platform === 'native' ? async () => feedback.show('Mock에서 브라우저 설치 기능 선택을 확인했어요.', 'info') : undefined} />
    </AppUpdateView>
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} />
  </>
}

export default function PwaAuthReview() {
  const tier = useAccountTier() ?? 'FREE'
  const href = usePreviewHref()
  const fragment = window.location.hash.slice(1)
  const initialLegal = fragment === 'terms' || fragment === 'privacy' ? fragment : null
  const directAuth = new URLSearchParams(location.search).has('auth')
  const [screen, setScreen] = useScreenHistory<'auth' | 'settings' | 'icon' | 'email' | null>('pwa-auth-review', initialLegal || directAuth ? 'auth' : null)
  const back = () => directAuth ? setScreen(null, true) : navigateBack(() => setScreen(null, true))
  return <AppShell authenticated={screen === 'settings'} tab="settings" onNavigate={tab => { if (tab !== 'settings') back() }}>
    {screen === 'auth' ? <AuthReview onBack={back} initialLegal={initialLegal} /> : screen === 'settings' ? <SettingsMain review tier={tier}
      account={{ email: maskEmail(reviewEmail), loginMethod: 'email', deviceCount: 1 }} onAccount={back} onRest={back} onCatalog={back} onLogout={back}
      reviewPwa={<PwaStatusReview onBack={back} />} /> : screen === 'icon' ? <IconReview onBack={back} /> : screen === 'email' ? <>
      <RecordSubpageHeader title="인증 이메일 · 모바일" onBack={back} backLabel="검토 메뉴" />
      <iframe className={assetStyles.emailFrame} src="./otp-login-preview.html" title="인증 이메일 모바일 미리보기" sandbox="allow-same-origin" />
    </> : <>
      <RecordSubpageHeader title="PWA 관리 및 인증 검토" />
      <p className="muted">Mock 검토 · 설치, 업데이트, Google 로그인과 이메일은 시연 상태로 표시됩니다.</p>
      <div className={styles.controls}>
        <Button onClick={() => setScreen('settings')}>설정 · 앱 관리</Button>
        <Button onClick={() => setScreen('auth')}>로그인 · 이메일 인증 · 약관</Button>
        <a href="./otp-login-preview.html" target="_blank" rel="noreferrer">인증 이메일 · PC</a>
        <Button onClick={() => setScreen('email')}>인증 이메일 · 모바일</Button>
        <Button onClick={() => setScreen('icon')}>Electric Blue 앱 아이콘</Button>
        <a href={href()}>공통 UI 검토</a>
      </div>
    </>}
  </AppShell>
}

function IconReview({ onBack }: { onBack: () => void }) {
  const standard = new URL('../../../public/icons/official-v1/icon-512.png', import.meta.url).href
  const maskable = new URL('../../../public/icons/official-v1/icon-maskable-512.png', import.meta.url).href
  const apple = new URL('../../../public/icons/official-v1/apple-touch-icon.png', import.meta.url).href
  return <>
    <RecordSubpageHeader title="Electric Blue 앱 아이콘" onBack={onBack} backLabel="검토 메뉴" />
    <div className={assetStyles.icons}>
      <figure><img src={standard} width="104" height="104" alt="검은 바탕의 파란색 O 심벌" /><figcaption>기본 192 · 512px</figcaption></figure>
      <figure><img src={maskable} width="104" height="104" alt="마스크 안전 영역에 배치한 O 심벌" /><figcaption>Maskable 192 · 512px</figcaption></figure>
      <figure><img src={apple} width="104" height="104" alt="iPhone용 O 심벌" /><figcaption>Apple Touch 180px</figcaption></figure>
    </div>
  </>
}
