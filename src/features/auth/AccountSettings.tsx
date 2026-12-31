import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ComponentType, ReactNode, Ref } from 'react'
import { navigateBack, useScreenHistory } from '../../app/navigation.ts'
import { usePageRead } from '../../app/usePageRead.ts'
import { readFailure } from '../../app/read-deadline.ts'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { ActionButton } from '../../components/common-ui/ActionButton.tsx'
import ui from '../../components/ui.module.css'
import { OtpRequestLimit } from './AuthFeedback.tsx'
import { durationLabel } from '../../components/duration.ts'
import { ErrorDetails } from '../../components/common-ui/ErrorDetails.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { AccountIcon, AccountItem, AccountNote, AccountStatus } from './AccountDetailUi.tsx'
import type { DeviceLogout } from './api.ts'
import type { AuthController, AuthState } from './controller.ts'
import { isLoginEmail } from './controller.ts'
import { maskEmail } from './email-display.ts'
import { OtpInput, OtpTiming, OtpResend } from './OtpInput.tsx'
import { AccountDevices } from './LoggedInDevices.tsx'
import type { DevicesNavigation } from './LoggedInDevices.tsx'
import { AccountStage } from './AccountStage.tsx'
import styles from './AccountSettings.module.css'
import controls from './AuthControls.module.css'

export type AccountActions = Pick<AuthController, 'refreshAccountEmailProof' | 'cancelAction' | 'requestEmailChange' |
  'requestEmailProof' | 'dismissAccountSuccess' | 'closeAccount' | 'openAccount' | 'startSecurityAction' |
  'confirmGoogle' | 'verifyEmailProof' | 'cachedDevices' | 'readDevices' | 'logoutOtherDevices'>

