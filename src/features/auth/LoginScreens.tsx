import { OtpInput } from './OtpInput.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui.tsx'
import ui from '../../components/ui.module.css'
import wordmark from '../../assets/OVERLOAD_white_transparent_4x.png'
import googleG from '../../assets/google-g.png'
import { supportAddressLink, supportRecipient } from '../settings/support-email.ts'
import { AuthFeedback, OtpResendWait } from './AuthFeedback.tsx'
import { durationLabel } from '../../components/duration.ts'
import { isLoginEmail } from './controller.ts'
import { isPublicDemoEmail, maskEmail } from './email-display.ts'
import type { AuthController, AuthState } from './controller.ts'
import { legalPaths } from './legal-document.ts'
import type { LegalDocument } from './legal-document.ts'
import styles from './LoginScreens.module.css'

const privateReview = import.meta.env?.MODE === 'private-review'
const demoSupport = supportRecipient(import.meta.env?.VITE_SUPPORT_EMAIL)

type Actions = Pick<AuthController, 'requestOtp' | 'verifyOtp' | 'cancelOtp' | 'googleLogin'>

export function LoginScreens({ state, controller, now, onLegal, legalLinks = legalPaths, hidden = false, initialEmail = '' }: {
  state: AuthState; controller: Actions; now: number; onLegal: (document: LegalDocument) => void
  legalLinks?: Record<LegalDocument, string>; hidden?: boolean; initialEmail?: string
}) {
  const [email, setEmail] = useState(initialEmail)
  const [nativeEmailValid, setNativeEmailValid] = useState(isLoginEmail(initialEmail))
  const [code, setCode] = useState('')
  const emailInput = useRef<HTMLInputElement>(null)
  const otpTitle = useRef<HTMLHeadingElement>(null)
  const legalTrigger = useRef<HTMLAnchorElement | null>(null)
  const busy = state.pending !== null
  const { challenge, signup } = state
  const otp = !!challenge
  const previousOtp = useRef(otp)
  useLayoutEffect(() => {
    if (hidden) return
    if (previousOtp.current !== otp) {
      previousOtp.current = otp
      if (otp) otpTitle.current?.focus({ preventScroll: true })
      else emailInput.current?.focus({ preventScroll: true })
    }
    if (legalTrigger.current) {
      legalTrigger.current.focus({ preventScroll: true })
      legalTrigger.current = null
    }
  }, [hidden, otp])
  const clock = Math.max(now, state.updatedAt ?? now)
  const resend = Math.max(0, Math.ceil((state.resendAt - clock) / 1000))
  const demo = !signup && !challenge && isPublicDemoEmail(email)
  const requestLimit = !demo && state.resendLimited ? resend : 0
  const verifyWait = Math.max(0, Math.ceil(((state.verifyAt ?? 0) - clock) / 1000))
  const remaining = challenge ? Math.max(0, Math.ceil((challenge.expiresAt - clock) / 1000)) : 0
  const codeDisabled = busy || !challenge || challenge.verificationUnavailable || remaining === 0 || verifyWait > 0
  const issuanceOnly = resend > 0 && verifyWait === 0 && state.issue?.code === 'OTP_RATE_LIMITED'
  const feedback = issuanceOnly ? { ...state, issue: null } : state
  const submitDisabled = challenge ? codeDisabled || code.length !== 6 :
    busy || !demo && resend > 0 || !signup?.link && (!nativeEmailValid || !isLoginEmail(email.trim()))
  const legalLink = (document: LegalDocument, label: string) => <a href={legalLinks[document]} onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    legalTrigger.current = event.currentTarget
    onLegal(document)
  }}>{label}</a>

  return <section className={styles.screen} hidden={hidden} aria-busy={busy} aria-label={otp ? '이메일 인증' : '로그인'}>
    <div className={styles.backSlot}>{challenge && <RecordSubpageHeader
      title={signup?.link ? 'Google 계정 연결 인증' : signup ? 'Google 가입 이메일 인증' : '이메일 인증'}
      headingRef={otpTitle} backDisabled={busy} backLabel={signup?.link ? '로그인으로' : '이메일 입력으로'}
      onBack={() => { setCode(''); void controller.cancelOtp() }} />}</div>
    <div className={styles.brand}>
      <img src={wordmark} width="3624" height="428" alt="OVERLOAD" />
      <p>기록하고, 더 강해지다.</p>
    </div>
    <div className={styles.intro}>
      {challenge ? <div className={styles.otpIntro}>
        <p>{challenge.localCode
          ? '서버에 설정한 6자리 테스트 코드를 입력해 주세요.'
          : state.pending === 'request' ? '인증코드를 보내는 중…' : '이메일로 전송된 6자리 코드를 입력해 주세요.'}</p>
        <p className={styles.address}>{signup?.link ? signup.maskedEmail : maskEmail(challenge.email)}</p>
      </div> : signup ? <div className={styles.otpIntro}>
        <h1>{signup.link ? '기존 계정이 있어요' : '이메일을 인증해 주세요'}</h1>
        <p id="auth-eligibility">{signup.link ? '이메일 인증을 완료하면 기존 운동 기록을 유지하면서 Google로도 로그인할 수 있어요.'
          : '로그인에 사용할 이메일을 입력해 주세요. 이미 가입한 주소라면 인증 후 그 계정에 Google을 연결합니다.'}</p>
        {signup.link && <p className={styles.address}>{signup.maskedEmail}</p>}
      </div> : <>
        {privateReview ? <p id="auth-eligibility" className={styles.eligibility}>허용된 검수 계정의 이메일로 로그인해 주세요.</p> : <>
          <p id="auth-eligibility" className={styles.eligibility}>만 14세 이상 이용할 수 있는 무료 공개 테스트베드입니다. 운영 중 데이터가 초기화될 수 있습니다.</p>
          <Button shape="control" className={styles.google} pending={busy} aria-describedby="auth-eligibility" onClick={() => controller.googleLogin()}>
            <img src={googleG} width="18" height="18" alt="" />
            {state.pending === 'google' ? 'Google로 이동 중…' : 'Google로 계속하기'}
          </Button>
          <div className={styles.divider}>또는</div>
        </>}
      </>}
    </div>

    <form className={styles.form} onSubmit={event => {
      event.preventDefault()
      if (submitDisabled) return
      if (challenge) { setCode(''); void controller.verifyOtp(code) }
      else void controller.requestOtp(email)
    }}>
      {challenge ? <OtpInput id="auth-code" fieldClass={styles.codeLabel} inputClass={styles.code}
        code={code} disabled={codeDisabled} onChange={setCode} /> : signup?.link ? null : <label className={ui.field} htmlFor="auth-email">이메일
        <input className={ui.input} ref={emailInput} id="auth-email" type="email" inputMode="email"
          autoComplete="email" autoCapitalize="none" spellCheck={false} enterKeyHint="go" placeholder="you@example.com"
          required maxLength={254} value={email} disabled={busy} aria-describedby="auth-feedback" onChange={event => {
            setEmail(event.currentTarget.value)
            setNativeEmailValid(event.currentTarget.validity.valid)
          }} />
      </label>}
      {demo && <p id="auth-demo-notice" className={styles.eligibility}>공동으로 이용하는 데모입니다. 입력한 내용은 다른 데모 이용자에게 보일 수 있으니 본인이나 타인의 개인정보와 민감정보를 입력하지 마세요.
        {demoSupport && <> 노출을 발견하면 <a href={supportAddressLink(demoSupport)}>고객지원 이메일</a>로 알려 주세요.</>}
      </p>}
      <div className={signup && !challenge ? ui.actionPair : 'stack'}>
      {signup && !challenge && <Button type="button" pending={busy} onClick={() => void controller.cancelOtp()}>취소</Button>}
      <Button variant="primary" shape="control" type="submit" disabled={!busy && submitDisabled} pending={busy}
        aria-describedby={challenge ? undefined : demo ? 'auth-eligibility auth-demo-notice' : 'auth-eligibility'}>
        {challenge ? state.pending === 'verify' ? '인증 중…' : verifyWait > 0 ? `${durationLabel(verifyWait * 1000)} 후 인증 가능` : '인증하기' :
          state.pending === 'request' ? '인증코드 요청 중…' : demo ? '데모 시작하기' : privateReview ? '로그인' : resend > 0 && !requestLimit ? `${resend}초 후 요청 가능` : signup ? '인증코드 요청' : '이메일로 계속하기'}
      </Button>
      </div>
    </form>

    <AuthFeedback state={feedback} sentenceBreaks requestLimitSeconds={challenge ? 0 : requestLimit} />
    {challenge ? <div className={styles.otpFooter}>
      <p id="auth-code-hint" className={styles.codeCaption}>
        <span className={remaining === 0 ? styles.expired : undefined}>{challenge.verificationUnavailable ? '새 코드 요청 필요' : remaining > 0 ?
          `유효시간 ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}` : '코드 만료'}</span>
        <span>최대 5회 입력</span>
      </p>
      <div className={styles.resend}>
        {!challenge.localCode && <span>코드를 받지 못하셨나요?</span>}
        <Button variant="quiet" shape="control" disabled={resend > 0} pending={busy}
          onClick={() => { setCode(''); void controller.requestOtp(challenge.email) }}>
          {challenge.localCode ? '코드 다시 요청' : '인증코드 재전송'}
        </Button>
      </div>
      <OtpResendWait seconds={resend} />
      <p>새 코드를 요청하면 기존 코드는 사용할 수 없습니다.</p>
    </div> : <div className={styles.legal}>
      {privateReview ? <p>{legalLink('terms', '이용약관')}</p> : <p>{signup ? '인증코드를 요청하면' : '계속하기를 선택하면'} 만 14세 이상임을 확인하고 {legalLink('terms', '이용약관')}에 동의하게 됩니다.</p>}
      <p>개인정보 처리에 관한 사항은 {legalLink('privacy', '개인정보 처리방침')}을 확인해 주세요.</p>
    </div>}
  </section>
}
