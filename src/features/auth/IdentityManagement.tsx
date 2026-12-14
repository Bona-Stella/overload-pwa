import { useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { Button, Card } from '../../components/ui.tsx'
import { AccountIcon, AccountItem, AccountNote, AccountStatus } from './AccountDetailUi.tsx'
import type { AuthController, AuthState } from './controller.ts'
import styles from './AccountSettings.module.css'

export function IdentityManagement({ state, controller, recent = false, changingContact = false }: {
  state: AuthState; controller?: AuthController; recent?: boolean; changingContact?: boolean
}) {
  const { account } = state, busy = state.pending !== null
  const verified = account.contact?.status === 'VERIFIED'
  const emailLinked = account.contact?.status === 'VERIFIED' && account.contact.emailLoginLinked
  const unavailable = !verified || !controller || !account.identities.length || changingContact
  const selection = account.unlink
  const emailLogin = account.contact?.status === 'VERIFIED' ? account.contact.emailLogin : undefined
  const [replacement, setReplacement] = useState<{ identityId: string; contactVersion: string } | null>(null)
  const emailIdentities = account.identities.filter(identity => identity.provider === 'email')
  const canReplace = !unavailable && recent && emailLogin?.canReplace && emailIdentities.length === 1 && emailIdentities[0].id === emailLogin.identityId
  const showReplacement = canReplace && replacement && emailLogin?.identityId === replacement.identityId &&
    emailLogin.contactVersion === replacement.contactVersion
  return <Card className={styles.card}><h2>로그인 수단</h2>
    {account.identities.length === 0 && <p className="notice error">연결된 로그인 수단을 확인할 수 없습니다. 다시 조회해 주세요.</p>}
    {(['email', 'google'] as const).map(provider => {
      const identities = account.identities.filter(value => value.provider === provider)
      const email = provider === 'email', name = email ? '이메일' : 'Google'
      const status = identities.length > 1 ? `${identities.length}개 연결됨` : identities.length === 1 ? '연결됨' : account.identities.length ? '미연결' : '확인 불가'
      const unlink = identities.length === 1 && <Button className={styles.action}
        disabled={unavailable || account.identities.length <= 1} pending={busy}
        onClick={() => controller?.selectUnlink(identities[0])}>{email ? '연결 해제' : 'Google 계정 연결 해제'}</Button>
      const emailAction = email && (emailLinked || identities.length === 0) && <Button className={styles.action} data-connect={!emailLinked || undefined}
        disabled={unavailable} pending={busy} loading={state.pending === (emailLinked ? 'account' : 'identity-change')} keepLabelDuringLoading
        onClick={() => void (emailLinked ? controller?.openAccount() : controller?.linkEmail())}>
        {emailLinked ? '연결 상태 확인' : '대표 이메일 로그인 연결'}
      </Button>
      return <div className={styles.provider} key={provider}>
        <AccountItem icon={provider} title={name + ' 로그인'}
          description={email ? emailLogin ? `로그인 주소 ${emailLogin.maskedEmail}` : '6자리 이메일 인증 코드' : 'Google 계정으로 인증'}
          status={<AccountStatus positive={identities.length > 0}>{status}</AccountStatus>} />
        {email ? identities.length === 1 ? <div className={styles.actions}>{emailAction}
          {canReplace && emailLogin && <Button className={styles.action} pending={busy}
            onClick={() => setReplacement({ identityId: emailLogin.identityId, contactVersion: emailLogin.contactVersion })}>이메일 로그인 주소 교체</Button>}
          {emailLogin?.canReplace && !recent && !changingContact && <AccountNote>대표 이메일로 재인증하면 로그인 주소를 교체할 수 있어요.</AccountNote>}
          {unlink}
        </div> : emailAction
          : <>{unlink}{account.linkForm && controller ? <form action="/oauth2/link/google" method="post" className="stack" onSubmit={event => { if (!controller.beginLinkNavigation()) event.preventDefault() }}>
            <input type="hidden" name="_csrf" value={account.linkForm.csrf} />
            <p className="muted small">추가할 Google 계정을 선택해 주세요.</p>
            <Button type="submit" variant="primary" className="full" pending={busy} loading={state.pending === 'link-navigation'} keepLabelDuringLoading>Google에서 연결 계속</Button>
            <Button type="button" variant="quiet" pending={busy} onClick={() => controller.cancelIdentityChange()}>Google 연결 준비 취소</Button>
          </form> : <Button variant={identities.length ? 'quiet' : 'secondary'} className={styles.action}
            data-connect={!identities.length || undefined} disabled={unavailable} pending={busy} loading={state.pending === 'link'} keepLabelDuringLoading
            onClick={() => void controller?.prepareGoogleLink()}><AccountIcon name="link" />{identities.length ? 'Google 로그인 추가 연결' : 'Google 계정 연결'}</Button>}</>}
        {identities.length > 1 && <p className="muted small">연결된 {name} 계정이 여러 개라 이 화면에서 개별 연결을 해제할 수 없어요.</p>}
      </div>
    })}
    {!verified && <p className="notice">로그인 수단을 변경하려면 대표 이메일을 먼저 등록해 주세요.</p>}
    <AccountNote>연결하거나 해제하려면 10분 이내에 이메일로 재인증해야 해요. 로그인 수단은 하나 이상 남겨 주세요.</AccountNote>
    {showReplacement && controller && emailLogin && account.contact?.status === 'VERIFIED' &&
      <Dialog tone="warning" title="이메일 로그인 주소를 교체할까요?" dismissBlocked={busy} onClose={() => setReplacement(null)}>
        <div className="stack">
          <p>로그인 주소를 {emailLogin.maskedEmail}에서 {account.contact.maskedEmail}(으)로 교체해요.</p>
          <p>계정과 운동 기록은 그대로 유지돼요.</p>
          <Button variant="warning" className="full" pending={busy} loading={state.pending === 'email-replace'} keepLabelDuringLoading
            onClick={() => { void controller.replaceEmailLogin(replacement.identityId, replacement.contactVersion).then(() => setReplacement(null)) }}>로그인 주소 교체</Button>
          <Button variant="neutral" className="full" pending={busy} onClick={() => setReplacement(null)}>취소</Button>
        </div>
      </Dialog>}
    {selection && controller && <Dialog tone="warning" title={`${selection.identity.provider === 'email' ? '이메일' : 'Google'} 로그인 수단을 해제할까요?`} dismissBlocked={busy} onClose={() => controller.cancelIdentityChange()}>
      <div className="stack">
        <p>이 수단으로 다시 로그인하면 새 계정이 생성될 수 있어요.<br />새 계정에서는 기존 운동 기록을 볼 수 없어요.</p>
        <p>대표 재인증 이메일과 운동 기록은 유지돼요.<br />다른 기기는 모두 즉시 로그아웃되지는 않아요.</p>
        <p>로그인 수단은 하나 이상 남아 있어야 해요.</p>
        <Button variant="warning" className="full" pending={busy} loading={state.pending === 'identity-unlink'} keepLabelDuringLoading onClick={() => void controller.confirmUnlink()}>연결 해제</Button>
        <Button variant="neutral" className="full" pending={busy} onClick={() => controller.cancelIdentityChange()}>취소</Button>
      </div>
    </Dialog>}
  </Card>
}
