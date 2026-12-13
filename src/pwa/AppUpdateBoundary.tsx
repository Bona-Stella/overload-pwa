import { useLayoutEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { AppShell } from '../app/AppShell.tsx'
import { useStartupReveal } from '../app/useStartupReveal.ts'
import theme from '../app/theme.module.css'
import { Dialog } from '../components/Dialog.tsx'
import { Button, Card, StatusNotice } from '../components/ui.tsx'
import { StatusTag } from '../components/common-ui/StatusIndicator.tsx'
import { Icon } from '../components/icons/Icon.tsx'
import { arrowRight, chevronRight } from '../components/icons/common.tsx'
import { FeedbackIcon } from '../components/common-ui/FeedbackIcon.tsx'
import { ErrorDetails } from '../components/common-ui/ErrorDetails.tsx'
import wordmark from '../assets/OVERLOAD_white_transparent_4x.png'
import { appVersion } from './version-policy.ts'
import { applyUpdate, dismissUpdate, pwaSnapshot, subscribePwa } from './registration.ts'
import type { UpdateBlock } from './registration.ts'
import { ProgressText } from '../components/common-ui/ProgressText.tsx'
import { useDelayedPending } from '../components/useDelayedPending.ts'
import styles from './AppUpdateBoundary.module.css'

const issueText = {
  network: '네트워크 연결을 확인한 뒤 다시 시도해 주세요.',
  policy: '서버의 앱 버전 정보를 확인하지 못했어요.',
  download: '최신 앱 파일을 다운로드하거나 확인하지 못했어요.',
  activation: '새 버전으로 전환하지 못했어요.',
  verification: '다시 열린 앱의 버전을 확인하지 못했어요.',
  'other-windows': '다른 OVERLOAD 탭이나 앱 창에서 작업을 마치고 닫은 뒤 다시 시도해 주세요.',
  workout: '운동 종료 후 업데이트해 주세요.',
  unsaved: '운동 기록 저장 후 업데이트해 주세요.',
  unknown: '열려 있는 편집과 운동 기록의 저장 상태를 확인한 뒤 다시 시도해 주세요.',
}
const progress = { checking: '확인 중', preparing: '업데이트 중', updating: '업데이트 중' }

function UpdateInfo({ required, current, latest }: {
  required: boolean; current: string; latest: string
}) {
  return <>
    <p className="muted">{required
      ? '현재 사용 중인 앱 버전은 더 이상 지원되지 않습니다. 계속 사용하려면 최신 버전으로 업데이트해야 합니다.'
      : '새로운 버전이 준비되었습니다. 업데이트 후 개선된 기능을 이용할 수 있습니다.'}</p>
    <div className={styles.compare} aria-label="앱 버전 비교">
      <div><small>현재 앱 버전</small><strong>{current}</strong></div>
      <Icon icon={arrowRight} />
      <div><small>최신 앱 버전</small><strong>{latest}</strong></div>
    </div>
  </>
}

export function AppUpdateBoundary({ children, checkSafety }: {
  children: ReactNode; checkSafety: () => Promise<UpdateBlock | undefined>
}) {
  const state = useSyncExternalStore(subscribePwa, pwaSnapshot, pwaSnapshot)
  return <AppUpdateView state={state} currentVersion={state.recoveryFrom ?? appVersion} revealStartup
    onApply={() => applyUpdate(checkSafety)} onDismiss={dismissUpdate}>
    {children}
  </AppUpdateView>
}

type UpdateViewState = Pick<ReturnType<typeof pwaSnapshot>, 'kind' | 'policy' | 'issue' | 'issueDetails' | 'version' | 'applying' | 'prompt' | 'notes'>

export function AppUpdateView({ children, state, currentVersion, revealStartup = false, onApply, onDismiss }: {
  children: ReactNode; state: UpdateViewState; currentVersion?: string; revealStartup?: boolean
  onApply: () => void | Promise<void>; onDismiss: () => void
}) {
  const [expandedFor, setExpandedFor] = useState<string>()
  const notesId = useId()
  const requiredTitle = useId()
  const requiredDialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const required = state.kind === 'required'
  const latest = state.policy?.latestVersion
  const expanded = !!latest && expandedFor === latest
  useStartupReveal(revealStartup && required)
  useLayoutEffect(() => {
    const dialog = requiredDialog.current
    if (!required || !dialog) return
    dialog.showModal()
    title.current?.focus()
    return () => dialog.close()
  }, [required])
  const toggleNotes = <Button variant="quiet" shape="control" className={styles.toggle} data-app-update-action aria-expanded={expanded}
    aria-controls={notesId} onClick={() => setExpandedFor(expanded ? undefined : latest)}>
    업데이트 내역 보기 <Icon icon={chevronRight} size={14} />
  </Button>
  const releaseNotes = <div id={notesId} hidden={!expanded}>
    {expanded && <Card className={styles.notes}>
      <div className={styles.heading}><h3>업데이트 내역</h3><StatusTag kind="activity" label={`v${latest}`} /></div>
      {state.notes?.map(group => <section key={group.title}><h4>{group.title}</h4>
        <ul>{group.items.map(item => <li key={item}>{item}</li>)}</ul>
      </section>)}
      {!state.notes?.length && <p className="muted">업데이트 내역을 확인할 수 없어요.</p>}
    </Card>}
  </div>
  const deferred = state.issue && ['other-windows', 'workout', 'unsaved', 'unknown'].includes(state.issue)
  const info = <><UpdateInfo required={required} current={currentVersion ?? ''} latest={latest ?? ''} />
    {state.issue && <StatusNotice error={!deferred}>{deferred ? '업데이트를 잠시 미뤘어요.' : '업데이트를 완료하지 못했어요.'} {issueText[state.issue]}</StatusNotice>}
    <ErrorDetails details={state.issueDetails} inline />
  </>
  const hint = <p className={styles.hint} data-required={required}><FeedbackIcon name={required ? 'warning' : 'info'} />
    {required ? '업데이트를 완료해야 앱의 모든 기능을 다시 사용할 수 있습니다.' : '나중에 업데이트해도 앱을 계속 사용할 수 있습니다.'}
  </p>
  const showPending = useDelayedPending(state.applying)
  const busyLabel = progress[state.version as keyof typeof progress]
  const [retryLabel, setRetryLabel] = useState(!!state.issue)
  if (!state.applying && retryLabel !== !!state.issue) setRetryLabel(!!state.issue)
  const actions = <div className={styles.actions}>
    <Button variant="primary" pending={state.applying} aria-busy={state.applying || undefined}
      onClick={() => void onApply()}>{showPending && busyLabel ? <ProgressText label={busyLabel} /> : retryLabel ? '업데이트 다시 시도' : '지금 업데이트'}</Button>
    {!required && <Button pending={state.applying} onClick={onDismiss}>나중에</Button>}
  </div>
  return <>
    <div hidden={required} inert={required || state.applying && !state.prompt}>{children}</div>
    {!!currentVersion && !!latest && (required ? <dialog ref={requiredDialog} className={styles.blocker}
      aria-labelledby={requiredTitle} onCancel={event => event.preventDefault()}>
      <AppShell tab="home" authenticated={false} onNavigate={() => {}}>
      <div className={styles.required}>
        <img className={styles.brand} src={wordmark} alt="OVERLOAD" />
        <Card className={styles.panel}><div><StatusTag kind="warning" label="REQUIRED UPDATE" /></div>
          <h1 id={requiredTitle} ref={title} tabIndex={-1}>업데이트가 필요합니다.</h1>
          {info}{toggleNotes}{releaseNotes}{hint}{actions}
        </Card>
      </div>
      </AppShell>
    </dialog> : state.prompt && <div className={`${styles.layer} ${theme.theme}`} data-theme="normal">
      <Dialog title="선택 업데이트" className={styles.modal} onClose={onDismiss} dismissBlocked={state.applying}
        headerLabel={<span className={styles.tag}><StatusTag kind="activity" label="OPTIONAL UPDATE" /></span>}
        headerAction={toggleNotes}>
        <div className={styles.panel}>{info}{releaseNotes}{hint}{actions}</div>
      </Dialog>
    </div>)}
  </>
}
