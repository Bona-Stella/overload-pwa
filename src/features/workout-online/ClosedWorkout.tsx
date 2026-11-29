import { ActionMenu } from '../../components/common-ui/ActionMenu.tsx'
import {SavedWeightReview} from './SavedWeightReview.tsx'
import type {ReactNode} from 'react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useNavigationGuard } from '../../app/navigation.ts'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { useDelayedPending } from '../../components/useDelayedPending.ts'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { ContentError } from '../../components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import styles from '../workout-flow/WorkoutFlow.module.css'
import detailStyles from '../workout-flow/WorkoutRecordDetail.module.css'
import { Dialog } from '../../components/Dialog.tsx'
import { recordDeletionConsequence } from '../../components/common-ui/message-copy.ts'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { createRepeatPointerGuard } from '../../components/repeatPointerGuard.ts'
import type { RepeatPointerGuard } from '../../components/repeatPointerGuard.ts'
import { WorkoutApi } from './api.ts'
import { WorkoutStore } from './storage.ts'
import type { LocalWorkout } from '../workout-local/types.ts'
import { ClosedWorkoutController } from './closed-controller.ts'
import type { ClosedDisplay, ClosedState } from './closed-controller.ts'
import type { Manufacturer, ClosedPage, Scope, Session } from './types.ts'
import { onlineIssue } from './controller.ts'
import { WorkoutSummary } from '../workout-flow/WorkoutSummary.tsx'
import { WeightWheelField } from '../workout-flow/WeightWheelFields.tsx'
import { summaryData } from './summary-data.ts'
import { correctedRecordFields, recordChangeGroups } from './record-changes.ts'
import { RecordChangeHistory } from './RecordChangeHistory.tsx'
import { RecordCorrection } from './RecordCorrection.tsx'
import { batchCorrection, newCorrection } from './record-correction.ts'
import type { CorrectionDraft } from './record-correction.ts'
import type { StandardExercise } from './types.ts'

const time = (value: string | null) => value ? new Date(value).toLocaleString('ko-KR') : '없음'
const recordName = (server: Session, id: string, definitions: StandardExercise[]) =>
  server.initialPlan.weightExercises.find(e=>e.sessionExerciseId===id)?.exerciseName
  ?? server.initialPlan.cardioActivities.find(e=>e.sessionActivityId===id)?.plan.name
  ?? server.snapshot.state.appliedPlan.cardioActivities.find(e=>e.sessionActivityId===id)?.plan.name
  ?? definitions.find(e=>e.id===server.snapshot.state.sessionExercises.find(e=>e.id===id)?.standardExerciseId)?.name ?? '추가된 운동'