export function AccountSettings({ state, controller, now, headingRef, onBack, DevicesPage, localDeviceId, activeEditor, onCurrentLogout, proofOnly = false, proofBackLabel = '초기화 화면으로', children }: {
  state: AuthState; controller?: AccountActions; now: number; headingRef?: Ref<HTMLHeadingElement>; onBack?: () => void
  DevicesPage?: ComponentType<DevicesNavigation>; localDeviceId?: string | null; activeEditor?: string | null; proofOnly?: boolean; proofBackLabel?: string; onCurrentLogout?: (request: DeviceLogout) => void; children?: ReactNode
}) {
  const account = state.account, busy = state.pending !== null
  const requestingProof = state.pending === 'proof-request'
  const contact = account.contact
  const [email, setEmail] = useState('')
  const [nativeEmailValid, setNativeEmailValid] = useState(false)
  const { action } = account
  const clock = Math.max(now, state.updatedAt)
  const verified = contact?.status === 'VERIFIED'
  const proof = verified && state.pending !== 'restore' ? contact.emailProof : null
  const proofSeconds = proof?.validUntil == null ? 0 : Math.max(0, Math.ceil((proof.validUntil - clock) / 1000))
  const recent = proofSeconds > 0
  const monitorProof = recent && !busy
  useEffect(() => {
    if (!controller || !monitorProof) return
    const abort = new AbortController()
    let refreshing = false
    const refresh = async () => {
      if (refreshing || document.visibilityState !== 'visible') return
      refreshing = true
      try { await controller.refreshAccountEmailProof(abort.signal) }
      finally { refreshing = false }
    }
    const timer = window.setInterval(() => void refresh(), 30_000)
    const visible = () => { void refresh() }
    document.addEventListener('visibilitychange', visible)
    return () => {
      abort.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [controller, monitorProof])
  const changing = !!action
  const changingEmail = action === 'change' && (recent || state.pending === 'email-change-request' ||
    (state.pending === 'proof-verify' || state.pending === 'email-change-cancel') && !!account.challenge?.changeEmail)
  const challenge = account.challenge?.changeEmail && !changingEmail ? null : account.challenge
  const connectingGoogle = action === 'link' && (recent || state.pending === 'link' || state.pending === 'link-navigation')
  const disconnectingGoogle = action === 'unlink' && (recent || state.pending === 'identity-unlink')
  const stage = !changing && !proofOnly ? 'methods' : !proofOnly && connectingGoogle ? 'google-link'
    : !proofOnly && disconnectingGoogle ? 'google-unlink' : challenge
      ? challenge.changeEmail ? 'change-code' : 'proof-code' : changingEmail ? 'change-email' : 'proof-request'
  const challengeId = challenge?.id
  const [entry, setEntry] = useState({ challengeId, code: '' })
  if (entry.challengeId !== challengeId) setEntry({ challengeId, code: '' })
  const code = entry.challengeId === challengeId ? entry.code : ''
  const setCode = (code: string) => setEntry({ challengeId, code })
  const wait = Math.max(0, Math.ceil((account.resendAt - clock) / 1000))
  const changeWait = Math.max(0, Math.ceil((account.changeResendAt - clock) / 1000))
  const proofLimit = account.resendLimited ? wait : 0
  const changeLimit = account.changeResendLimited ? changeWait : 0
  const requestLimit = changing && recent ? changeLimit : proofLimit
  const requestingChange = state.pending === 'email-change-request'
  const verifyWait = Math.max(0, Math.ceil((account.verifyAt - clock) / 1000))
  const remaining = challenge ? Math.max(0, Math.ceil((challenge.expiresAt - clock) / 1000)) : 0
  const validEmail = nativeEmailValid && isLoginEmail(email.trim())
  const verifyDisabled = busy || !remaining || verifyWait > 0 || !!challenge?.verificationUnavailable
  const clear = () => setEntry(current => current.challengeId === challengeId ? { challengeId, code: '' } : current)
  const cancel = () => {
    void controller?.cancelAction().then(done => {
      if (!done) { clear(); return }
      setEmail('')
      if (proofOnly) onBack?.()
    })
  }
  const request = () => {
    if (busy || waitSeconds > 0 || changingEmail && !challenge?.changeEmail && !validEmail) return
    if (changingEmail) void controller?.requestEmailChange(challenge?.changeEmail ?? email).then(clear)
    else void controller?.requestEmailProof().then(clear)
  }
  const waitSeconds = changingEmail ? changeWait : wait
  const google = account.identities.some(identity => identity.provider === 'google')
  const emailLinked = verified && account.identities.some(identity => identity.provider === 'email')
  const [devicesOpen, setDevicesOpen] = useScreenHistory('account-devices:' + (state.userId ?? 'review'), false)
  const [openingDevices, setOpeningDevices] = useState(false)
  const [preparedDevices, setPreparedDevices] = useState(false)
  const canPrepareDevices = !!controller && !devicesOpen && !proofOnly && !changing && !busy && state.status === 'authenticated'
  const devicesRead = usePageRead(canPrepareDevices)
  if (openingDevices && !canPrepareDevices) setOpeningDevices(false)
  const deviceFeedback = useSuccessToast(!devicesOpen && !proofOnly ? state.userId : null)
  const success = state.accountSuccess
  const issueTone = state.issue?.tone ?? 'error'
  const issuanceOnly = waitSeconds > 0 && verifyWait === 0 && state.issue?.code === 'OTP_RATE_LIMITED'
  const issueMessage = issuanceOnly ? undefined : state.issue?.message
  const feedback = useReadErrorToast(account.loaded && !busy && !challenge && !devicesOpen ? issueMessage : null, issueTone)
  const recovery = useReadRecoveryToast(!devicesOpen ? state.userId : null, state.pending === 'account' ? 'pending' : account.loaded ? 'ready' : 'failed')
  useEffect(() => {
    if (devicesOpen && success) controller?.dismissAccountSuccess(success.id)
  }, [controller, devicesOpen, success])
  const devicesHeading = useRef<HTMLHeadingElement>(null)
  const devicesLink = useRef<HTMLButtonElement>(null)
  const openedDevices = useRef(false)
  useLayoutEffect(() => {
    if (devicesOpen) {
      devicesHeading.current?.focus({ preventScroll: true })
    } else if (openedDevices.current) {
      devicesLink.current?.focus({ preventScroll: true })
    }
  }, [devicesOpen])
  if (devicesOpen && !proofOnly) {
    const navigation = { headingRef: devicesHeading, onBack: () => navigateBack(() => setDevicesOpen(false, true)) }
    if (DevicesPage) return <DevicesPage {...navigation} />
    if (controller) return <AccountDevices {...navigation} state={state} controller={controller} prepared={preparedDevices}
      localDeviceId={localDeviceId} activeEditor={activeEditor} onCurrentLogout={onCurrentLogout} />
  }
  return <><section className={styles.page} aria-label="계정 설정" aria-busy={busy}>
    <RecordSubpageHeader title={proofOnly ? '이메일 재인증' : '계정 설정'} backLabel={proofOnly ? proofBackLabel : '설정으로'} backDisabled={busy} headingRef={headingRef}
      onBack={() => {
        if ((changing || proofOnly) && account.loaded) { cancel(); return }
        clear()
        if (onBack) onBack()
        else controller?.closeAccount()
      }} />
    {!account.loaded ? busy && !state.issue ? <LoadingSkeleton layout="settings" label="계정 정보를 확인하고 있어요." /> : <ReadError
      layout="page" title="계정 정보를 불러오지 못했어요"
      action={<RefreshButton appearance="retry" disabled={!controller} locked={busy} loading={state.pending === 'account'}
        failure={state.issue?.message} onRefresh={() => recovery.retry(() => { clear(); void controller?.openAccount() })} />} /> : <>
      <Card className={styles.card}>
        <AccountStage stage={stage}>
        {stage === 'methods' ? <>
          <h2>로그인 수단</h2>
          <div className={styles.provider}>
            <AccountItem icon="email" title="이메일 로그인" description={contact?.maskedEmail ?? '확인 불가'}
              status={emailLinked && <AccountStatus positive>연결됨</AccountStatus>} />
            <Button className={styles.action} pending={busy} disabled={!controller || !verified}
              onClick={() => { setEmail(''); void controller?.startSecurityAction('change') }}>이메일 변경</Button>
          </div>
          <div className={styles.provider}>
            <AccountItem icon="google" title="Google 로그인" description="Google 계정으로 인증"
              status={<AccountStatus positive={google}>{google ? '연결됨' : '미연결'}</AccountStatus>} />
            <Button className={styles.action} data-connect={!google || undefined} pending={busy} disabled={!controller || !verified}
              onClick={() => void controller?.startSecurityAction(google ? 'unlink' : 'link')}>
              {google ? 'Google 계정 연결 해제' : 'Google 계정 연결'}
            </Button>
          </div>
        </> : stage === 'google-link' ? <>
          <h2>Google 계정 연결</h2>
          <LoadingSkeleton layout="settings" label="Google 연결을 준비하고 있어요." />
        </> : stage === 'google-unlink' ? <>
          <h2 className={styles.authTitle}>Google 계정 연결을 해제할까요?</h2>
          <AccountNote>이메일 로그인과 운동 기록은 그대로 유지돼요.</AccountNote>
          <div className={controls.actionPair}>
            <ActionButton pending={busy} onClick={cancel}>취소</ActionButton>
            <ActionButton pending={busy} loading={state.pending === 'identity-unlink'}
              appearance="warning" onClick={() => void controller?.confirmGoogle()}>연결 해제</ActionButton>
          </div>
        </> : <form className={styles.authForm} onSubmit={event => {
          event.preventDefault()
          if (!challenge) { request(); return }
          if (verifyDisabled || code.length !== 6) return
          void controller?.verifyEmailProof(code).then(verified => {
            if (verified && challenge.changeEmail) setEmail('')
            if (!verified) clear()
          })
        }}>
          <h2 className={styles.authTitle}>{changingEmail ? '이메일 변경' : '이메일 재인증'}</h2>
          {challenge ? <>
            <AccountItem icon="email" title={challenge.changeEmail ? maskEmail(challenge.changeEmail) : contact?.maskedEmail ?? ''}
              description={challenge.localCode ? '설정된 테스트 코드를 입력해 주세요.' :
                challenge.changeEmail ? '새 이메일로 전송된 인증코드를 입력해 주세요.' : '이메일로 전송된 인증코드를 입력해 주세요.'} />
            <hr className={styles.divider} />
            <OtpInput id="account-code" code={code} onChange={setCode} disabled={verifyDisabled} />
            <OtpTiming id="account-code-hint" remaining={remaining} verificationUnavailable={challenge.verificationUnavailable} />
            {issueMessage && <div id="auth-feedback"><StatusNotice error block>{issueMessage}<ErrorDetails details={state.issue?.details} /></StatusNotice></div>}
          </> : changingEmail ? <>
            <AccountItem icon="email" title={contact?.maskedEmail ?? ''} description="현재 로그인 이메일" />
            <hr className={styles.divider} />
            <label className={ui.field}>새 이메일 주소
              <input className={ui.input} type="email" maxLength={254} required autoComplete="off" autoCapitalize="none"
                placeholder="example@email.com" spellCheck={false} value={email} disabled={busy} onChange={event => {
                  setEmail(event.target.value)
                  setNativeEmailValid(event.currentTarget.validity.valid)
                }} />
            </label>
            <AccountNote>변경한 이메일은 로그인과 보안 인증에 사용돼요.</AccountNote>
          </> : <AccountItem icon="email" title={contact?.maskedEmail ?? ''} description="계속하려면 이 이메일로 인증해 주세요." />}
          {!challenge && <OtpRequestLimit seconds={requestLimit} />}
          <div className={controls.actionPair}>
            <ActionButton pending={busy} onClick={cancel}>취소</ActionButton>
            <ActionButton type="submit" appearance="primary" pending={busy} loading={requestingProof || requestingChange || state.pending === 'proof-verify'}
              disabled={!busy && (challenge ? code.length !== 6 || verifyDisabled : waitSeconds > 0 || changingEmail && !validEmail)}>
              {challenge ? verifyWait ? durationLabel(verifyWait * 1000) + ' 후 확인' : changingEmail ? '확인 및 변경' : '확인'
                : waitSeconds ? waitSeconds + '초 후 요청' : '인증코드 요청'}
            </ActionButton>
          </div>
          {challenge && <OtpResend seconds={waitSeconds} pending={busy} onRequest={request} />}
        </form>}
        </AccountStage>
      </Card>
      {!proofOnly && <>
      <Card className={`${styles.card} ${styles.devices}`}>
        <Button variant="quiet" className={styles.deviceLink} ref={devicesLink} pending={busy || openingDevices} disabled={changing}
          aria-label="로그인된 기기 관리" onClick={() => {
            const open = (prepared: boolean) => {
              openedDevices.current = true
              setPreparedDevices(prepared)
              setOpeningDevices(false)
              setDevicesOpen(true)
            }
            if (!controller || !state.userId || controller.cachedDevices(state.userId)) {
              open(false)
              return
            }
            const owner = state.userId
            setOpeningDevices(true)
            void devicesRead.read(signal => controller.readDevices(owner, signal), () => open(true), error => {
              setOpeningDevices(false)
              deviceFeedback.show(readFailure(error, '로그인된 기기를 불러오지 못했어요.'), 'error')
            })
          }}>
          <AccountItem icon="devices" title="로그인된 기기 관리" description="로그인 확인 · 원격 로그아웃"
            status={<AccountStatus><AccountIcon name="forward" /></AccountStatus>} />
        </Button>
      </Card></>}
    </>}
  </section>{controller && <Toast toast={deviceFeedback.toast ?? feedback.toast ?? recovery.toast ?? (success ? { ...success, tone: success.tone ?? 'success' } : null)}
    onDismiss={deviceFeedback.toast ? deviceFeedback.dismiss : feedback.toast ? feedback.dismiss : recovery.toast ? recovery.dismiss : controller.dismissAccountSuccess} bottomClearance="var(--tabs-height, 56px)" />}{children}</>
}
