import { Icon } from '../components/icons/Icon.tsx'
import { settingsIcons } from '../components/icons/settings.tsx'
import { useRef, useState, useSyncExternalStore } from 'react'
import { Dialog } from '../components/Dialog.tsx'
import { Button, Card } from '../components/ui.tsx'
import { Toast } from '../components/common-ui/Toast.tsx'
import { useSuccessToast } from '../components/common-ui/useSuccessToast.ts'
import { FeedbackIcon } from '../components/common-ui/FeedbackIcon.tsx'
import { ProgressText } from '../components/common-ui/ProgressText.tsx'
import { checkUpdate, installApp, pwaSnapshot, subscribePwa } from './registration.ts'
import type { PwaVersion, UpdateBlock } from './registration.ts'
import { appVersion } from './version-policy.ts'
import styles from './PwaStatus.module.css'

export type { UpdateBlock } from './registration.ts'
const restrictions = {
  workout: '운동 종료 후 업데이트해 주세요.',
  unsaved: '운동 기록 저장 후 업데이트해 주세요.',
  unknown: '운동 기록의 저장 상태를 확인한 뒤 다시 시도해 주세요.',
}
const progressLabels = { checking: '확인 중', preparing: '다운로드 및 검증 중', updating: '업데이트 적용 중' }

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

export function PwaStatus({ review = false, checkUpdateBlock, hidden = false }: {
  review?: boolean; checkUpdateBlock?: () => Promise<UpdateBlock | undefined>; hidden?: boolean
}) {
  const state = useSyncExternalStore(subscribePwa, pwaSnapshot, pwaSnapshot)
  const standalone = useSyncExternalStore(subscribeDisplayMode, standaloneMode, () => false)
  const ios = isIos()
  const release = state.release ?? (appVersion && !import.meta.env.PROD ? `v${appVersion} (개발)` : undefined)
  return <PwaStatusView version={state.version} release={release} latest={state.latest} standalone={standalone} ios={ios} review={review} hidden={hidden}
    live={!review} policyVersion={state.policy?.latestVersion} updateKind={state.kind}
    checkUpdateBlock={checkUpdateBlock} onCheck={review || !import.meta.env.PROD ? undefined : () => checkUpdate(true)}
    onInstall={!review && !ios && state.installable ? installApp : undefined} />
}

