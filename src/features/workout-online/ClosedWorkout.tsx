import { useCardioEstimate } from '../settings/convenience.ts'
import { AuthContext, usePublicDemo } from '../auth/context.ts'
import { ActionMenu } from '../../components/common-ui/ActionMenu.tsx'
import type { SavedReview } from './saved-weight-review.ts'
import {SavedWeightReview} from './SavedWeightReview.tsx'
import type {ReactNode} from 'react'
import { useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useNavigationGuard } from '../../app/navigation.ts'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { useDelayedPending } from '../../components/useDelayedPending.ts'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { ReadOnlyDetailContext } from '../../components/detail-view-mode.ts'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import styles from '../workout-flow/WorkoutFlow.module.css'
import detailStyles from '../workout-flow/WorkoutRecordDetail.module.css'
import { Dialog } from '../../components/Dialog.tsx'
import { recordDeletionConsequence } from '../../components/common-ui/message-copy.ts'
import { NoticeButton } from '../../components/common-ui/NoticeButton.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { createRepeatPointerGuard } from '../../components/repeatPointerGuard.ts'
import type { RepeatPointerGuard } from '../../components/repeatPointerGuard.ts'
import { WorkoutApi } from './api.ts'
import { WorkoutStore } from './storage.ts'
import { closedPendingApprovals } from './closed-model.ts'
import { ClosedWorkoutController, olderRecordVersion } from './closed-controller.ts'
import type { ClosedDisplay, ClosedState } from './closed-controller.ts'
import type { Manufacturer, Scope, Session } from './types.ts'
import { WorkoutSummary } from '../workout-flow/WorkoutSummary.tsx'
import { ApprovalForm } from '../workout-flow/ApprovalForm.tsx'
import { summaryData } from './summary-data.ts'
import { correctedRecordFields, recordChangeGroups } from './record-changes.ts'
import { RecordChangeHistory } from './RecordChangeHistory.tsx'
import { RecordCorrection } from './RecordCorrection.tsx'
import { batchCorrection, newCorrection } from './record-correction.ts'
import type { CorrectionDraft } from './record-correction.ts'
import type { StandardExercise } from './types.ts'

const recordName = (server: Session, id: string, definitions: StandardExercise[]) =>
  server.initialPlan.weightExercises.find(e=>e.sessionExerciseId===id)?.exerciseName
  ?? server.initialPlan.cardioActivities.find(e=>e.sessionActivityId===id)?.plan.name
  ?? server.snapshot.state.appliedPlan.cardioActivities.find(e=>e.sessionActivityId===id)?.plan.name
  ?? definitions.find(e=>e.id===server.snapshot.state.sessionExercises.find(e=>e.id===id)?.standardExerciseId)?.name ?? '추가된 운동'
type ClosedPersistence = { store: ConstructorParameters<typeof ClosedWorkoutController>[1]; acquire: ConstructorParameters<typeof ClosedWorkoutController>[6] }

