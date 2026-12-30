import { Icon } from '../components/icons/Icon.tsx'
import { settingsIcons } from '../components/icons/settings.tsx'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { Dialog } from '../components/Dialog.tsx'
import { Button, Card } from '../components/ui.tsx'
import { Toast } from '../components/common-ui/Toast.tsx'
import { ErrorDetails } from '../components/common-ui/ErrorDetails.tsx'
import type { ErrorDetailsData } from '../app/request-issue.ts'
import { useSuccessToast } from '../components/common-ui/useSuccessToast.ts'
import { FeedbackIcon } from '../components/common-ui/FeedbackIcon.tsx'
import { ProgressText } from '../components/common-ui/ProgressText.tsx'
import { UnreadDot } from '../components/common-ui/UnreadDot.tsx'
import { requestAppUpdate, installApp, pwaSnapshot, subscribePwa, updatePostponed } from './registration.ts'
import type { PwaVersion, UpdateBlock } from './registration.ts'
import { appVersion } from './version-policy.ts'
import { chevronRight } from '../components/icons/common.tsx'
import { successFeedbackDuration } from '../components/common-ui/Toast.tsx'
import { useDelayedPending } from '../components/useDelayedPending.ts'
import styles from './PwaStatus.module.css'

function standaloneMode() {
  return typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true)
}
function subscribeDisplayMode(listener: () => void) {
  const media = window.matchMedia('(display-mode: standalone)')
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}
function isIos() {
  return typeof window !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function PwaStatus({ review = false, hidden = false, leadingRow }: { review?: boolean; hidden?: boolean; leadingRow?: ReactNode }) {
  const state = useSyncExternalStore(subscribePwa, pwaSnapshot, pwaSnapshot)
  const standalone = useSyncExternalStore(subscribeDisplayMode, standaloneMode, () => false)
  const ios = isIos()
  const nextRelease = state.kind === 'optional' && state.policy ? `v${state.policy.latestVersion}` : undefined
  return <PwaStatusView version={state.version} release={appVersion && `v${appVersion}`} standalone={standalone} ios={ios}
    hidden={hidden} leadingRow={leadingRow} issueDetails={state.kind === 'required' ? undefined : state.issueDetails}
    nextRelease={nextRelease} postponed={updatePostponed()} updateAvailable={!!nextRelease || !!state.recoveryFrom} onCheck={review || !import.meta.env.PROD ? undefined : requestAppUpdate}
    onInstall={!review && !ios && state.installable ? installApp : undefined} />
}

export function PwaStatusView({ version, release, nextRelease, postponed = false, standalone = false, ios = false, hidden = false, updateAvailable = false, issueDetails, onCheck, onInstall, leadingRow }: {
  version: PwaVersion; release?: string; nextRelease?: string; postponed?: boolean; standalone?: boolean; ios?: boolean; hidden?: boolean; updateAvailable?: boolean
  onCheck?: () => Promise<{ latest: boolean; blocked?: UpdateBlock }>; onInstall?: () => Promise<void>
  issueDetails?: ErrorDetailsData; leadingRow?: ReactNode
}) {
  const [installOpen, setInstallOpen] = useState(false)
  const [checked, setChecked] = useState(false)
  const [requesting, setRequesting] = useState(false)
  const feedback = useSuccessToast(hidden ? null : 'app-version')
  const checking = useRef(false)
  const pending = requesting || version === 'checking' || version === 'preparing' || version === 'updating'
  const showPending = useDelayedPending(pending)
  const [settled, setSettled] = useState({ failed: version === 'failed', updateAvailable })
  const action = pending ? settled : { failed: version === 'failed', updateAvailable }
  if (!pending && (settled.failed !== action.failed || settled.updateAvailable !== action.updateAvailable)) setSettled(action)
  const progress = showPending ? version === 'preparing' || version === 'updating' ? '업데이트 중' : '확인 중' : undefined
  const complete = checked && version === 'current' && !updateAvailable
  const close = () => setInstallOpen(false)
  useEffect(() => {
    if (!checked) return
    const timer = window.setTimeout(() => setChecked(false), successFeedbackDuration)
    return () => window.clearTimeout(timer)
  }, [checked])
  const check = async () => {
    if (!onCheck || checking.current || pending || complete) return
    checking.current = true
    setRequesting(true)
    try {
      const result = await onCheck()
      setChecked(result.latest)
      if (result.blocked) feedback.show(result.blocked === 'workout'
        ? '운동을 마치고 업데이트해 주세요.'
        : result.blocked === 'unsaved' ? '운동 기록을 먼저 저장해 주세요.' : '저장 상태를 확인하지 못했어요.', 'info')
    }
    finally { checking.current = false; setRequesting(false) }
  }
  const install = async () => {
    if (!onInstall) return
    close()
    try { await onInstall() } catch { feedback.show('설치 안내를 열지 못했어요. 브라우저의 설치 메뉴를 확인해 주세요.', 'error') }
  }
  return <Card className={styles.card} aria-label="앱 관리">
    {leadingRow}
    {!standalone && <button type="button" className={styles.row} onClick={() => setInstallOpen(true)}>
      <span className={styles.icon} aria-hidden="true"><Icon icon={settingsIcons.phone} size={18} strokeWidth={1.65} /></span><strong>앱 설치</strong><span className={`${styles.action} ${styles.versionAction}`}>설치 안내 <Icon icon={chevronRight} size={15} /></span>
    </button>}
    <div className={styles.row}>
      <span className={styles.icon} aria-hidden="true"><FeedbackIcon name="info" strokeWidth={1.65} /></span>
      <span className={styles.versionText}><strong>앱 버전{postponed && <UnreadDot label="새 버전 있음" />}</strong><span className={styles.versionInfo}>
        {release && <small>{nextRelease ? `${release} → ${nextRelease}` : release}</small>}
        {!hidden && <ErrorDetails details={pending ? undefined : issueDetails} label="오류 자세히" />}
      </span></span>
      <button type="button" className={`${styles.action} ${styles.versionAction}`}
          disabled={!onCheck} aria-disabled={pending || complete || undefined} aria-busy={pending || undefined}
          data-failed={action.failed || undefined} onClick={() => void check()}>
          {progress ? <ProgressText label={progress} /> : complete ? <span className={styles.complete} role="status">
            <FeedbackIcon name="check" /><span className="sr-only">최신 버전</span>
          </span> : <>{action.updateAvailable ? '업데이트' : action.failed ? '다시 확인' : '버전 확인'} <Icon icon={chevronRight} size={15} /></>}
      </button>
    </div>
    {!hidden && installOpen && <Dialog title="홈 화면에 앱 추가" tone="info" onClose={close}>
      <div className={`stack ${styles.instructions}`}>
        {ios ? <ol className={styles.steps}>
          <li>Safari에서 공유 버튼을 눌러 주세요.</li>
          <li>‘홈 화면에 추가’를 선택해 주세요.</li>
          <li>지원되는 버전에서는 <span>‘웹 앱에서 열기’를</span><br />켜고 추가해 주세요.</li>
        </ol> : onInstall ? <p>설치 버튼을 누르면 브라우저의 설치 창이 열려요.</p> : <div className={`${styles.paragraphs} ${styles.installCopy}`}>
          <p>브라우저 메뉴에서 앱 설치 또는 홈 화면에 추가를 찾아보세요.</p>
          <p>메뉴가 없다면 <span>Android Chrome</span>이나 <span>PC Chrome·Edge</span>에서 열어 주세요.</p>
        </div>}
        <p className={`small muted ${styles.installCopy}`}>설치 후 앱을 열고 인터넷에 연결된 상태에서<br />처음 이용해 주세요.</p>
        {onInstall && <Button variant="primary" onClick={() => void install()}>설치</Button>}
      </div>
    </Dialog>}
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </Card>
}