export function WorkoutHistory({ api, scope, onOpen, refreshKey, onInvalid }: { api: WorkoutApi; scope: Scope; onOpen: (id: string) => void; refreshKey: string; onInvalid?: (error: unknown) => void }) {
  const [page, setPage] = useState<ClosedPage | null>(null), [busy, setBusy] = useState(true), [issue, setIssue] = useState<string | null>(null)
  const flight = useRef<AbortController | null>(null)
  const { userId, dataGeneration } = scope
  const failure = useCallback((error: unknown) => {
    setPage(null); setIssue(onlineIssue(error))
    if (['DATA_GENERATION_MISMATCH','OWNER_MISMATCH','SESSION_CHANGED'].includes((error as { code?: string }).code ?? '')) onInvalid?.(error)
  }, [onInvalid])
  const load = useCallback(async (cursor: ClosedPage['next'] = null) => {
    flight.current?.abort(); const abort = new AbortController(); flight.current = abort
    await Promise.resolve(); if (abort.signal.aborted) return
    setBusy(true); setIssue(null)
    try { const next = await api.closed({ userId, dataGeneration }, cursor, abort.signal); if (!abort.signal.aborted) setPage(previous => cursor && previous ? { ...next, sessions: [...previous.sessions, ...next.sessions.filter(s => !previous.sessions.some(p => p.id === s.id))] } : next) }
    catch (error) { if (!abort.signal.aborted) failure(error) } finally { if (!abort.signal.aborted) setBusy(false) }
  }, [api, userId, dataGeneration, failure])
  useEffect(() => {
    const abort = new AbortController(); flight.current?.abort(); flight.current = abort
    void api.closed({ userId, dataGeneration }, null, abort.signal).then(next => { if (!abort.signal.aborted) { setPage(next); setIssue(null) } })
      .catch(error => { if (!abort.signal.aborted) failure(error) }).finally(() => { if (!abort.signal.aborted) setBusy(false) })
    return () => abort.abort()
  }, [api, userId, dataGeneration, refreshKey, failure])
  return <section className="card stack" aria-label="종료 운동 이력"><div className="section-heading"><h2 id="workout-history-title">종료 운동 이력</h2><RefreshButton loading={busy} onRefresh={() => void load()} /></div>
    {issue && <p className="notice" role="alert">{issue}</p>}{busy && <p role="status">이력을 확인 중입니다.</p>}
    {page?.sessions.length === 0 && <p>종료한 운동이 없습니다.</p>}
    {page?.sessions.map(s => <button className="outline full" key={s.id} disabled={busy} onClick={() => onOpen(s.id)}>{s.routineName} · {s.workoutDate} · {s.deletedAt ? '삭제된 운동' : s.status === 'FINISHED' ? '명시 종료 ' + time(s.endedAt) : '서버 자동 종료 ' + time(s.closedAt)}</button>)}
    {page?.next && <Button disabled={busy} onClick={() => void load(page.next)}>이전 운동 더 보기</Button>}
  </section>
}
type ClosedPersistence = { store: ConstructorParameters<typeof ClosedWorkoutController>[1]; acquire: ConstructorParameters<typeof ClosedWorkoutController>[6] }