export function ClosedWorkout({ api, scope, recordId, getListVersion, session, cache, authorized, onServer, onRoutineApproved, onInvalid, manufacturers = [], definitions = [], onBack, backLabel, accountReady, summary = false, onSettled, persistence, generalReadOnly = false }: { summary?: boolean; onSettled?: (loaded: boolean) => void; api: WorkoutApi; scope: Scope; recordId: string; getListVersion?: (id: string) => string | undefined; session: Session | null; cache: Map<string, ClosedDisplay>; manufacturers?: Manufacturer[]; definitions?: StandardExercise[]; onBack?: () => void; backLabel?: string; accountReady: boolean; authorized: () => boolean; onServer: (server: Session, changed: boolean) => void; onRoutineApproved: (scope: Scope, routineId: string, version: string) => void; onInvalid?: (error: unknown) => void; persistence?: ClosedPersistence; generalReadOnly?: boolean }) {
  const demoDeviceId = useContext(AuthContext)?.state.publicDemoDeviceId
  const latest = useRef({ session, authorized, onServer, onInvalid, accountReady, onSettled })
  useLayoutEffect(() => { latest.current = { session, authorized, onServer, onInvalid, accountReady, onSettled } }, [session, authorized, onServer, onInvalid, accountReady, onSettled])
  const [view, setView] = useState<{ controller: ClosedWorkoutController; state: ClosedState } | null>(null)
  const [review, setReview] = useState<{ version: string; verified: SavedReview | null } | null>(null)
  const onReviewSettled = useCallback((version: string, verified: SavedReview | null) => setReview({ version, verified }), [])
  const [presentedVersion, setPresentedVersion] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  const server = view?.state.server
  const deload = server?.initialPlan.routineId === null
  const stale = !!server && olderRecordVersion(server.version, view?.state.minimumVersion)
  const ready = accountReady && view && !view.state.busy && (server && !stale
    ? !!server.deletedAt || deload || review?.version === server.version : !!view.state.issue)
  const showRecord = accountReady && !stale && !!server && (ready || presentedVersion === server.version || summary && presentedVersion !== null)
  const [lastIssue, setLastIssue] = useState<string | null>(null)
  const issue = view?.state.busy ? lastIssue : view?.state.issue ?? lastIssue
  const recovery = useReadRecoveryToast(accountReady ? recordId : null, !view || view.state.busy || !showRecord && !issue ? 'pending' : issue ? 'failed' : 'ready', '운동 기록을 불러왔어요.')
  const showSummaryWait = useDelayedPending(summary && !showRecord && !issue)
  if (showRecord && presentedVersion !== server.version) setPresentedVersion(server.version)
  useLayoutEffect(() => { if (ready && latest.current.authorized()) latest.current.onSettled?.(!!server && !server.deletedAt && !stale) }, [ready, server, stale])
  useLayoutEffect(() => {
    if (!accountReady || !view || !latest.current.authorized()) return
    const { server, changes, busy, issue, changesIssue, minimumVersion } = view.state
    const previous = cache.get(recordId)
    if (previous && server && (server.deletedAt || previous.server.version !== server.version || olderRecordVersion(previous.server.version, minimumVersion))) {
      cache.delete(recordId)
    }
    if (!server || server.deletedAt || olderRecordVersion(server.version, minimumVersion) || busy || issue || changesIssue || !changes) return
    const savedReview = review?.version === server.version ? review.verified : null
    const sameVersionReview = cache.get(recordId)?.review
    cache.delete(recordId)
    cache.set(recordId, { server, changes, review: savedReview ?? sameVersionReview })
    if (cache.size > 12) cache.delete(cache.keys().next().value!)
  }, [accountReady, cache, recordId, review, view])
  useLayoutEffect(() => {
    if (!accountReady || !latest.current.authorized()) return
    const store = persistence ? null : new WorkoutStore()
    const listVersion = getListVersion?.(recordId)
    const known = latest.current.session
    const initial = known?.id === recordId && known.userId === scope.userId && known.dataGeneration === scope.dataGeneration ? known : null
    const cached = !summary && !initial?.deletedAt && (!initial || !listVersion || !olderRecordVersion(listVersion, initial.version))
      ? cache.get(recordId) : undefined
    let lastServer = cache.get(recordId)?.server ?? initial
    const c = new ClosedWorkoutController(api, persistence?.store ?? store!, scope, recordId, () => latest.current.authorized(),
      server => {
        latest.current.onServer(server, !!lastServer && lastServer.version !== server.version)
        lastServer = server
      }, persistence?.acquire, error => {
        cache.delete(recordId)
        latest.current.onInvalid?.(error)
      }, cached, listVersion, demoDeviceId)
    const update = () => {
      const state = c.getSnapshot()
      if (!state.busy) setLastIssue(state.issue)
      setView({ controller: c, state })
    }
    const unsubscribe = c.subscribe(update)
    setPresentedVersion(c.getSnapshot().server?.version ?? null)
    setReview(null)
    update()
    let cancelled = false
    queueMicrotask(() => {
      if (!latest.current.accountReady || cancelled) return
      void c.open(initial && !olderRecordVersion(initial.version, listVersion) ? initial : undefined)
    })
    return () => { cancelled = true; unsubscribe(); c.stop(); void store?.close() }
  }, [api, accountReady, cache, scope, recordId, getListVersion, retry, persistence, summary, demoDeviceId])
  const readOnly = useContext(ReadOnlyDetailContext)
  const writable = !!(!readOnly && accountReady && !stale && !view?.state.changesIssue && view?.state.writable
    && (deload || !generalReadOnly && review?.verified && review.version === view.state.server?.version))
  if (accountReady && server?.deletedAt) return <>
    <RecordSubpageHeader title={summary ? '운동 기록 요약' : '운동 기록 상세'} onBack={onBack} backLabel={backLabel} />
    <StatusNotice>삭제된 운동이에요. 기록을 변경할 수 없어요.</StatusNotice>
  </>
  return <>
    {!showRecord && <>
      <RecordSubpageHeader title={summary ? '운동 기록 요약' : '운동 기록 상세'} onBack={onBack} backLabel={backLabel} />
      {issue ? <ReadError layout="page" title={summary ? '운동 요약을 불러오지 못했어요' : '운동 기록을 불러오지 못했어요'}
        action={<RefreshButton appearance="retry" loading={!!view?.state.busy} failure={issue} onRefresh={() => recovery.retry(() => stale ? void view?.controller.refresh() : setRetry(value => value + 1))} />}>
        {summary && session?.status === 'FINISHED' && <p className="muted small">운동을 종료했고 기록은 저장됐어요.</p>}
      </ReadError>
        : summary ? showSummaryWait && <StatusNotice>운동 기록 요약을 불러오고 있어요.</StatusNotice>
          : <LoadingSkeleton layout="detail" label="운동 기록을 확인하고 있어요." />}
    </>}
    {view?.state.server && <div hidden={!showRecord}>
      <ClosedWorkoutView {...view} writesReady={writable} accountReady={accountReady} manufacturers={manufacturers} definitions={definitions} onBack={onBack} backLabel={backLabel} summary={summary}
        renderReview={deload ? undefined : correcting => <SavedWeightReview api={api} session={view.state.server!} cached={cache.get(recordId)?.review} readOnly={!summary} disabled={correcting||!writable||view.state.busy||!!view.state.pending&&view.state.pending.status==='PENDING'} authorized={authorized} onChanged={view.controller.refresh} onRoutineApproved={onRoutineApproved} onReadSettled={onReviewSettled} onInvalidRead={view.controller.invalidateRead}/>} />
    </div>}
    <Toast toast={recovery.toast} onDismiss={recovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </>
}
export function ClosedWorkoutView({ state, controller, writesReady = true, accountReady = true, manufacturers = [], definitions = [], onBack = () => {}, backLabel, summary = false, reviewContent, renderReview, takeInitialScroll }: { reviewContent?:ReactNode; renderReview?: (correcting: boolean) => ReactNode; summary?: boolean; takeInitialScroll?: () => boolean; state: ClosedState; controller: ClosedWorkoutController; writesReady?: boolean; accountReady?: boolean; manufacturers?: Manufacturer[]; definitions?: StandardExercise[]; onBack?: () => void; backLabel?: string }) {
  const publicDemo = usePublicDemo()
  const readOnly = useContext(ReadOnlyDetailContext)
  const [baseline, setBaseline] = useState<Session | null>(null)
  const [drafts, setDrafts] = useState(new Map<string, CorrectionDraft>())
  const [deleted, setDeleted] = useState(new Set<string>())
  const [openId, setOpenId] = useState<string | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const [dialog, setDialog] = useState(false)
  const [deleteCloseGuard] = useState(createRepeatPointerGuard)
  const [confirm, confirmation] = useConfirmation()
  const editorId = useId()
  const saving = useRef(false)
  const [request, setRequest] = useState<string | null>(null)
  const server = state.server
  const correcting = baseline !== null
  const pending = state.pending?.status === 'PENDING'
  const writable = !readOnly && state.writable && writesReady
  const disabled = state.busy || !writable || !!server?.deletedAt || !!state.changesIssue || pending
  const [autoEstimate] = useCardioEstimate(state.server?.userId ?? null)
  const batch = baseline && batchCorrection(baseline, drafts, deleted)
  const stale = !!baseline && baseline.version !== server?.version
  const dirty = !!(batch?.changed || batch?.errors.size)
  const confirmed = correcting && state.pending?.status === 'CONFIRMED' && request === state.pending.requestJson
  const closeMode = () => {
    setBaseline(null)
    setDrafts(new Map())
    setDeleted(new Set())
    setOpenId(null)
    setRequest(null)
    setSaveFailed(false)
  }
  if (confirmed && !state.busy) closeMode()
  const canDiscard = (duringTraversal = false) => !saving.current && !state.busy && (!dirty || confirm({
    title: '저장하지 않은 변경사항이 있어요.', description: <p>변경사항을 저장하지 않고 정정 모드를 종료할까요?</p>,
    confirmLabel: '저장하지 않고 닫기', cancelLabel: '계속 편집', duringTraversal,
  }))
  useNavigationGuard(() => !correcting || !accountReady || canDiscard(true))
  useEffect(() => {
    if (!dirty || !accountReady) return
    const preventUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [dirty, accountReady])
  const notice = !dialog && server && (state.issue || (!pending && state.notice))
  const feedback = useReadErrorToast(notice || null, state.issue ? pending ? 'warning' : 'error' : state.noticeTone ?? 'info')
  const recovery = useReadRecoveryToast(accountReady ? 'record-detail:' + (server?.id ?? '') : null, state.busy ? 'pending' : state.issue || state.changesIssue ? 'failed' : server ? 'ready' : 'pending', '운동 기록을 불러왔어요.')
  const refresh = () => recovery.retry(() => void controller.refresh())
  const toast = <Toast toast={feedback.toast ?? recovery.toast} onDismiss={feedback.toast ? feedback.dismiss : recovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  if (!server) return <ReadError layout="page" title="운동 기록을 불러오지 못했어요" action={<RefreshButton appearance="retry" loading={state.busy} failure={state.issue} onRefresh={refresh} />} />
  const name = (id: string) => recordName(server,id,definitions)
  const records = new Map([...(baseline ?? server).snapshot.state.performedSets, ...(baseline ?? server).snapshot.state.cardioResults].map(record => [record.id, record]))
  const history = recordChangeGroups(state.changes?.events ?? [])
  const pendingActions = pending && !dialog && <Card className={detailStyles.recordPending}><StatusNotice>변경 결과를 아직 확인하지 못했어요.</StatusNotice>
    <div className={detailStyles.recordPendingActions}>
      <NoticeButton icon disabled={!writable || !!server.deletedAt} pending={state.busy} onClick={() => void controller.retry()}>저장 결과 확인</NoticeButton>
      <NoticeButton disabled={!writable || !state.changes || !!state.changesIssue} pending={state.busy} onClick={() => void confirm({
        title: '현재 기록을 확인했나요?', description: <p>현재 기록과 변경 이력을 검토 완료로 표시해요.<br />추가 변경은 다시 선택해 주세요.</p>,
        confirmLabel: '검토 완료', onConfirm: () => controller.reviewed(),
      })}>현재 기록 확인 완료</NoticeButton>
    </div>
  </Card>
  const status = <>
    {server.status==='AUTO_CLOSED' && <StatusNotice>오랫동안 새 기록이 없어 운동을 자동으로 마쳤어요. 실제로 끝낸 시간은 알 수 없어요.</StatusNotice>}
    {server.deletedAt && <StatusNotice>삭제된 운동이에요. 기록을 변경할 수 없어요.</StatusNotice>}
    {!readOnly && !state.busy && !state.writable && <StatusNotice>읽기 전용</StatusNotice>}
    {!state.writable && !server.deletedAt && accountReady && (!state.busy || state.issue) &&
      <RefreshButton loading={state.busy} onRefresh={refresh} />}
    {pendingActions}
  </>
  const menu = <ActionMenu label="운동 기록 메뉴" className={styles.recordMenu} vertical actions={[
    { label: '기록 정정', disabled: disabled || correcting, run: () => setBaseline(server) },
    ...(!summary && !publicDemo ? [{ label: '기록 전체 삭제', danger: true, disabled: disabled || correcting, run: (event: Parameters<typeof deleteCloseGuard.arm>[0]) => { deleteCloseGuard.arm(event); setDialog(true) } }] : []),
  ]} />
  const dialogs = <>
    {confirmation}
    {dialog && <DeleteDialog server={server} controller={controller} busy={state.busy} issue={state.issue} writable={writable} resultPending={state.pending?.status === 'PENDING'} closePointerGuard={deleteCloseGuard} onClose={()=>setDialog(false)}/>}
  </>
  const submit = async () => {
    if (!batch?.changed || batch.errors.size || disabled || stale || saving.current) return
    saving.current = true
    setRequest(JSON.stringify(batch.body))
    try {
      if (await controller.edit(batch.body)) closeMode()
      else setSaveFailed(true)
    } finally { saving.current = false }
  }
  const markDeleted = (id: string, remove: boolean) => {
    setDeleted(current => {
      const next = new Set(current)
      if (remove) next.add(id)
      else next.delete(id)
      return next
    })
    setSaveFailed(false)
  }
  const controls = (id: string, label: string) => {
    const record = records.get(id)
    if (!baseline || !record) return {}
    const open = openId === id
    const markedForDeletion = deleted.has(id)
    const skipped = 'status' in record && record.status === 'SKIPPED'
    const draft = open ? drafts.get(id) ?? newCorrection(baseline, record, autoEstimate) : null
    const changed = markedForDeletion || !!batch?.errors.has(id)
      || !!batch?.body.setCorrections.some(value => value.id === id)
      || !!batch?.body.cardioCorrections.some(value => value.id === id)
    const triggerId = editorId + '-trigger-' + id
    return {
      trigger: markedForDeletion ? <Button id={triggerId} shape="control" variant="quiet" className={detailStyles.editRecord} disabled={disabled || stale}
        aria-label={label + ' 삭제 취소'} onClick={() => markDeleted(id,false)}><FeedbackIcon name="undo" size={17}/></Button>
        : <Button id={triggerId} shape="control" variant="quiet" className={detailStyles.editRecord} disabled={disabled || stale}
        aria-label={label + (skipped ? ' 삭제' : ' 정정')} aria-expanded={open} aria-controls={open ? editorId : undefined}
        onClick={() => setOpenId(open ? null : id)}><FeedbackIcon name={open ? 'chevron' : skipped ? 'destructive' : 'edit'} size={17}/></Button>,
      editor: draft && <div id={editorId} key={id}>
        <RecordCorrection draft={draft} disabled={disabled || stale} deleted={markedForDeletion} changed={changed} issue={batch?.errors.get(id)}
          onClose={() => {
            setOpenId(null)
            document.getElementById(triggerId)?.focus({ preventScroll: true })
          }}
          onChange={values => {
            setDrafts(current => new Map(current).set(id, { ...(current.get(id) ?? draft), ...values }))
            setSaveFailed(false)
          }} onDelete={() => markDeleted(id,true)}/>
      </div>,
    }
  }
  const data = summaryData(batch?.display ?? server, definitions)
  const preview = batch ? summaryData(batch.preview, definitions) : null
  const footer = correcting && <div className={detailStyles.batchActions}>
    {stale && !pending && <StatusNotice error>그사이 기록이 바뀌었어요. 고치던 내용을 확인한 뒤 닫고 최신 기록에서 다시 열어 주세요.</StatusNotice>}
    {batch?.errors.size ? <StatusNotice error>입력값을 확인해 주세요.</StatusNotice> : null}
    {saveFailed && !pending && !stale && <StatusNotice error>{state.issue ?? '변경을 저장하지 못했어요.'}</StatusNotice>}
    <Button variant="primary" className={detailStyles.saveBatch} disabled={disabled || stale || !batch?.changed || !!batch.errors.size}
      pending={state.busy} onClick={() => void submit()}>변경사항 저장</Button>
    <Button variant="secondary" disabled={state.busy} onClick={async () => {
      if (await canDiscard()) closeMode()
    }}>정정 모드 종료</Button>
  </div>
  return <><WorkoutSummary reviewContent={renderReview ? renderReview(correcting) : reviewContent} {...data}
    recordFacts={preview?.recordFacts ?? data.recordFacts} manufacturers={manufacturers}
    onBack={async () => { if (!correcting || await canDiscard()) { closeMode(); onBack() } }} backLabel={backLabel}
    detail={!summary} takeInitialScroll={takeInitialScroll} recordMenu={readOnly ? undefined : menu} recordFooter={footer}
    recordChanges={{ preview: dirty, deleted, corrected: correctedRecordFields(baseline ?? server, state.changes?.events ?? [], batch?.display ?? server), controls }}>
    {(!summary || correcting) && <RecordChangeHistory groups={history} timeZone={server.startedTimeZone} name={name} semantics={server.loadSemanticsByExercise}/>}
    {state.changesIssue && <Card><h2>기록 변경 이력</h2>
      <ReadError action={<RefreshButton appearance="retry" loading={state.busy} failure={state.changesIssue} onRefresh={refresh}/>}/></Card>}
    {status}
    {!summary && closedPendingApprovals(server).map(({ sessionExerciseId }) =>
      <ClosedApproval key={sessionExerciseId} server={server} id={sessionExerciseId} name={name(sessionExerciseId)} controller={controller} disabled={disabled || correcting}/>)}
  </WorkoutSummary>{accountReady&&dialogs}{accountReady&&toast}</>
}
function DeleteDialog({ server, controller, busy, issue, writable, resultPending, onClose, closePointerGuard }: { server: Session; controller: ClosedWorkoutController; busy: boolean; issue: string | null; writable: boolean; resultPending: boolean; onClose: () => void; closePointerGuard: RepeatPointerGuard }) {
  const [version] = useState(server.version)
  const [failed, setFailed] = useState(false)
  return <Dialog title="운동 기록을 삭제할까요?" tone="destructive" closePointerGuard={closePointerGuard} dismissBlocked={busy} onClose={onClose}>
    <div className="stack">
      <p>{server.workoutDate} · {server.initialPlan.routineName}<br />기록과 통계에서 제외돼요.<br />{recordDeletionConsequence}</p>
      {failed && <StatusNotice error>{resultPending
        ? <>삭제 결과를 확인하지 못했어요.<br />이 창을 닫고 ‘저장 결과 확인’을 눌러 주세요.</>
        : issue ?? <>운동을 삭제하지 못했어요.<br />최신 기록을 확인해 주세요.</>}</StatusNotice>}
      <div className="row">
        <Button variant="neutral" disabled={busy} onPointerDown={closePointerGuard.pointerDown} onPointerCancel={closePointerGuard.pointerCancel}
          onClick={event => { if (!closePointerGuard.blocksClick(event)) onClose() }}>취소</Button>
        <Button variant="destructive" loading={busy} disabled={!writable || resultPending && !busy} onClick={async () => { if (await controller.delete(version)) onClose(); else setFailed(true) }}>삭제</Button>
      </div>
    </div>
  </Dialog>
}
function ClosedApproval({ server, id, name, controller, disabled }: { server: Session; id: string; name: string; controller: ClosedWorkoutController; disabled: boolean }) {
  const [weight, setWeight] = useState('')
  const [issue, setIssue] = useState('')
  const weightLabel = server.loadSemanticsByExercise?.[id] === 'ASSISTANCE' ? '보조 중량' : '중량'
  const loadType = server.initialPlan.weightExercises.find(exercise => exercise.sessionExerciseId === id)?.loadType ?? null
  const [confirm, confirmation] = useConfirmation()
  const decide = async (keep: boolean) => {
    if (!keep && !weight.trim()) { setIssue('중량을 입력해 주세요.'); return }
    const current = keep ? null : await controller.approvalContext(id, server.version)
    if (!keep && !current) return
    await confirm({
      title: keep ? '현재 루틴 ' + weightLabel + '을 유지할까요?' : '새 ' + weightLabel + '을 승인할까요?',
      description: <p>{current ? <>{current.weight} kg에서 {weight} kg으로 변경해요.<br />이전 기록은 그대로예요.</> : '남은 승인 요청은 적용하지 않아요.'}</p>,
      confirmLabel: keep ? '현재 ' + weightLabel + ' 유지' : weightLabel + ' 승인',
      onConfirm: async () => { await controller.resolve(id, server.version, current ? { ...current, nextWeight: weight } : undefined) },
    })
  }
  return <Card className={styles.approvalConfirmation}>
    <ApprovalForm name={name} weightLabel={weightLabel} reason="지금 선택해도 이전 기록과 그때의 평가는 바뀌지 않아요."
      value={weight} loadType={loadType} disabled={disabled} issue={issue} onChange={next => { setWeight(next); setIssue('') }} onDecide={keep => void decide(keep)} />
    {confirmation}
  </Card>
}
