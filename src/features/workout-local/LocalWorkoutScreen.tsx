import { AuthContext } from '../auth/context.ts'
import { ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { NoticeButton } from '../../components/common-ui/NoticeButton.tsx'
import { useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { StatusNotice } from '../../components/ui.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { WorkoutStore } from '../workout-online/storage.ts'
import { pwaSnapshot } from '../../pwa/registration.ts'
import type { CardioActivity, Manufacturer, StandardExercise, Session, WorkoutSettingsResponse } from '../workout-online/types.ts'
import type { EditorState } from './controller.ts'
import { LocalWorkoutController } from './controller.ts'
import type { ExitGuardRegistration, LocalWorkout } from './types.ts'
import { localKey } from './types.ts'
import type { SyncOptions } from './sync.ts'
import { LocalWorkoutView } from './LocalWorkoutFlow.tsx'
import { ApprovalControls } from './ApprovalControls.tsx'
import { SaveNote } from '../workout-flow/SaveStatus.tsx'
import { saveMessage } from './save-status.ts'
import type { WorkoutApi } from '../workout-online/api.ts'
import { useWeightGuide } from '../settings/convenience.ts'
import { useProgressAssessment } from './useProgressAssessment.ts'
import { useWorkoutBenchmarks } from './useWorkoutBenchmarks.ts'
import { cardioLookup, weightLookup } from './flow-data.ts'
import type { RecentCardio, WeightLookup } from '../workout-online/recent-performance.ts'
import { useRecentCardio, useRecentPerformance } from '../workout-online/useRecentPerformance.ts'
export { LocalWorkoutView } from './LocalWorkoutFlow.tsx'

export function LocalWorkoutScreen({ server, settings, definitions, manufacturers = [], activities = [], authorized, localOnly = false, onExitGuard, sync, authenticated = false, onReady, onOpened, onWorkoutChange, visible = true, timingVisible = visible, preparingSummary = false, onHome, onSettings, openingSettings, backLabel, assessmentApi, recentApi, recordsRevision = 0, progressSaves = 0, navigationIssue, permissionIssue, accountIssue, onReconnect, onRecheckSession, recheckBeforeOpen, editor, onController }: {
  server: Session; settings?: WorkoutSettingsResponse; definitions: StandardExercise[]; manufacturers?: Manufacturer[]; activities?: CardioActivity[]
  authorized: () => boolean; localOnly?: boolean; onExitGuard?: ExitGuardRegistration; sync?: SyncOptions; authenticated?: boolean
  onReady?: (workout: LocalWorkout) => void; onWorkoutChange?: (workout: LocalWorkout) => void
  onOpened?: (session: Session) => void; preparingSummary?: boolean
  visible?: boolean; timingVisible?: boolean; onHome?: () => void; onSettings?: () => void; openingSettings?: boolean; backLabel?: string
  assessmentApi?: Pick<WorkoutApi, 'progressAssessment' | 'benchmarks'>; recordsRevision?: number; progressSaves?: number
  recentApi?: Pick<WorkoutApi, 'recentPerformance' | 'recentCardio'>
  navigationIssue?: string; permissionIssue?: string; accountIssue?: string; onReconnect?: () => void; onRecheckSession?: () => void
  recheckBeforeOpen?: () => Promise<Session | null>
  editor?: LocalWorkoutController
  onController?: (controller: LocalWorkoutController | null) => void
}) {
  const demo = useContext(AuthContext)?.state
  const demoDeadline = demo?.publicDemoDeviceId ? demo.demoAbsoluteDeadline : undefined
  const [demoNow, setDemoNow] = useState(Date.now)
  useEffect(() => {
    if (!demoDeadline) return
    const update = () => setDemoNow(Date.now())
    const timer = setTimeout(update, Math.max(0, demoDeadline - 300_000 - Date.now()))
    document.addEventListener('visibilitychange', update)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', update) }
  }, [demoDeadline])
  const [initial] = useState(() => ({ server, onReady }))
  const opened = useRef(false)
  const [checking, setChecking] = useState(false)
  const [checkFailure, setCheckFailure] = useState<'read' | 'changed' | null>(null)
  const [retryFailure, setRetryFailure] = useState<EditorState['openFailure']>()
  const retrying = useRef(false)
  const mounted = useRef(false)
  const [{ controller, store }] = useState(() => {
    if (editor) return { controller: editor, store: null }
    const store = new WorkoutStore()
    return { controller: new LocalWorkoutController(store, authorized, undefined, sync), store }
  })
  useLayoutEffect(() => { onController?.(controller); return () => onController?.(null) }, [controller, onController])
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot)
  const workout = state.workout
  const deload = workout?.initialPlan.routineId === null
  const [weightGuide] = useWeightGuide(workout?.userId ?? null)
  // Both reads only feed the advice shown during the workout.
  const adviceApi = authenticated && !deload && weightGuide ? assessmentApi : undefined
  const progress = useProgressAssessment(workout, adviceApi)
  const recovery = useReadRecoveryToast(visible && workout && authenticated && !deload ? JSON.stringify([localKey(workout), workout.localRevision]) : null,
    progress.pending ? 'pending' : progress.failed ? 'failed' : progress.value ? 'ready' : 'pending')
  const benchmarks = useWorkoutBenchmarks(workout, adviceApi, recordsRevision)
  const equipmentApi = authenticated && state.writable && authorized() && !preparingSummary && !workout?.finish ? recentApi : undefined
  const lookupApi = deload ? undefined : equipmentApi
  const editorKey = workout ? JSON.stringify(localKey(workout)) : undefined
  const currentWeightLookups = new Map<string, WeightLookup>()
  for (const plan of workout?.snapshot.appliedPlan.weightExercises ?? []) {
    const lookup = workout && weightLookup(workout, plan.sessionExerciseId)
    if (lookup) currentWeightLookups.set(plan.sessionExerciseId, lookup)
  }
  const [weightRead, setWeightRead] = useState<{
    editorKey?: string; current: Map<string, WeightLookup>; skip: Set<string>
  }>({ current: new Map(), skip: new Set() })
  let skipWeightLookup = weightRead.skip
  if (weightRead.editorKey !== editorKey || weightRead.current.size !== currentWeightLookups.size
    || [...currentWeightLookups].some(([id, item]) => item.key !== weightRead.current.get(id)?.key)) {
    skipWeightLookup = new Set()
    if (weightRead.editorKey === editorKey) {
      for (const [id, item] of currentWeightLookups) {
        const previous = weightRead.current.get(id)
        if (previous && (previous.loadType !== item.loadType || previous.key === item.key && weightRead.skip.has(id))) {
          skipWeightLookup.add(id)
        }
      }
    }
    // A load change uses the working weight. It also leaves the old repetition reference ineligible.
    setWeightRead({ editorKey, current: currentWeightLookups, skip: skipWeightLookup })
  }
  const weightItems = [...currentWeightLookups].filter(([id]) => !skipWeightLookup.has(id)).map(([, lookup]) => lookup)
  const cardioItems = deload ? [] : workout?.snapshot.appliedPlan.cardioActivities.flatMap(plan => {
    const lookup = cardioLookup(plan)
    return lookup ? [lookup] : []
  }) ?? []
  const suggestions = useRecentPerformance(lookupApi, workout, weightItems, recordsRevision, sync?.onInvalid, editorKey,
    { independentBatches: true, keepLookupOnRemoval: true, retryRevision: progressSaves })
  const cardioSuggestions = useRecentCardio(lookupApi, workout, cardioItems, recordsRevision, sync?.onInvalid, editorKey, progressSaves)
  const [review, setReview] = useState<{ editorKey: string | undefined; id: string; reference?: RecentCardio['previous'] }>()
  const id = workout?.currentExerciseId
  let currentReview = review
  if (id && lookupApi && workout?.timers[id]?.reviewing && !workout.snapshot.cardioResults.some(result => result.sessionActivityId === id)) {
    const suggestion = cardioSuggestions.get(id)
    // Keep the candidates shown when the review opened, even if a background refresh finishes later.
    if (review?.id !== id || review.editorKey !== editorKey) currentReview = { editorKey, id, reference: suggestion?.value?.previous }
    else if (review.reference != null && suggestion?.status === 'failed' && !suggestion.value) currentReview = { editorKey, id }
  } else currentReview = undefined
  if (review !== currentReview) setReview(currentReview)
  const opening = state.loading || checking
  const openFailure = checking ? retryFailure ?? state.openFailure : state.openFailure
  const showOpening = visible && !openFailure && !preparingSummary
  useEffect(() => {
    if (!opened.current && !state.loading && !controller.isStopped()) {
      opened.current = true
      onOpened?.(initial.server)
    }
  }, [controller, initial, onOpened, state.loading])
  useLayoutEffect(() => {
    // The outgoing editor stays visible while the summary loads, but no longer needs its lock.
    if (preparingSummary) controller.stop()
  }, [controller, preparingSummary])
  useEffect(() => {
    let cancelled = false
    mounted.current = true
    const open = controller.open(initial.server)
    void open.then(() => {
      if (cancelled || controller.isStopped()) return
      const opened = controller.getSnapshot()
      if (opened.writable && opened.workout) initial.onReady?.(opened.workout)
    })
    return () => {
      cancelled = true
      mounted.current = false
      controller.stop()
      void Promise.all([open, controller.settled()]).then(() => { if (!mounted.current) return store?.close() })
    }
  }, [controller, store, initial])
  async function retryOpen() {
    if (retrying.current || controller.getSnapshot().loading) return
    retrying.current = true
    setRetryFailure(controller.getSnapshot().openFailure)
    setChecking(true)
    try {
      const latest = !localOnly && recheckBeforeOpen ? await recheckBeforeOpen() : server
      if (!mounted.current) return
      if (!latest) { setCheckFailure('read'); return }
      if (latest.status !== 'ACTIVE' || latest.deletedAt || latest.userId !== server.userId
        || latest.dataGeneration !== server.dataGeneration || latest.id !== server.id
        || latest.editorDeviceId !== server.editorDeviceId || latest.writerEpoch !== server.writerEpoch) {
        setCheckFailure('changed')
        return
      }
      await controller.open(latest)
      setCheckFailure(null)
      if (!mounted.current || controller.isStopped()) return
      const opened = controller.getSnapshot()
      if (opened.writable && opened.workout) onReady?.(opened.workout)
    } catch {
      if (mounted.current) setCheckFailure('read')
    } finally {
      retrying.current = false
      if (mounted.current) setChecking(false)
    }
  }
  async function retryFinish() {
    const before = controller.getSnapshot()
    if (retrying.current || before.loading || before.unsavedDrafts || before.syncStatus === 'SENDING') return
    if (!controller.canRetrySync()) {
      await retryOpen()
      await controller.syncSettled()
    } else {
      retrying.current = true
      try { await controller.retrySync() }
      finally { retrying.current = false }
    }
    const result = controller.getSnapshot()
    if (!mounted.current || controller.isStopped()) return
    return result.issue ?? result.syncIssue ?? (result.syncStatus === 'WAITING' ? '연결과 로그인 상태를 확인한 뒤 다시 시도해 주세요.' : undefined)
  }
  useEffect(() => {
    const retry = (restored: boolean) => {
      const update = pwaSnapshot()
      if (authenticated && !(update.kind === 'required' && update.applying)) void controller.resumeSync(restored)
    }
    const online = () => retry(false)
    const visibleAgain = () => { if (document.visibilityState === 'visible') retry(false) }
    window.addEventListener('online', online)
    document.addEventListener('visibilitychange', visibleAgain)
    retry(true)
    return () => { window.removeEventListener('online', online); document.removeEventListener('visibilitychange', visibleAgain) }
  }, [controller, authenticated])
  useEffect(() => { onExitGuard?.(controller.flushDrafts); return () => onExitGuard?.(null) }, [controller, onExitGuard])
  useEffect(() => {
    const onUnload = (event: BeforeUnloadEvent) => { if (state.pending || state.unsavedDrafts) event.preventDefault() }
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [state.pending, state.unsavedDrafts])
  useEffect(() => { if (state.workout) onWorkoutChange?.(state.workout) }, [state.workout, onWorkoutChange])
  if (!state.workout) return <section hidden={!visible} className="stack" aria-label="실제 운동 로컬 기록">
    {!preparingSummary && <RecordSubpageHeader title="운동 진행" onBack={onHome} backLabel={backLabel ?? '홈으로'} backDisabled={opening} />}
    {showOpening && <LoadingSkeleton layout="workout" label="이 기기의 운동을 확인하고 있어요." />}
    {!preparingSummary && openFailure && <ReadError layout="page" title="운동을 불러오지 못했어요"
      action={<RefreshButton appearance="retry" loading={opening} onRefresh={() => void retryOpen()} />}>
      {openFailure.preserved && <p className="muted small">운동 기록은 그대로 있어요.</p>}
      {checkFailure ? <p className="muted small">{checkFailure === 'read' ? '인터넷 연결을 확인해 주세요.' : '운동 상태가 바뀌었어요. 이전 화면에서 확인해 주세요.'}</p>
        : openFailure.kind === 'lock' && <p className="muted small">다른 탭에서 운동을 편집 중인지 확인해 주세요.</p>}
    </ReadError>}
    {permissionIssue && <StatusNotice>{permissionIssue}</StatusNotice>}
    {localOnly && onReconnect && <NoticeButton icon centered onClick={onReconnect}>로그인 상태 확인</NoticeButton>}
  </section>
  const retryLocal = !state.writable && !state.unsavedDrafts && !state.pending
  // A saved FINISH can reach the editor before the workspace commits the summary handoff.
  const confirmingFinish = !!state.workout.finish && (state.syncStatus === 'SENDING' ||
    authenticated && state.writable && state.syncStatus === undefined ||
    // SAVED still describes the previous save until the FINISH request starts.
    authenticated && state.syncStatus === 'SAVED' && (!state.writable || !state.workout.finish.ack))
  const onReopenLocal = retryLocal ? () => void retryOpen() : undefined
  const statusMessage = demoDeadline && demoNow >= demoDeadline - 300_000
    ? '데모 이용 시간이 5분 이내에 종료돼요.' : undefined
  const notices = [
    !state.writable && !state.issue && !state.syncIssue && state.syncStatus !== 'OTHER' && !preparingSummary && !confirmingFinish
      && <SaveNote key="access" title="지금은 보기만 할 수 있어요" reason="운동 정보를 다시 확인해 주세요." />,
    permissionIssue && <SaveNote key="permission" {...saveMessage(permissionIssue)} />,
    progress.failed && <div key="assessment"><SaveNote title="중량 변경 안내를 불러오지 못했어요" reason="운동 기록은 그대로예요." />
      <RefreshButton loading={progress.pending} failure="중량 변경 안내를 불러오지 못했어요." onRefresh={() => recovery.retry(progress.retry)} /></div>,
    !!(sync || editor) && (state.workout.approvalResults.some(r => r.status === 'PENDING') || !!state.workout.pendingResolution)
      && <ApprovalControls key="approval" state={state} controller={controller} />,
  ].filter(Boolean)
  return <LocalWorkoutView settings={settings} state={state} controller={controller}
    definitions={definitions} manufacturers={manufacturers} activities={activities}
    equipmentApi={equipmentApi} onInvalidEquipment={sync?.onInvalid}
    benchmarks={benchmarks} suggestions={suggestions} cardioSuggestions={cardioSuggestions} currentCardioReference={currentReview}
    visible={visible} timingVisible={timingVisible} onHome={onHome} onSettings={onSettings} openingSettings={openingSettings} backLabel={backLabel} statusMessage={statusMessage} notices={notices} progressAssessment={progress.value}
    progressAssessmentPending={progress.pending} readRecovery={recovery}
    preparingSummary={preparingSummary} confirmingFinish={confirmingFinish} navigationIssue={navigationIssue}
    recheckIssue={checkFailure === 'read' ? '현재 운동 상태를 확인하지 못했어요. 연결을 확인해 주세요.' : checkFailure === 'changed'
      ? '운동 상태가 바뀌었어요. 현재 서버 기록을 확인해 주세요.' : undefined}
    localOnly={localOnly} accountIssue={accountIssue} onReconnect={onReconnect} onRecheckSession={retryLocal ? undefined : onRecheckSession}
    onReopenLocal={onReopenLocal} retryFinish={retryFinish} reopeningLocal={opening} />
}