export function PwaStatusView({ version, release, latest = false, standalone = false, ios = false, review = false, hidden = false, live = false, policyVersion, updateKind, checkUpdateBlock, onCheck, onInstall, onApply }: {
  version: PwaVersion; release?: string; latest?: boolean; standalone?: boolean; ios?: boolean; review?: boolean; hidden?: boolean
  live?: boolean; policyVersion?: string; updateKind?: 'optional' | 'required' | 'current'
  checkUpdateBlock?: () => Promise<UpdateBlock | undefined>
  onCheck?: () => Promise<PwaVersion>; onInstall?: () => Promise<void>; onApply?: () => void
}) {
  const [dialog, setDialog] = useState<'install' | 'update' | null>(null)
  const feedback = useSuccessToast(hidden ? null : 'app-version')
  const checkingSafety = useRef(false)
  const currentRelease = version === 'current' && latest ? release : undefined
  const canCheck = version === 'unconfirmed' || version === 'failed' || (version === 'current' && !currentRelease)
  const canUpdate = version === 'waiting'
  const progress = version === 'checking' || version === 'preparing' || version === 'updating' ? progressLabels[version] : undefined
  const close = () => setDialog(null)
  const requestUpdate = async (confirm = false) => {
    if (checkingSafety.current) return
    checkingSafety.current = true
    try {
      const block = checkUpdateBlock ? await checkUpdateBlock() : 'unknown'
      if (block) {
        if (confirm) close()
        feedback.show(restrictions[block], 'warning')
      } else if (confirm) {
        close()
        if (review) onApply?.()
      } else setDialog('update')
    } catch {
      if (confirm) close()
      feedback.show(restrictions.unknown, 'warning')
    } finally { checkingSafety.current = false }
  }
  const check = async () => {
    if (!onCheck) { feedback.show('앱 관리 검토 메뉴에서 버전 상태를 바꿀 수 있어요.', 'info'); return }
    const result = await onCheck()
    const current = pwaSnapshot()
    if (result === 'current' && current.kind === 'current') feedback.show(current.latest ? '최신 버전을 사용 중이에요.' : '실행 중인 빌드가 최신 배포와 일치하는지 확인하지 못했어요.', 'info')
    else if (result === 'failed' && !current.prompt && current.kind !== 'required') feedback.show(
      current.issue === 'download' ? '최신 앱 파일을 확인하지 못했어요. 다시 시도해 주세요.'
        : '버전을 확인하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.', 'error')
  }
  const install = async () => {
    if (!onInstall) return
    close()
    try { await onInstall() } catch { feedback.show('설치 안내를 열지 못했어요. 브라우저의 설치 메뉴를 확인해 주세요.', 'error') }
  }
  return <Card className={styles.card} aria-label="앱 관리">
    {!standalone && <button type="button" className={styles.row} onClick={() => setDialog('install')}>
      <span className={styles.icon} aria-hidden="true"><Icon icon={settingsIcons.phone} size={18} strokeWidth={1.65} /></span><strong>앱 설치</strong><span className={styles.action}>설치 안내 <span aria-hidden="true">›</span></span>
    </button>}
    <div className={styles.row}>
      <span className={styles.icon}><FeedbackIcon name="info" strokeWidth={1.65} /></span><strong>앱 버전</strong>
      {live ? <div className={styles.liveVersion}>
        <span className={styles.status} role="status">{release ?? '확인 중'}{latest ? ' (최신)' : ''}</span>
        <small className="muted">{policyVersion ? `최신 v${policyVersion}` : '최신 버전 미확인'}
          {updateKind === 'optional' ? ' · 선택 업데이트' : ''}</small>
        <button type="button" className={styles.action} disabled={!!progress} onClick={() => void check()}>
          {progress ?? (version === 'failed' ? '다시 확인' : updateKind === 'optional' ? '업데이트 확인' : '버전 확인')} <span aria-hidden="true">›</span>
        </button>
      </div> : canCheck || canUpdate ? <span className={styles.versionAction}>
        {release && canCheck && <span className={styles.status}>{release}</span>}
        <button type="button" className={styles.action} data-failed={version === 'failed' || undefined}
          onClick={canCheck ? () => void check() : () => void requestUpdate()}>
          {canUpdate ? '업데이트' : version === 'failed' ? '다시 확인' : '버전 확인'} <span aria-hidden="true">›</span>
        </button>
      </span> : <span className={styles.status} role="status">
        {currentRelease ? `${currentRelease} (최신)` : version === 'checking' || version === 'preparing' || version === 'updating'
          ? <ProgressText label={progressLabels[version]} /> : null}
      </span>}
    </div>
    {!hidden && dialog === 'install' && <Dialog title="홈 화면에 앱 추가" tone="info" onClose={close}>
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
        <Button variant={onInstall ? 'primary' : 'neutral'} onClick={onInstall ? () => void install() : close}>{onInstall ? '설치' : '닫기'}</Button>
      </div>
    </Dialog>}
    {!hidden && dialog === 'update' && canUpdate && <Dialog title="새로운 버전이 준비되었습니다." tone="info" onClose={close}>
      <div className={`stack ${styles.instructions}`}>
        <p>{review ? '최신 버전을 적용하기 위해 앱을 다시 불러옵니다.' : '최신 버전을 적용하려면 운동 기록을 저장한 뒤 Overload 창을 모두 닫고 다시 열어 주세요.'}</p>
        <div className="row">
          {review && <Button variant="neutral" onClick={close}>나중에</Button>}
          <Button variant={review ? 'primary' : 'neutral'} onClick={() => void requestUpdate(true)}>{review ? '업데이트' : '확인'}</Button>
        </div>
      </div>
    </Dialog>}
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </Card>
}