export function ClosedWorkout({ api, scope, recordId, session, cache, authorized, onServer, onRoutineApproved, onInvalid, manufacturers = [], definitions = [], onBack, backLabel, accountReady, summary = false, onSettled, persistence }: { summary?: boolean; onSettled?: () => void; api: WorkoutApi; scope: Scope; recordId: string; session: Session | null; cache: Map<string, ClosedDisplay>; manufacturers?: Manufacturer[]; definitions?: StandardExercise[]; onBack?: () => void; backLabel?: string; accountReady: boolean; authorized: () => boolean; onServer: (server: Session, changed: boolean) => void; onRoutineApproved: (scope: Scope, routineId: string, version: string) => void; onInvalid?: (error: unknown) => void; persistence?: ClosedPersistence }) {
  const latest = useRef({ session, authorized, onServer, onInvalid, accountReady, onSettled })
  useLayoutEffect(() => { latest.current = { session, authorized, onServer, onInvalid, accountReady, onSettled } }, [session, authorized, onServer, onInvalid, accountReady, onSettled])
  const [view, setView] = useState<{ controller: ClosedWorkoutController; state: ClosedState } | null>(null)
  const [reviewVersion, setReviewVersion] = useState<string | null>(null)
  const [presented, setPresented] = useState(false)
  const [retry, setRetry] = useState(0)
  const ready = accountReady && view && !view.state.busy && (view.state.server ? reviewVersion === view.state.server.version : !!view.state.issue)
  const showRecord = !!view?.state.server && (ready || presented)
  const [lastIssue, setLastIssue] = useState<string | null>(null)
  const issue = view?.state.busy ? lastIssue : view?.state.issue ?? lastIssue
  const showSummaryWait = useDelayedPending(summary && !showRecord && !issue)
  if (showRecord && !presented) setPresented(true)
  useLayoutEffect(() => { if (ready && latest.current.authorized()) latest.current.onSettled?.() }, [ready])
  useLayoutEffect(() => {
    if (!accountReady) return
    const store = persistence ? null : new WorkoutStore()
    let lastServer = cache.get(recordId)?.server ?? latest.current.session
    const c = new ClosedWorkoutController(api, persistence?.store ?? store!, scope, recordId, () => latest.current.authorized(),
      server => {
        latest.current.onServer(server, !!lastServer && lastServer.version !== server.version)
        lastServer = server
      }, persistence?.acquire, error => {
        cache.delete(recordId)
        latest.current.onInvalid?.(error)
      }, cache.get(recordId), false)
    const update = () => {
      const state = c.getSnapshot()
      if (!state.busy) setLastIssue(state.issue)
      setView({ controller: c, state })
    }
    const unsubscribe = c.subscribe(() => {
      const state = c.getSnapshot()
      if (!state.busy && !state.issue && state.server && state.changes) {
        const { server, assessment, changes } = state
        cache.delete(recordId)
        cache.set(recordId, { server, assessment, changes })
        if (cache.size > 12) cache.delete(cache.keys().next().value!)
      }
      update()
    })
    if (cache.has(recordId)) update()
    let cancelled = false
    queueMicrotask(() => { if (latest.current.accountReady && !cancelled) { update(); void c.open(latest.current.session ?? undefined) } })
    return () => { cancelled = true; unsubscribe(); c.stop(); void store?.close() }
  }, [api, accountReady, cache, scope, recordId, retry, persistence, summary])
  return <>
    {!showRecord && <>
      <RecordSubpageHeader title={summary ? '운동 기록 요약' : '운동 기록 상세'} onBack={onBack} backLabel={backLabel} />
      {issue ? <ContentError title={summary ? '운동 요약을 불러오지 못했어요.' : '운동 기록을 불러오지 못했어요.'}
        description={summary && session?.status === 'FINISHED' ? '운동을 종료했고 기록은 저장됐어요.' : undefined}
        action={<RefreshButton loading={!!view?.state.busy} failure={issue} onRefresh={() => setRetry(value => value + 1)} />} />
        : summary ? showSummaryWait && <StatusNotice>운동 기록 요약을 불러오고 있습니다.</StatusNotice>
          : <LoadingSkeleton layout="detail" label="운동 기록을 확인하는 중입니다." />}
    </>}
    {view?.state.server && <div hidden={!showRecord}>
      <ClosedWorkoutView {...view} state={accountReady ? view.state : { ...view.state, writable: false }} accountReady={accountReady} manufacturers={manufacturers} definitions={definitions} onBack={onBack} backLabel={backLabel} summary={summary} renderReview={correcting => <SavedWeightReview api={api} session={view.state.server!} readOnly={!summary} disabled={correcting||!accountReady||view.state.busy||!view.state.writable||!!view.state.pending&&view.state.pending.status==='PENDING'} authorized={authorized} onChanged={view.controller.refresh} onRoutineApproved={onRoutineApproved} onReadSettled={setReviewVersion}/>} />
    </div>}
  </>
}
export function ClosedWorkoutView({ state, controller, accountReady = true, manufacturers = [], definitions = [], onBack = () => {}, backLabel, summary = false, reviewContent, renderReview, takeInitialScroll }: { reviewContent?:ReactNode; renderReview?: (correcting: boolean) => ReactNode; summary?: boolean; takeInitialScroll?: () => boolean; state: ClosedState; controller: ClosedWorkoutController; accountReady?: boolean; manufacturers?: Manufacturer[]; definitions?: StandardExercise[]; onBack?: () => void; backLabel?: string }) {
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
  const disabled = state.busy || !state.writable || !!server?.deletedAt || !!state.changesIssue || pending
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
    title: '저장하지 않은 변경사항이 있습니다.', description: <p>변경사항을 저장하지 않고 정정 모드를 종료할까요?</p>,
    confirmLabel: '변경사항 폐기', cancelLabel: '계속 편집', duringTraversal,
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
  const toast = <Toast toast={feedback.toast} onDismiss={feedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  if (!server) return <ContentError title="운동 기록을 불러오지 못했어요." action={<RefreshButton loading={state.busy} failure={state.issue} onRefresh={() => void controller.refresh()} />} />
  const finishCopies = state.copies.filter(copy => copy.finish?.request && !copy.finish.ack)
  const canConfirmFinish = (copy: LocalWorkout) => accountReady && server.status === 'FINISHED' &&
    copy.writerEpoch === server.writerEpoch && copy.editorDeviceId === server.editorDeviceId
  const name = (id: string) => recordName(server,id,definitions)
  const records = new Map([...(baseline ?? server).snapshot.state.performedSets, ...(baseline ?? server).snapshot.state.cardioResults].map(record => [record.id, record]))
  const history = recordChangeGroups(state.changes?.events ?? [])
  const pendingActions = pending && !dialog && <Card className={detailStyles.recordPending}><StatusNotice>변경 결과를 아직 확인하지 못했어요.</StatusNotice>
    <Button disabled={!state.writable || !!server.deletedAt} pending={state.busy} onClick={() => void controller.retry()}>저장 결과 확인</Button>
    <Button variant="quiet" disabled={!state.writable || !state.changes} pending={state.busy} onClick={() => void confirm({
      title: '현재 기록을 확인했나요?', description: <p>현재 기록과 변경 이력을 검토 완료로 표시해요.<br />추가 변경은 다시 선택해 주세요.</p>,
      confirmLabel: '검토 완료', onConfirm: () => controller.reviewed(),
    })}>현재 기록 확인 완료</Button>
  </Card>
  const status = <>
    {server.status==='AUTO_CLOSED' && <StatusNotice>연결 종료로 기록이 자동 마감되었습니다. 실제 종료 시각은 기록되지 않았습니다.</StatusNotice>}
    {server.deletedAt && <StatusNotice>삭제된 운동입니다. 기록을 변경할 수 없습니다.</StatusNotice>}
    {!state.writable && <StatusNotice>읽기 전용</StatusNotice>}
    {!state.writable && !server.deletedAt && accountReady && !finishCopies.some(canConfirmFinish) &&
      <RefreshButton loading={state.busy} onRefresh={() => void controller.refresh()} />}
    {pendingActions}
    {!server.deletedAt && finishCopies.map((copy, i) => <Button key={i} pending={state.busy} disabled={!canConfirmFinish(copy)}
      onClick={() => void controller.confirmFinish(copy)}>종료 결과 확인</Button>)}
  </>
  const menu = <ActionMenu label="운동 기록 메뉴" className={styles.recordMenu} icon="⋮" actions={[
    { label: '기록 정정', disabled: disabled || correcting, run: () => setBaseline(server) },
    ...(!summary ? [{ label: '기록 전체 삭제', danger: true, disabled: disabled || correcting, run: (event: Parameters<typeof deleteCloseGuard.arm>[0]) => { deleteCloseGuard.arm(event); setDialog(true) } }] : []),
  ]} />
  const dialogs = <>
    {confirmation}
    {dialog && <DeleteDialog server={server} controller={controller} busy={state.busy} issue={state.issue} resultPending={state.pending?.status === 'PENDING'} closePointerGuard={deleteCloseGuard} onClose={()=>setDialog(false)}/>}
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
    const draft = open ? drafts.get(id) ?? newCorrection(baseline, record) : null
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
  const data = summaryData(batch?.display ?? server, summary ? state.assessment : null, definitions,
    state.copies.some(c => c.originalCombinationChanged === true))
  const preview = batch ? summaryData(batch.preview, null, definitions) : null
  const footer = correcting && <div className={detailStyles.batchActions}>
    {stale && !pending && <StatusNotice error>서버 기록이 변경됐어요. 초안을 확인한 뒤 정정 모드를 종료하고 최신 기록에서 다시 열어 주세요.</StatusNotice>}
    {batch?.errors.size ? <StatusNotice error>입력값을 확인해 주세요.</StatusNotice> : null}
    {saveFailed && !pending && !stale && <StatusNotice error>{state.issue ?? '변경을 저장하지 못했어요.'}</StatusNotice>}
    <Button variant="primary" className={detailStyles.saveBatch} disabled={disabled || stale || !batch?.changed || !!batch.errors.size}
      pending={state.busy} onClick={() => void submit()}>변경사항 저장</Button>
    <Button variant="secondary" disabled={state.busy} onClick={async () => {
      if (await canDiscard()) closeMode()
    }}>정정 모드 종료</Button>
  </div>
  return <><WorkoutSummary reviewContent={renderReview ? renderReview(correcting) : reviewContent} {...data}
    recordFacts={preview?.recordFacts ?? data.recordFacts} achievementReasons={preview?.achievementReasons ?? data.achievementReasons} manufacturers={manufacturers}
    onBack={async () => { if (!correcting || await canDiscard()) { closeMode(); onBack() } }} backLabel={backLabel}
    detail={!summary} takeInitialScroll={takeInitialScroll} recordMenu={menu} recordFooter={footer}
    recordChanges={{ exists: history.length > 0, preview: dirty, deleted, corrected: correctedRecordFields(baseline ?? server, state.changes?.events ?? [], batch?.display ?? server), controls }}>
    {(!summary || correcting) && <RecordChangeHistory groups={history} timeZone={server.startedTimeZone} name={name}/>}
    {state.changesIssue && <ContentError title="기록 변경 이력을 불러오지 못했어요."
      action={<RefreshButton loading={state.busy} failure={state.changesIssue} onRefresh={() => void controller.refresh()}/>}/>}
    {status}
    {!summary && [...new Set(server.snapshot.approvalResults.filter(r=>r.status==='PENDING').map(r=>r.sessionExerciseId))].map(id =>
      <ClosedApproval key={id} server={server} id={id} controller={controller} disabled={disabled || correcting}/>)}
  </WorkoutSummary>{accountReady&&dialogs}{accountReady&&toast}</>
}
function DeleteDialog({ server, controller, busy, issue, resultPending, onClose, closePointerGuard }: { server: Session; controller: ClosedWorkoutController; busy: boolean; issue: string | null; resultPending: boolean; onClose: () => void; closePointerGuard: RepeatPointerGuard }) {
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
        <Button variant="destructive" loading={busy} disabled={resultPending && !busy} onClick={async () => { if (await controller.delete(version)) onClose(); else setFailed(true) }}>삭제</Button>
      </div>
    </div>
  </Dialog>
}
function ClosedApproval({ server, id, controller, disabled }: { server: Session; id: string; controller: ClosedWorkoutController; disabled: boolean }) {
  const [weight, setWeight] = useState('')
  const loadType = server.initialPlan.weightExercises.find(exercise => exercise.sessionExerciseId === id)?.loadType ?? null
  const [confirm, confirmation] = useConfirmation()
  const decide = (keep: boolean) => void confirm({
    title: keep ? '현재 루틴 중량을 유지할까요?' : '새 중량을 승인할까요?',
    description: <p>{keep ? '남은 승인 요청은 적용하지 않아요.' : <>{weight} kg을 지금부터 적용해요.<br />과거 수행은 유지돼요.</>}</p>,
    confirmLabel: keep ? '현재 중량 유지' : '중량 승인',
    onConfirm: async () => { await controller.resolve(id, keep ? 'KEEP_CURRENT' : 'REAPPROVE', keep ? '' : weight, server.version) },
  })
  return <Card className={`${styles.approvalConfirmation} stack`}><h3>승인 확인 필요</h3><p>수행은 보존되었습니다. 지금 해결해도 과거 수행의 승인 문맥과 최초 평가는 바뀌지 않습니다.</p>
    <Button disabled={disabled} onClick={() => decide(true)}>종료 후 현재 중량 유지</Button>
    <WeightWheelField label="지금 재승인할 중량" value={weight} disabled={disabled} onChange={setWeight} loadType={loadType} />
    <Button disabled={disabled} onClick={() => decide(false)}>종료 후 명시 재승인</Button>{confirmation}
  </Card>
}
