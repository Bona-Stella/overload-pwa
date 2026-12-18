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
import { ActionDialog } from '../components/common-ui/ActionDialog.tsx'
import wordmark from '../assets/OVERLOAD_white_transparent_4x.png'
import { appVersion } from './version-policy.ts'
import { applyUpdate, pwaSnapshot, registerAutomaticUpdate, registerUpdateSafety, subscribePwa } from './registration.ts'
import type { UpdateBlock, UpdateRecovery, UpdateResumeStage } from './registration.ts'
import { ProgressText } from '../components/common-ui/ProgressText.tsx'
import { useDelayedPending } from '../components/useDelayedPending.ts'
import styles from './AppUpdateBoundary.module.css'

const issueText = {
  network: '네트워크 연결을 확인한 뒤 다시 시도해 주세요.',
  policy: '서버의 앱 버전 정보를 확인하지 못했어요.',
  download: '최신 앱 파일을 다운로드하거나 확인하지 못했어요.',
  'release-mismatch': '서버가 안내한 버전과 배포된 앱 파일이 일치하지 않아요. 배포가 완료된 뒤 다시 시도해 주세요.',
  activation: '새 버전으로 전환하지 못했어요.',
  verification: '다시 열린 앱의 버전을 확인하지 못했어요.',
  'storage-recovery': '이 기기의 운동 저장소를 열지 못했어요. 다른 OVERLOAD 창을 닫고 다시 시도해 주세요.',
  'other-windows': '다른 OVERLOAD 창이 열려 있어요. 각 창에서 작업을 마친 뒤 함께 업데이트할 수 있어요.',
  'cooperation-blocked': '다른 OVERLOAD 탭이나 앱 창에서 작업을 마치고 닫은 뒤 다시 시도해 주세요.',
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

const discardNotice = {
  workout: '이 기기에만 있는 운동 입력과 아직 전송되지 않은 수행 기록이 사라져요.',
  start: '이 기기에 남은 운동 시작 요청을 지워요.',
  closed: '이 기기에 남은 기록 변경 요청을 지워요. 서버에 반영되지 않은 변경은 사라져요.',
}

export function AppUpdateBoundary({ children, checkSafety, recovery }: {
  children: ReactNode; checkSafety: (cooperative?: boolean, resume?: UpdateResumeStage) => Promise<UpdateBlock | undefined>
  recovery?: () => Promise<UpdateRecovery | null>
}) {
  const state = useSyncExternalStore(subscribePwa, pwaSnapshot, pwaSnapshot)
  const safety = useRef(checkSafety)
  const [discard, setDiscard] = useState<UpdateRecovery['kind']>()
  const pendingDiscard = useRef<((confirmed: boolean) => void) | null>(null)
  const recoveryCheck = useRef(recovery)
  useLayoutEffect(() => { safety.current = checkSafety }, [checkSafety])
  useLayoutEffect(() => { recoveryCheck.current = recovery }, [recovery])
  useLayoutEffect(() => registerUpdateSafety(() => safety.current(true)), [])
  useLayoutEffect(() => () => pendingDiscard.current?.(false), [])
  const confirm = (kind: UpdateRecovery['kind']) => new Promise<boolean>(resolve => {
    pendingDiscard.current = resolve
    setDiscard(kind)
  })
  useLayoutEffect(() => {
    if (!import.meta.env.PROD) return
    return registerAutomaticUpdate(stage => safety.current(!stage && pwaSnapshot().kind !== 'required', stage), {
      check: () => recoveryCheck.current?.() ?? Promise.resolve(null), confirm,
    })
  }, [])
  const decide = (confirmed: boolean) => {
    const resolve = pendingDiscard.current
    pendingDiscard.current = null
    setDiscard(undefined)
    resolve?.(confirmed)
  }
  return <><AppUpdateView state={{ ...state, prompt: false }} currentVersion={state.recoveryFrom ?? appVersion} revealStartup
    onApply={() => applyUpdate(resume => safety.current(false, resume), recovery && { check: recovery, confirm })}>
    {children}
  </AppUpdateView>
  {discard && <ActionDialog open kind="destructive" title="이 기기의 작업을 지우고 업데이트할까요?"
    description={<><p>{discardNotice[discard]}</p><p>서버에 저장된 운동 기록은 유지돼요.</p></>}
    cancelLabel="취소" confirmLabel="지우고 업데이트" onDismiss={() => decide(false)} onConfirm={() => decide(true)} />}</>
}

type UpdateViewState = Pick<ReturnType<typeof pwaSnapshot>, 'kind' | 'policy' | 'issue' | 'issueDetails' | 'version' | 'applying' | 'notes' | 'cooperating' | 'cooperationProgress'> & { prompt: boolean }

export function AppUpdateView({ children, state, currentVersion, revealStartup = false, onApply, onCooperate, onDismiss }: {
  children: ReactNode; state: UpdateViewState; currentVersion?: string; revealStartup?: boolean
  onApply: () => void | Promise<void>; onCooperate?: () => void | Promise<void>; onDismiss?: () => void
}) {
  const [expandedFor, setExpandedFor] = useState<string>()
  const [confirmCooperation, setConfirmCooperation] = useState(false)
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
  const deferred = state.issue && ['other-windows', 'cooperation-blocked', 'workout', 'unsaved', 'unknown'].includes(state.issue)
  const info = <><UpdateInfo required={required} current={currentVersion ?? ''} latest={latest ?? ''} />
    {state.issue && <StatusNotice error={!deferred} block>
      <p>{deferred ? '업데이트를 잠시 미뤘어요.' : '업데이트를 완료하지 못했어요.'} {issueText[state.issue === 'other-windows' && !onCooperate ? 'cooperation-blocked' : state.issue]}
        {required && ['workout', 'unsaved', 'unknown'].includes(state.issue) && ' 다시 시도하면 운동 저장 상태를 확인해요.'}</p>
      {!deferred && <ErrorDetails details={state.issueDetails} triggerClassName={styles.detailsAction} />}
    </StatusNotice>}
  </>
  const hint = <p className={styles.hint} data-required={required}><FeedbackIcon name={required ? 'warning' : 'info'} />
    {required ? '업데이트를 완료해야 앱의 모든 기능을 다시 사용할 수 있습니다.' : '나중에 업데이트해도 앱을 계속 사용할 수 있습니다.'}
  </p>
  const pending = state.applying || !!state.cooperating
  const showPending = useDelayedPending(pending)
  const busyLabel = progress[state.version as keyof typeof progress]
  const [retryLabel, setRetryLabel] = useState(!!state.issue)
  if (!state.applying && retryLabel !== !!state.issue) setRetryLabel(!!state.issue)
  const actions = <div className={styles.actions}>
    <Button variant="primary" pending={pending} aria-busy={pending || undefined}
      onClick={() => void onApply()}>{showPending && busyLabel ? <ProgressText label={busyLabel} /> : retryLabel ? '업데이트 다시 시도' : '지금 업데이트'}</Button>
    {state.issue === 'other-windows' && onCooperate &&
      <Button pending={pending} onClick={() => setConfirmCooperation(true)}>다른 창도 업데이트</Button>}
    {!required && <Button pending={pending} onClick={onDismiss}>나중에</Button>}
  </div>
  const result = state.cooperationProgress
  const resultNotice = result && <StatusNotice>
    {result.total}개 창 중 {result.completed}개에서 업데이트를 확인했어요.
    {result.completed < result.total && ' 나머지 창에서 앱 버전을 확인하거나 업데이트를 다시 시도해 주세요.'}
  </StatusNotice>
  return <>
    <div hidden={required} inert={required || state.cooperating || state.applying && !state.prompt}>
      {resultNotice && <div className={styles.cooperationNotice}>{resultNotice}</div>}
      {children}
    </div>
    {state.cooperating && !state.applying && <div className={styles.cooperationNotice}>
      <StatusNotice>다른 창에서 업데이트를 진행하고 있어요.</StatusNotice>
    </div>}
    {!!currentVersion && !!latest && (required ? <dialog ref={requiredDialog} className={styles.blocker}
      aria-labelledby={requiredTitle} onCancel={event => event.preventDefault()}>
      <AppShell tab="home" authenticated={false} onNavigate={() => {}}>
      <div className={styles.required}>
        <img className={styles.brand} src={wordmark} alt="OVERLOAD" />
        <Card className={styles.panel}><div><StatusTag kind="warning" label="REQUIRED UPDATE" /></div>
          <h1 id={requiredTitle} ref={title} tabIndex={-1}>업데이트가 필요합니다.</h1>
          {info}{toggleNotes}{releaseNotes}{hint}{resultNotice}{actions}
        </Card>
      </div>
      </AppShell>
    </dialog> : state.prompt && <div className={`${styles.layer} ${theme.theme}`} data-theme="normal">
      <Dialog title="선택 업데이트" className={styles.modal} onClose={() => onDismiss?.()} dismissBlocked={pending}
        headerLabel={<span className={styles.tag}><StatusTag kind="activity" label="OPTIONAL UPDATE" /></span>}
        headerAction={toggleNotes}>
        <div className={styles.panel}>{info}{releaseNotes}{hint}{resultNotice}{actions}</div>
      </Dialog>
    </div>)}
    <ActionDialog open={confirmCooperation} kind="confirm" title="다른 창도 업데이트할까요?"
      description="현재 실행 중인 다른 OVERLOAD 창도 새 버전으로 전환합니다. 각 창의 운동 및 저장 상태를 확인한 후 안전하게 진행합니다."
      cancelLabel="취소" confirmLabel="다른 창도 업데이트" onDismiss={() => setConfirmCooperation(false)}
      onConfirm={() => { setConfirmCooperation(false); void onCooperate?.() }} />
  </>
}
