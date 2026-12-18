import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ComponentType, ReactNode, Ref } from 'react'
import { navigateBack, useScreenHistory } from '../../app/navigation.ts'
import { usePageRead } from '../../app/usePageRead.ts'
import { readFailure } from '../../app/read-deadline.ts'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import ui from '../../components/ui.module.css'
import { OtpRequestLimit } from './AuthFeedback.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { ContentError } from '../../components/common-ui/ContentFeedback.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { AccountIcon, AccountItem, AccountNote, AccountStatus } from './AccountDetailUi.tsx'
import type { DeviceLogout } from './api.ts'
import type { AuthController, AuthState } from './controller.ts'
import { IdentityManagement } from './IdentityManagement'
import { AccountDevices } from './LoggedInDevices.tsx'
import type { DevicesNavigation } from './LoggedInDevices.tsx'
import styles from './AccountSettings.module.css'

export function AccountSettings({ state, controller, now, headingRef, onBack, DevicesPage, localDeviceId, activeEditor, onCurrentLogout, proofOnly = false, proofBackLabel = '초기화 화면으로', children }: {
  state: AuthState; controller?: AuthController; now: number; headingRef?: Ref<HTMLHeadingElement>; onBack?: () => void
  DevicesPage?: ComponentType<DevicesNavigation>; localDeviceId?: string | null; activeEditor?: string | null; proofOnly?: boolean; proofBackLabel?: string; onCurrentLogout?: (request: DeviceLogout) => void; children?: ReactNode
}) {
  const account = state.account, busy = state.pending !== null
  const requestingProof = state.pending === 'proof-request'
  const contact = account.contact
  const [changeDraft, setChangeDraft] = useState<{ email: string; requested: boolean } | null>(null)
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
  const changing = !proofOnly && changeDraft !== null
  const challenge = account.challenge?.changeEmail && (!changing || !recent) ? null : account.challenge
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
  const clear = () => setCode('')
  const cancelChange = async () => {
    if (!controller || !changeDraft || !await controller.cancelEmailChange(changeDraft.requested)) return
    clear()
    setChangeDraft(null)
  }
  const [devicesOpen, setDevicesOpen] = useScreenHistory('account-devices:' + (state.userId ?? 'review'), false)
  const [openingDevices, setOpeningDevices] = useState(false)
  const [preparedDevices, setPreparedDevices] = useState(false)
  const canPrepareDevices = !!controller && !devicesOpen && !proofOnly && !changing && !busy && state.status === 'authenticated'
  const devicesRead = usePageRead(canPrepareDevices)
  if (openingDevices && !canPrepareDevices) setOpeningDevices(false)
  const deviceFeedback = useSuccessToast(!devicesOpen && !proofOnly ? state.userId : null)
  const success = state.accountSuccess
  const issueTone = state.issue?.code === 'EMAIL_LINK_STATUS_UNCONFIRMED' ? 'warning' : state.issue?.tone ?? 'error'
  const issueMessage = requestLimit > 0 && state.issue?.code === 'OTP_RATE_LIMITED' ? undefined : state.issue?.message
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
        if (changing && account.loaded) { void cancelChange(); return }
        clear()
        if (onBack) onBack()
        else controller?.closeAccount()
      }} />
    {!account.loaded ? busy && !state.issue ? <LoadingSkeleton layout="settings" label="계정 정보를 확인하고 있어요." /> : <ContentError
      title={state.issue?.code === 'EMAIL_LINK_STATUS_UNCONFIRMED' ? '이메일 연결 상태를 불러오지 못했어요.' : '계정 정보를 불러오지 못했어요.'}
      action={<RefreshButton disabled={!controller} locked={busy} loading={state.pending === 'account'}
        failure={state.issue?.message} onRefresh={() => recovery.retry(() => { clear(); void controller?.openAccount() })} />} /> : <>
      {!proofOnly && <IdentityManagement state={state} controller={controller} recent={recent} changingContact={changing} />}
      <Card className={styles.card} id="account-email-proof">
        <div className={styles.heading}><h2>대표 재인증 이메일</h2>
          <AccountStatus positive={verified}>{verified ? '등록됨' : contact ? '미등록' : '확인 불가'}</AccountStatus>
        </div>
        {verified ? <>
          <AccountItem icon="email" title={contact.maskedEmail} description="계정 재인증에 사용하는 이메일" />
          {(!changing || !recent) && <div className={`${styles.divider} ${!proofOnly && !changing ? ui.actionPair : ''}`}>
            <Button className={styles.action} disabled={!controller || wait > 0 && !requestingProof}
              pending={busy} loading={requestingProof} keepLabelDuringLoading onClick={() => { clear(); void controller?.requestEmailProof() }}>
              <AccountIcon name="email" />{wait > 0 && !proofLimit && !requestingProof ? `${wait}초 후 요청 가능` : '이메일로 재인증'}
            </Button>
            {!proofOnly && !changing && <Button className={styles.action} disabled={!controller} pending={busy}
              onClick={() => { clear(); setChangeDraft({ email: '', requested: false }) }}>대표 이메일 변경</Button>}
          </div>}
          {changing && controller && <>
            <AccountNote>{recent ? '대표 이메일을 바꿔도 로그인 주소는 유지돼요.' : '먼저 기존 대표 이메일로 재인증해 주세요.'}</AccountNote>
            {recent && <form className="stack" onSubmit={event => {
              event.preventDefault()
              setChangeDraft({ ...changeDraft, requested: true })
              clear()
              void controller.requestEmailChange(changeDraft.email)
            }}>
              <label className={ui.field} htmlFor="changed-contact-email">새 대표 이메일
                <input className={ui.input} id="changed-contact-email" type="email" maxLength={254} required autoComplete="off" autoCapitalize="none"
                  spellCheck={false} value={changeDraft.email} disabled={busy || !!challenge?.changeEmail}
                  onChange={event => setChangeDraft({ ...changeDraft, email: event.target.value })} />
              </label>
              <Button type="submit" variant="primary" className="full" disabled={!changeDraft.email || changeWait > 0 && !requestingChange}
                pending={busy} loading={requestingChange} keepLabelDuringLoading>
                {changeWait > 0 && !changeLimit && !requestingChange ? `${changeWait}초 후 요청 가능` : challenge?.changeEmail ? '인증코드 다시 요청' : '새 이메일로 인증코드 요청'}
              </Button>
            </form>}
            <Button type="button" variant="quiet" className="full" pending={busy} loading={state.pending === 'email-change-cancel'}
              onClick={() => { void cancelChange() }}>대표 이메일 변경 취소</Button>
          </>}
          </>
          : contact ? <><p className="notice">대표 이메일 등록 필요</p><p className="muted small">재인증에 사용할 이메일을 확인해 주세요.</p>
            {contact.status === 'REQUIRED' && contact.candidate ? <><AccountItem icon="email" title={contact.candidate.maskedEmail} description="등록할 이메일" />
              <p className="muted small">이 이메일로 받은 인증코드를 입력하면 등록돼요.</p>
              <Button variant="primary" className="full" disabled={!controller || wait > 0 && !requestingProof} pending={busy} loading={requestingProof} keepLabelDuringLoading onClick={() => { clear(); void controller?.requestEmailProof() }}>{wait > 0 && !proofLimit && !requestingProof ? `${wait}초 후 요청 가능` : '후보 이메일로 등록 코드 요청'}</Button></>
              : account.identities.filter(value => value.provider === 'google').length > 1 ? <p className="muted small">연결된 Google 계정이 여러 개라 지금은 등록할 이메일을 확인할 수 없어요.</p>
              : account.identities.some(value => value.provider === 'google') ? <>
                <p className="muted small">연결된 Google 계정에서 이메일을 확인한 뒤 인증코드를 받아요.</p>
                <form action="/oauth2/contact/google" method="post" className="stack" onSubmit={event => {
                  event.preventDefault()
                  const form = event.currentTarget
                  clear()
                  void controller?.startGoogleContact(({ identityId, csrf }) => {
                    const identityInput = form.elements.namedItem('identityId') as HTMLInputElement
                    const csrfInput = form.elements.namedItem('_csrf') as HTMLInputElement
                    identityInput.value = identityId
                    csrfInput.value = csrf
                    form.submit()
                  })
                }}>
                  <input type="hidden" name="identityId" />
                  <input type="hidden" name="_csrf" />
                  <Button type="submit" variant="primary" className="full" disabled={!controller} pending={busy}
                    loading={state.pending === 'contact' || state.pending === 'contact-navigation'} keepLabelDuringLoading>Google로 등록 이메일 확인</Button>
                </form>
              </> : account.identities.some(value => value.provider === 'email') ? <p className="muted small">로그아웃한 뒤 같은 이메일로 다시 로그인해 주세요.</p>
                : <p className="muted small">로그인 수단을 확인할 수 없어 등록을 시작할 수 없습니다. 계정 정보를 다시 조회해 주세요.</p>}
            {contact.status === 'REQUIRED' && contact.candidate && <Button className="full" disabled={!controller} pending={busy} loading={state.pending === 'cancel-registration'} keepLabelDuringLoading onClick={() => { clear(); void controller?.cancelRegistration() }}>대표 이메일 등록 취소</Button>}
          </> : <AccountNote>대표 이메일 정보를 확인할 수 없습니다. 계정 정보를 새로 확인해 주세요.</AccountNote>}
        <OtpRequestLimit seconds={requestLimit} />
        {challenge && controller && <form className={`stack ${styles.divider}`} onSubmit={event => {
          event.preventDefault()
          const value = code
          clear()
          void controller.verifyEmailProof(value).then(verified => {
            if (verified && challenge.changeEmail) setChangeDraft(null)
          })
        }}>
          <h2>{challenge.changeEmail ? '대표 이메일 변경 코드' : challenge.candidateId ? '대표 이메일 등록 코드' : '이메일 재인증 코드'}</h2>
          <label className={ui.field} htmlFor="account-code">6자리 인증코드<input id="account-code" className={`${ui.input} auth-code`} type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} disabled={busy || !remaining || verifyWait > 0} aria-describedby="account-code-hint auth-feedback" onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} /></label>
          <p className="muted small" id="account-code-hint">{remaining ? `남은 시간 ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}` : '코드가 만료됐어요'} · 최대 5회 입력</p>
          {issueMessage && <div id="auth-feedback"><StatusNotice error>{issueMessage}</StatusNotice></div>}
          {!state.issue && state.notice && <p className="muted small" id="auth-feedback" role="status">{state.notice}</p>}
          <Button type="submit" variant="primary" className="full" disabled={code.length !== 6 || !remaining || verifyWait > 0} pending={busy} loading={state.pending === 'proof-verify'} keepLabelDuringLoading>{verifyWait > 0 ? `${verifyWait}초 후 코드 확인` : challenge.changeEmail ? '코드 확인 및 변경' : '코드 확인'}</Button>
          {!challenge.changeEmail && <Button data-close-text type="button" variant="quiet" pending={busy} onClick={() => { clear(); if (proofOnly && onBack) onBack(); else controller.clearAccountCode() }}>코드 입력 닫기</Button>}
        </form>}
      </Card>
      {!proofOnly && <><Card className={styles.card}>
        <div className={styles.heading}><h2>이메일 재인증 상태</h2>
          <AccountStatus positive={recent}>{recent ? '확인 완료' : '재인증 필요'}</AccountStatus>
        </div>
        <AccountItem icon="shield"
          title={recent ? '보안 설정을 변경할 수 있어요.' : '보안 설정 변경 시 재인증이 필요해요.'}
          description={recent ? `남은 시간 ${String(Math.floor(proofSeconds / 60)).padStart(2, '0')}:${String(proofSeconds % 60).padStart(2, '0')}`
            : '재인증 후 10분간 유효해요.'} />
      </Card>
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
