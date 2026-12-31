import { useLayoutEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { useStartupPending, useStartupReveal } from '../app/useStartupReveal.ts'
import theme from '../app/theme.module.css'
import { StatusNotice } from '../components/ui.tsx'
import { StatusTag } from '../components/common-ui/StatusIndicator.tsx'
import { ErrorDetails } from '../components/common-ui/ErrorDetails.tsx'
import { ActionButton } from '../components/common-ui/ActionButton.tsx'
import { ActionDialog } from '../components/common-ui/ActionDialog.tsx'
import wordmark from '../assets/OVERLOAD_white_transparent.png'
import { appVersion } from './version-policy.ts'
import { applyOfferedUpdate, applyUpdate, postponeUpdate, pwaSnapshot, registerAutomaticUpdate, registerUpdateSafety, subscribePwa } from './registration.ts'
import type { UpdateBlock, UpdateRecovery, UpdateResumeStage } from './registration.ts'
import styles from './AppUpdateBoundary.module.css'

const issueText = {
  network: '인터넷 연결을 확인해 주세요',
  policy: '버전 정보를 확인하지 못했어요',
  download: '새 버전을 내려받지 못했어요',
  'release-mismatch': '아직 새 버전을 준비하고 있어요',
  activation: '새 버전으로 바꾸지 못했어요',
  verification: '새 버전을 확인하지 못했어요',
  'other-windows': '다른 창을 닫고 다시 시도해 주세요',
  'cooperation-blocked': '다른 창을 닫고 다시 시도해 주세요',
  workout: '운동을 마치고 업데이트해 주세요',
  unsaved: '운동 기록을 먼저 저장해 주세요',
  unknown: '저장 상태를 확인하지 못했어요',
}
const deferredIssues = ['other-windows', 'cooperation-blocked', 'workout', 'unsaved', 'unknown']
/** A press meant for the screen underneath can land on the window that has just opened. */
const pressGuard = 500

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
  const starting = useStartupPending()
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
  return <><AppUpdateView state={{ ...state, prompt: !!state.prompt && !starting }} currentVersion={state.recoveryFrom ?? appVersion} revealStartup
    onDismiss={postponeUpdate}
    onApply={async () => {
      if (state.kind === 'optional') await applyOfferedUpdate()
      else await applyUpdate(resume => safety.current(false, resume), recovery && { check: recovery, confirm })
    }}>
    {children}
  </AppUpdateView>
  {discard && <div className={theme.theme} data-theme="normal"><ActionDialog open kind="destructive" title="이 기기의 작업을 지우고 업데이트할까요?"
    description={<><p>{discardNotice[discard]}</p><p>서버에 저장된 운동 기록은 유지돼요.</p></>}
    cancelLabel="취소" confirmLabel="지우고 업데이트" onDismiss={() => decide(false)} onConfirm={() => decide(true)} /></div>}</>
}

type UpdateViewState = Pick<ReturnType<typeof pwaSnapshot>, 'kind' | 'policy' | 'issue' | 'issueDetails' | 'version' | 'applying' | 'notes' | 'cooperating'> & { prompt: boolean }

function UpdateSummary({ state, current }: { state: UpdateViewState; current: string }) {
  const items = state.notes?.flatMap(group => group.items) ?? []
  const deferred = !!state.issue && deferredIssues.includes(state.issue)
  // Work left in this version cannot be finished behind the required screen.
  const issue = state.kind === 'required' && (state.issue === 'workout' || state.issue === 'unsaved') ? 'unknown' : state.issue
  return <div className={styles.summary} data-app-update>
    <p>v{current} → v{state.policy?.latestVersion}</p>
    {items.length > 0 && <ul className={styles.notes} aria-label="업데이트 내역">{items.map(item => <li key={item}>{item}</li>)}</ul>}
    {issue && <StatusNotice error={!deferred}>{issueText[issue]}{!deferred && <ErrorDetails details={state.issueDetails} />}</StatusNotice>}
  </div>
}

function OptionalUpdate({ state, current, pending, confirmLabel, onApply, onDismiss }: {
  state: UpdateViewState; current: string; pending: boolean; confirmLabel: string; onApply: () => void; onDismiss: () => void
}) {
  const openedAt = useRef(0)
  useLayoutEffect(() => { openedAt.current = performance.now() }, [])
  return <div className={theme.theme} data-theme="normal">
    <ActionDialog open kind="confirm" headerLabel={<StatusTag kind="activity" label="선택 업데이트" />} title="새 버전이 있어요"
      description={<UpdateSummary state={state} current={current} />} cancelLabel="나중에" confirmLabel={confirmLabel}
      pending={pending} pendingLabel="업데이트 중" onDismiss={onDismiss}
      onConfirm={() => { if (performance.now() - openedAt.current >= pressGuard) onApply() }} />
  </div>
}

export function AppUpdateView({ children, state, currentVersion, revealStartup = false, onApply, onDismiss }: {
  children: ReactNode; state: UpdateViewState; currentVersion?: string; revealStartup?: boolean
  onApply: () => void | Promise<void>; onDismiss?: () => void
}) {
  const requiredTitle = useId()
  const requiredDialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const required = state.kind === 'required'
  useStartupReveal(revealStartup && required)
  useLayoutEffect(() => {
    const dialog = requiredDialog.current
    if (!required || !dialog) return
    dialog.showModal()
    title.current?.focus()
    return () => dialog.close()
  }, [required])
  const pending = state.applying || !!state.cooperating
  const [failed, setFailed] = useState(!!state.issue)
  if (!state.applying && failed !== !!state.issue) setFailed(!!state.issue)
  const confirmLabel = failed ? '다시 시도' : '업데이트'
  return <>
    <div hidden={required} inert={required || state.cooperating || state.applying && state.version === 'updating' && !state.prompt}>
      {children}
    </div>
    {state.cooperating && !state.applying && <div className={styles.cooperationNotice}>
      <StatusNotice>다른 창에서 업데이트를 진행하고 있어요.</StatusNotice>
    </div>}
    {!!currentVersion && !!state.policy && (required ? <dialog ref={requiredDialog} className={styles.blocker}
      aria-labelledby={requiredTitle} onCancel={event => event.preventDefault()}>
      <div className={`${styles.required} ${theme.theme}`} data-theme="normal">
        <img className={styles.brand} src={wordmark} alt="OVERLOAD" />
        <section className={styles.panel} aria-labelledby={requiredTitle}>
          <StatusTag kind="warning" label="필수 업데이트" />
          <h1 id={requiredTitle} ref={title} tabIndex={-1}>업데이트가 필요해요</h1>
          <UpdateSummary state={state} current={currentVersion} />
          <ActionButton className={styles.action} appearance="primary" loading={pending} loadingLabel="업데이트 중" onClick={() => void onApply()}>{confirmLabel}</ActionButton>
        </section>
      </div>
    </dialog> : state.prompt && <OptionalUpdate state={state} current={currentVersion} pending={pending} confirmLabel={confirmLabel}
      onApply={() => void onApply()} onDismiss={() => onDismiss?.()} />)}
  </>
}
