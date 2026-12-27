import { Icon } from '../../components/icons/Icon.tsx'
import { feedbackIcons } from '../../components/icons/feedback.tsx'
import { settingsIcons } from '../../components/icons/settings.tsx'
import { useId } from 'react'
import type { MouseEventHandler, ReactNode, Ref } from 'react'
import { Button, Card } from '../../components/ui.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { ContentError } from '../../components/common-ui/ContentFeedback.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { PwaStatus } from '../../pwa/PwaStatus.tsx'
import { useCardioEstimate } from './useCardioEstimate.ts'
import type { AccountTier } from '../auth/api.ts'
import styles from './SettingsMain.module.css'
import { SwitchMark } from './RestAlertSettings.tsx'
import { UnreadDot } from '../../components/common-ui/UnreadDot.tsx'

type Click = MouseEventHandler<HTMLButtonElement>
type LoginMethod = 'email' | 'google'
type AccountSummary = { email?: string; loginMethod?: LoginMethod; loginMethods?: LoginMethod[]; deviceCount?: number }

export function SettingsMain({ hidden = false, busy = false, review = false, publicDemo = false, tier, account, accountLoading = false, accountIssue, onRetryAccount, onAccount, onRest, onRestAlerts, onCatalog, onManufacturers, onDeload, deloadPending, onRoutineImport, onRoutineExport, onSupport, onNotices, guideRow, unreadNotices = false, onTerms, onPrivacy, onWorkoutReset, onWithdraw, onReload, reloadPending = false, logoutChecking = false, onLogout, userId, reviewEstimate, reviewPwa }: {
  hidden?: boolean; busy?: boolean; review?: boolean; publicDemo?: boolean; tier?: AccountTier; account?: AccountSummary; accountLoading?: boolean; accountIssue?: string; onRetryAccount?: () => void
  onAccount: Click; onRest: Click; onRestAlerts?: Click; onCatalog: Click; onManufacturers?: Click; onRoutineImport?: Click; onRoutineExport?: Click; onWorkoutReset?: Click; onWithdraw?: Click; onReload?: Click; reloadPending?: boolean; logoutChecking?: boolean; onLogout: () => void
  guideRow?: ReactNode
  onSupport?: Click; onNotices?: Click; unreadNotices?: boolean; onTerms?: Click; onPrivacy?: Click
  userId?: string | null
  onDeload?: Click; deloadPending?: boolean
  reviewEstimate?: { value: boolean; onChange: (value: boolean) => void }
  reviewPwa?: ReactNode
}) {
  const email = account?.email?.trim() ?? ''
  const [initial] = email
  const emailId = useId()
  const [storedEstimate, saveEstimate] = useCardioEstimate(userId ?? null)
  const accountFeedback = useReadErrorToast(account && !hidden && !accountLoading ? accountIssue : null)
  const recovery = useReadRecoveryToast(hidden ? null : userId ?? 'review', accountLoading ? 'pending' : accountIssue || onRetryAccount ? 'failed' : account ? 'ready' : 'pending')
  const accountRetry = onRetryAccount && <RefreshButton loading={accountLoading} failure={!account ? accountIssue : null} onRefresh={() => recovery.retry(onRetryAccount)} />
  const estimate = reviewEstimate?.value ?? storedEstimate
  const feedback = useSuccessToast(hidden ? null : 'settings:' + (userId ?? 'review'))
  const methods = account?.loginMethods ?? (account?.loginMethod ? [account.loginMethod] : [])
  const loginMethod = methods.map(method => method === 'google' ? 'Google' : '이메일').join(' · ') || '확인 불가'
  const devices = account?.deviceCount === undefined ? '—' : account.deviceCount + '대'
  return <section aria-label="설정" className={styles.page} hidden={hidden} data-tab-overview>
    <Card hero aria-busy={accountLoading}>
      <button type="button" className={styles.accountLink} onClick={onAccount} disabled={busy || publicDemo} data-button-pending={busy || undefined} aria-label={publicDemo ? '공개 체험 계정' : '내 계정'} aria-describedby={tier ? `${emailId}-tier ${emailId}` : emailId}>
        <span className={styles.avatar} aria-hidden="true">{initial?.toUpperCase()}</span>
        <span className={styles.text}>
          <span className={styles.accountTitle}>
            <strong>{publicDemo ? '공개 체험 계정' : '내 계정'}</strong>
            {tier && <span id={`${emailId}-tier`} className={styles.tier} data-tier={tier}>{tier}</span>}
          </span>
          <small id={emailId} title={email || undefined}>{account && (email || '이메일 확인 불가')}</small>
        </span>
        {!publicDemo && <SettingsIcon name="forward" />}
      </button>
      <dl className={styles.accountStats}>
        <div><dt>로그인 방식</dt><dd><SettingsIcon name="shield" />{account && loginMethod}</dd></div>
        {!publicDemo && <div><dt>로그인된 기기</dt><dd><SettingsIcon name="devices" />{account && devices}</dd></div>}
      </dl>
      {onRetryAccount && (account ? accountRetry : <ContentError embedded title="계정 정보를 불러오지 못했어요." action={accountRetry} />)}
    </Card>
    <Card className={styles.rows} aria-label="운동 설정">
      <SettingsRow icon="timer" title="세트 사이 휴식" description="반복 구간별 휴식 시간 설정" onClick={onRest} busy={busy} />
      <SettingsRow icon="bell" title="휴식 타이머 알림" description="화면 깜빡임 · 효과음" onClick={onRestAlerts} busy={busy} />
      {(userId || reviewEstimate) && <button type="button" className={styles.row + ' ' + styles.itemLayout} role="switch" aria-checked={estimate} aria-label="유산소 거리 자동 추정"
        disabled={busy} data-button-pending={busy || undefined} onClick={() => {
          if (reviewEstimate) reviewEstimate.onChange(!estimate)
          else if (saveEstimate(!estimate)) feedback.clear()
          else feedback.show('자동 추정 설정을 저장하지 못했어요.', 'error')
        }}>
        <SettingsRowContent icon="sliders" title="유산소 거리 자동 추정" description="실제 평균 속도와 활동 시간으로 계산" />
        <SwitchMark on={estimate} />
      </button>}
      <SettingsRow icon="weight" title="운동 종목 보기" description="운동 이름과 별칭으로 검색" onClick={onCatalog} busy={busy} />
      {onManufacturers && <SettingsRow icon="manufacturer" title="사용 제조사 설정" description="장비 선택 목록에 표시할 제조사" onClick={onManufacturers} busy={busy} />}
      <SettingsRow icon="sliders" title="디로딩 설정" description="추천 분석 설정 · 적용률 안내" onClick={onDeload} busy={busy} pending={deloadPending} />
    </Card>
    {reviewPwa ?? <PwaStatus review={review} hidden={hidden}
      leadingRow={onReload && <SettingsRow icon="refresh" title="앱 새로고침" description="현재 페이지 다시 열기" onClick={onReload} busy={busy} pending={reloadPending} />} />}
    <Card className={styles.rows} aria-label="루틴 관리">
      <SettingsRow icon="download" title="루틴 가져오기" description="JSON 파일을 새 루틴으로 추가" onClick={onRoutineImport} busy={busy} />
      <SettingsRow icon="upload" title="루틴 내보내기" description="선택한 루틴을 JSON 파일로 저장" onClick={onRoutineExport} busy={busy} />
    </Card>
    {(onSupport || onNotices || guideRow) && <Card className={styles.rows} aria-label="서비스 정보 메뉴">
      {onNotices && <SettingsRow icon="megaphone" title="공지사항" description="서비스 운영 안내" onClick={onNotices} busy={busy} unread={unreadNotices} />}
      {!publicDemo && guideRow}
      {onSupport && <SettingsRow icon="support" title="고객지원" description="문의, 도움말 및 서비스 정보" onClick={onSupport} busy={busy} wrapDescription />}
    </Card>}
    {onTerms && onPrivacy && <Card className={styles.rows} aria-label="서비스 문서">
      <SettingsRow icon="shield" title="이용약관" description="서비스 이용 및 계정 정책" onClick={onTerms} busy={busy} />
      <SettingsRow icon="shield" title="개인정보 처리방침" description="개인정보 처리 및 보관 기준" onClick={onPrivacy} busy={busy} />
    </Card>}
    {!publicDemo && <Card className={styles.rows} aria-label="계정 및 데이터 삭제">
      <SettingsRow icon="reset" title="전체 운동 데이터 초기화" description="가입 초기 운동 상태로 복원" onClick={onWorkoutReset} busy={busy} danger />
      <SettingsRow icon="withdraw" title="회원 탈퇴" description="계정과 운동 데이터 삭제" onClick={onWithdraw} busy={busy} danger />
    </Card>}
    <Button className={styles.logout} pending={busy} aria-busy={logoutChecking || undefined} onClick={onLogout}><SettingsIcon name="logout" />로그아웃</Button>
    <Toast toast={feedback.toast ?? accountFeedback.toast ?? recovery.toast} onDismiss={feedback.toast ? feedback.dismiss : accountFeedback.toast ? accountFeedback.dismiss : recovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </section>
}

type RowText = { icon: IconName; title: string; description: string }

export function SettingsRow({ icon, title, titleTag, description, onClick, busy = false, pending = false, danger = false, unread = false, wrapDescription = false, unavailableLabel = '미구현', ref }: {
  icon?: IconName; title: string; titleTag?: ReactNode; description: ReactNode; onClick?: Click; busy?: boolean; pending?: boolean;
  danger?: boolean; unread?: boolean; wrapDescription?: boolean; unavailableLabel?: string; ref?: Ref<HTMLButtonElement>
}) {
  const titleId = useId(), descriptionId = useId()
  return <button type="button" className={styles.row + ' ' + styles.itemLayout} aria-labelledby={titleId} aria-describedby={descriptionId}
    ref={ref} data-no-icon={!icon || undefined} data-unavailable={!onClick || undefined} data-danger={danger || undefined} data-wrap-description={wrapDescription || undefined}
    onClick={onClick} disabled={busy || pending || !onClick} data-button-pending={!!onClick && (busy || pending) || undefined}>
    <SettingsRowContent icon={icon} title={title} titleTag={titleTag} description={description} titleId={titleId} descriptionId={descriptionId} unread={unread}
      status={!onClick && unavailableLabel && <span className="sr-only"> · {unavailableLabel}</span>} />
    {onClick ? <SettingsIcon name="forward" /> : unavailableLabel && <span className={styles.status} aria-hidden="true">{unavailableLabel}</span>}
  </button>
}

export function SettingsLink({ icon, title, description, href }: RowText & { href: string }) {
  const titleId = useId(), descriptionId = useId()
  return <a className={styles.row + ' ' + styles.itemLayout} data-wrap-description aria-labelledby={titleId} aria-describedby={descriptionId} href={href}>
    <SettingsRowContent icon={icon} title={title} description={description} titleId={titleId} descriptionId={descriptionId} />
    <SettingsIcon name="forward" />
  </a>
}

export function SettingsRowContent({ icon, title, titleTag, description, titleId, descriptionId, status, unread }: {
  icon?: IconName; title: string; titleTag?: ReactNode; description: ReactNode; titleId?: string; descriptionId?: string; status?: ReactNode; unread?: boolean
}) {
  return <>
    {icon && <span className={styles.iconBox}><SettingsIcon name={icon} /></span>}
    <span className={styles.text}><strong id={titleId} className={titleTag || unread ? styles.taggedTitle : undefined}>
      {titleTag || unread ? <>{titleTag}<span className={styles.titleText}>{title}</span>{unread && <UnreadDot />}</> : title}
    </strong><small id={descriptionId}>{description}{status}</small></span>
  </>
}

type IconName = keyof typeof settingsIcons | 'refresh'

function SettingsIcon({ name }: { name: IconName }) {
  return <Icon icon={name === 'refresh' ? feedbackIcons.syncing : settingsIcons[name]} />
}
