import { ManufacturerSettings } from '../settings/ManufacturerSettings.tsx'
import { ManufacturerPreferencesContext, OpenManufacturerSettingsContext } from './manufacturer-preferences.ts'
import type { WorkoutSettingsResponse } from './types.ts'
import { retiredWorkoutScope, workoutGenerationEvent } from './workout-generation.ts'
import { workoutGenerationCleanup } from './workout-generation-cleanup.ts'
import { adoptRestoredServer } from './restored-server.ts'
import { RestoredServer } from './RestoredServer.tsx'
import { KeptWorkouts } from './KeptWorkouts.tsx'
import { RoutineExportSettings, RoutineImportSettings } from '../settings/RoutineFileSettings.tsx'
import type { RoutineFileMode } from '../settings/RoutineFileSettings.tsx'
import { usePageRead } from '../../app/usePageRead.ts'
import { useDetailReturn } from '../history/useRecordDetailHistory.ts'
import ui from '../../components/ui.module.css'
import {SearchExerciseDetails} from '../../components/SearchExerciseDetails.tsx'
import { CombinationMemoProvider } from './CombinationMemo.tsx'
import { CombinationMemoSession } from './combination-memo-session.ts'
import { CombinationMemoStore } from './combination-memo-storage.ts'
import { memoryMemoStore } from '../demo/demo-memos.ts'
import { DemoReadOnlyNotice } from '../demo/DemoReadOnlyNotice.tsx'
import { DemoWorkoutScreen } from '../demo/DemoWorkoutScreen.tsx'
import { demoTimePassed, useDemoTimeLimit } from '../demo/useDemoTimeLimit.ts'
import { useDemoWorkout } from '../demo/useDemoWorkout.tsx'
import { activeCardio, dateInZone, dayOfWeek, weekDates } from '../home/model.ts'
import type { LiveSchedule } from '../statistics/weekly-schedule.ts'
import { scheduleVersionReady } from '../statistics/weekly-schedule.ts'
import { PresetAssignmentEditor } from '../statistics/WeeklySchedulePanel.tsx'
import { PresetHeader, PresetLoadingHeader, PresetLoadingNavigation, PresetMembership, PresetNavigation, RoutineCreatedDialog } from './PresetControls.tsx'
import type { RoutineAssignmentOffer } from './PresetControls.tsx'
import { PresetOrderEditor } from './PresetOrderEditor.tsx'
import { normalizePresetName, presetNameLimit, swapWeekAssignments, validPresetName } from './preset-schedule.ts'
import { useTrainingSchedule } from './useTrainingSchedule.ts'
import type { TrainingSchedule } from './useTrainingSchedule.ts'
import { Dialog } from '../../components/Dialog.tsx'
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode, Ref } from 'react'
import { useAuth } from '../auth/context.ts'
import { PublicCatalog } from './PublicCatalog.tsx'
import { WorkoutApi, WorkoutApiError } from './api.ts'
import { WorkoutOnlineController } from './controller.ts'
import { WorkoutStore } from './storage.ts'
import type { KeptWorkout } from './storage.ts'
import type { OnlineState } from './controller.ts'
import type { CardioActivity, CatalogExercise, CreateRoutine, Routine, Scope, Session, StandardExercise } from './types.ts'
import { WorkoutHandoff } from './WorkoutHandoff.tsx'
import { HandoffRoutine } from './HandoffRoutine.tsx'
import { RoutineCards } from './RoutineCards.tsx'
import { RoutineDetail } from './RoutineDetail.tsx'
import detailStyles from './RoutineDetail.module.css'
import { RoutineForm } from './RoutineForm.tsx'
import { copyRequest, copyRoutine } from './routine-copy.ts'
import type { PlacedCopy, RoutineCopy } from './routine-copy.ts'
import { newId } from '../../id.ts'
import { LocalWorkoutScreen } from '../workout-local/LocalWorkoutScreen.tsx'
import { useWorkoutMotion } from '../workout-flow/workoutMotion.ts'
import { protectWorkoutLogout } from './logout-protection.ts'
import type { LogoutMode } from './logout-protection.ts'
import type { LocalWorkoutController } from '../workout-local/controller.ts'
import { hasPendingWorkoutSave } from '../workout-local/save-status.ts'
import type { ExitGuardRegistration } from '../workout-local/types.ts'
import type { UpdateBlock, UpdateRecovery } from '../../pwa/registration.ts'
import { pwaSnapshot, rememberWorkoutUpdateResume, takeWorkoutUpdateResume } from '../../pwa/registration.ts'
import { closedWriteFact } from './closed-model.ts'
import './online.css'
import { ClosedWorkout } from './ClosedWorkout.tsx'
import { matchesRecordCache, type ClosedDisplay } from './closed-controller.ts'
import { navigateBack, observeNavigation, useScreenHistory } from '../../app/navigation.ts'
import { useRecordDetailHistory } from '../history/useRecordDetailHistory.ts'
import { WeeklyMusclePlan } from '../statistics/MuscleAnalysis.tsx'
import { offlineAccess } from '../workout-local/offline.ts'
import type { LocalWorkout } from '../workout-local/types.ts'
import { StatisticsApi } from '../statistics/api.ts'
import { StatisticsPanel } from '../statistics/StatisticsPanel.tsx'
import type { RecordScreen } from '../statistics/StatisticsPanel.tsx'
import type { AppTab, DisplayTheme } from '../../app/types.ts'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { readDeadlineMs, readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { NoticeButton } from '../../components/common-ui/NoticeButton.tsx'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { HomePanel, HomeStartup } from '../home/HomePanel.tsx'
import { HomeTrainingHeader } from '../home/HomeTrainingHeader.tsx'
import { useDeloadControls, usePeriodDay } from '../deload/useDeloadControls.ts'
import { DeloadDetail } from '../deload/DeloadDetail.tsx'
import { DeloadAnalysisSettings } from '../deload/DeloadAnalysisSettings.tsx'
import { DeloadReadOnlyNotice } from '../deload/DeloadReadOnlyNotice.tsx'
import { DeloadPeriodPane } from '../deload/DeloadPeriodPane.tsx'
import type { DeloadPlanRoute } from '../deload/DeloadPeriodPane.tsx'
import { DeloadEndRetry, DeloadReminder, DeloadStartRetry } from '../deload/DeloadLifecycle.tsx'
import { useDeloadRecords } from '../deload/useDeloadRecords.ts'
import { deloadBands, deloadRecordRow } from '../deload/presentation.ts'
import type { SavedPlan } from '../deload/api.ts'
import type { DeloadStartPlan } from './controller.ts'
import { useGuides } from '../guides/useGuides.tsx'
import type { GuideControls } from '../guides/useGuides.tsx'
import { useStartupReveal } from '../../app/useStartupReveal.ts'
import { activeWorkoutProgress } from '../home/active-workout.ts'
import { AccountRestAlertSettings } from '../settings/AccountRestAlertSettings.tsx'
import { RestSettings } from '../settings/RestSettings.tsx'
import type { RestExitGuard } from '../settings/RestSettings.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { ReadOnlyDetailContext } from '../../components/detail-view-mode.ts'
import { useDelayedPending } from '../../components/useDelayedPending.ts'
import { useRoutineEditorRoutes } from './useRoutineEditorRoutes.ts'
import { usePresetMotion } from './usePresetMotion.ts'

export const workoutNavigationFailure = '입력한 내용을 저장하지 못해 화면을 옮기지 않았어요. 입력한 내용은 그대로 있어요.'
export const workoutPermissionFailure = '연결이 끊긴 상태에서 앱을 다시 열면 운동을 이어가지 못할 수 있어요. 기록은 그대로 있어요. 브라우저의 데이터 저장 설정을 확인해 주세요.'

type RoutineEditorState = { routine: Routine | null; readOnly: boolean; memosPrepared?: boolean; copy?: RoutineCopy }
type CopyRequest = { source: string; version: string; body: CreateRoutine; omitted: number }
type ScheduleEditorState = { type: 'assign'; id: string; base: LiveSchedule; priorityId?: string } | { type: 'order'; base: LiveSchedule }
type RenameDraft = { id: string; version: string; base: LiveSchedule; value: string; issue?: string }
const editorIdentity = (session: Session) => [session.userId, session.dataGeneration, session.id, session.editorDeviceId, session.writerEpoch].join(':')

type HomeRoutineActions = {
  detail: (id: string, trigger: HTMLButtonElement) => void
  create: (trigger: HTMLButtonElement) => void
  schedule: (trigger: HTMLButtonElement) => void
}

export function WorkspaceView({ state, controller, api, training, enabled, activities = [], activitiesPending = false, memoSession, routes, visible = true, offlineMemoEditor = false, publicDemo = false, deloadLocked = false, prepareScheduleSwap, fromHome = false, homeRoutineActionsRef, onHomeCreationDeferred, prepareHomeCreation, homeScheduleReturning, prepareHomeReturn, bulkMode }: {
  state: OnlineState; controller: WorkoutOnlineController; api: WorkoutApi; training: TrainingSchedule
  enabled: boolean; activities?: CardioActivity[]; activitiesPending?: boolean; memoSession?: CombinationMemoSession | null
  routes: ReturnType<typeof useRoutineEditorRoutes>; visible?: boolean; offlineMemoEditor?: boolean; publicDemo?: boolean; deloadLocked?: boolean
  prepareScheduleSwap?: (scope: Scope) => Promise<boolean>
  fromHome?: boolean
  homeRoutineActionsRef?: Ref<HomeRoutineActions>
  onHomeCreationDeferred?: (scope: Scope, id: string) => void
  prepareHomeCreation?: (scope: Scope, id: string, signal: AbortSignal) => Promise<boolean>
  homeScheduleReturning?: boolean
  prepareHomeReturn?: (schedule: LiveSchedule) => Promise<boolean>
  bulkMode?: { active: boolean; enter: () => void; exit: () => void }
}) {
  const { schedule, protection } = training
  const [requestedPlan, setRequestedPlan] = useState<string | null>(null)
  const [planPreset, setPlanPreset] = useScreenHistory<string | null>('routine-plan:' + state.scope?.userId + ':' + state.scope?.dataGeneration, null)
  const [editorData, setEditorData] = useState<RoutineEditorState | null>(null)
  const { editorKey, scheduleKey, editorRoute, setEditorRoute, scheduleRoute, setScheduleRoute, focused } = routes
  const [editorIssue, setEditorIssue] = useState<{ target: string; attempt: number; message: string; denied?: boolean } | null>(null)
  const [editorRetry, setEditorRetry] = useState(0)
  const [deletingRoutine, setDeletingRoutine] = useState<string | null>(null)
  const [copying, setCopying] = useState(false)
  const [copies, setCopies] = useState<{ presetId?: string; items: PlacedCopy[] } | null>(null)
  const unconfirmedCopy = useRef<CopyRequest | null>(null)
  const [confirm, confirmation] = useConfirmation()
  const feedback = useSuccessToast(visible ? 'routines' : null)
  const setEditor = (next: RoutineEditorState | null, fromDetail = false) => {
    if (next) feedback.clear()
    setEditorData(next)
    if (next) setEditorRoute({ id: next.routine?.id ?? 'new', readOnly: next.readOnly, fromDetail })
    else setEditorRoute(null, true)
  }
  const backFromEditor = () => { feedback.clear(); navigateBack(() => setEditor(null)) }
  const [scheduleData, setScheduleData] = useState<ScheduleEditorState | null>(null)
  const scheduleEditor = scheduleRoute && (scheduleData?.type === scheduleRoute.type &&
    (scheduleRoute.type === 'order' || scheduleData.type === 'assign' && scheduleData.id === scheduleRoute.id)
    ? scheduleData : schedule && (scheduleRoute.type === 'order' || schedule.presets.some(p => p.id === scheduleRoute.id))
      ? { ...scheduleRoute, base: schedule } : null)
  // A route restored by History needs the same fixed editing base as an editor opened from the list.
  if (scheduleEditor !== scheduleData) setScheduleData(scheduleEditor)
  const setScheduleEditor = (next: ScheduleEditorState, replace: boolean | 'dialog' = false) => {
    feedback.clear()
    setScheduleData(next)
    setScheduleRoute(next.type === 'assign' ? { type: next.type, id: next.id, priorityId: next.priorityId } : { type: next.type }, replace)
  }
  const closeScheduleEditor = () => {
    setScheduleData(null)
    setScheduleRoute(null, true)
  }
  const [viewedId, setViewedId] = useState<string | null>(null)
  const [created, setCreated] = useState<RoutineAssignmentOffer | null>(null)
  const [shownCreation, setShownCreation] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<{ id: string; base: LiveSchedule } | null>(null)
  const [renaming, setRenaming] = useState<RenameDraft | null>(null)
  const [previews, setPreviews] = useState(() => new Map<string, Routine>())
  const [openingRoutineId, setOpeningRoutineId] = useState<string | null>(null)
  const [preparedDetail, setPreparedDetail] = useState<{ scope: Scope; routine: Routine } | null>(null)
  const routineList = state.data?.routines
  const planRevision = routineList?.map(routine => routine.id + ':' + routine.version).join(',') ?? ''
  const cachedDetail = (id: string) => {
    const detail = state.selected?.id === id ? state.selected : previews.get(id)
    const listed = routineList?.find(routine => routine.id === id)
    return detail && detail.userId === state.scope?.userId && detail.dataGeneration === state.scope.dataGeneration
      && detail.version === listed?.version ? detail : undefined
  }
  const editorId = editorRoute?.id
  const readOnly = editorRoute?.readOnly ?? false
  const editorVersion = routineList?.find(routine => routine.id === editorId)?.version
  const cachedRoutine = editorId ? cachedDetail(editorId) : undefined
  const draft = editorData && editorId === (editorData.routine?.id ?? 'new') && editorData.readOnly === readOnly ? editorData : null
  const editingDraft = !!draft && !readOnly
  const editorTarget = JSON.stringify([editorId, editorVersion])
  const editorFailure = editorIssue?.target === editorTarget ? editorIssue : null
  const cachedPrepared = !!cachedRoutine && previews.get(cachedRoutine.id) === cachedRoutine
  const waitingForDetailFields = (routine: Routine) => !schedule && training.loading ||
    activitiesPending && activeCardio(routine).some(({ plan }) => plan.activityId || plan.standardExerciseId)
  const candidate = editorRoute && (editorId === 'new' ? draft ?? { routine: null, readOnly: false }
    : draft ?? (cachedRoutine && !editorFailure?.denied && (!readOnly || !memoSession || cachedPrepared)
      ? { routine: cachedRoutine, readOnly, memosPrepared: cachedPrepared } : null))
  const editor = candidate?.readOnly && candidate.routine && waitingForDetailFields(candidate.routine) ? null : candidate
  const editorRefresh = editor?.readOnly && editor.routine ? state.routineRefreshes?.get(editor.routine.id) : undefined
  const scope = state.scope
  const preparedEditor = useRef<{ id: string; version: string; readOnly: boolean } | null>(null)
  const prepareRoutineMemos = useCallback(async (routine: Routine, signal: AbortSignal) => {
    await memoSession?.prepareRoutine(routine, signal)
  }, [memoSession])
  useEffect(() => {
    if (!enabled || !scope || !editorId || editorId === 'new' || editingDraft) return
    if (preparedEditor.current?.id === editorId && preparedEditor.current.version === editorVersion && preparedEditor.current.readOnly === readOnly && !editorRetry) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, async signal => {
      const routine = await api.routine(scope, editorId, signal)
      if (readOnly) await prepareRoutineMemos(routine, signal)
      return routine
    }).then(routine => {
      if (!abort.signal.aborted) { setEditorData({ routine, readOnly, memosPrepared: readOnly && !!memoSession }); setEditorIssue(null) }
    }).catch(error => {
      if (abort.signal.aborted) return
      if (boundaryError(error)) controller.invalidateScope(error)
      if (readAccessDenied(error)) setEditorData(null)
      setEditorIssue({ target: editorTarget, attempt: editorRetry, denied: readAccessDenied(error), message: readFailure(error, '루틴을 불러오지 못했어요.') })
    })
    return () => abort.abort()
  }, [api, controller, editingDraft, editorId, editorTarget, editorVersion, editorRetry, enabled, memoSession, prepareRoutineMemos, readOnly, scope])

  const viewed = schedule?.presets.find(p => p.id === viewedId) ?? schedule?.presets.find(p => p.id === schedule.activeId)
  const routineListRoot = useRef<HTMLDivElement>(null)
  const presetMotion = usePresetMotion(routineListRoot, viewed?.id, visible && !focused && !planPreset, setViewedId, schedule?.presets.map(preset => preset.id) ?? [])
  const viewPreset = (id: string) => {
    const from = schedule?.presets.findIndex(p => p.id === viewed?.id) ?? -1
    const to = schedule?.presets.findIndex(p => p.id === id) ?? -1
    if (from >= 0 && to >= 0) presetMotion.select(id, Math.sign(to - from))
  }
  if (copies && (!visible || focused || planPreset || copies.presetId !== viewed?.id)) setCopies(null)
  const busy = state.busy || training.busy || copying || !!homeScheduleReturning
  const managementReadOnly = publicDemo || !enabled || !state.data || !!state.active || !!state.attempt || protection !== null
  const managementPending = !managementReadOnly && (busy || training.loading || deloadLocked)
  const managementBlocked = managementReadOnly || managementPending
  const scheduleReadOnly = managementReadOnly || !training.canWrite && !training.loading && !training.busy
  const scheduleBlocked = managementBlocked || !training.canWrite
  // Creation refreshes both the routine list and the protected schedule. Publish the offer
  // only after their first settled read, then keep the same dialog during revalidation.
  if (!fromHome && created && shownCreation !== created.id && visible && !focused && !planPreset && !managementPending) {
    setShownCreation(created.id)
  }
  const swapZone = schedule?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const swapDates = weekDates(dateInZone(new Date(), swapZone))
  const swapIdentity = visible && !focused && !planPreset && enabled && scope && schedule && viewed && protection === null && prepareScheduleSwap
    ? [scope.userId, scope.dataGeneration, viewed.id, swapDates[0]].join(':') : null
  const swapReady = !!swapIdentity && !!state.data && !state.attempt && !busy && !deloadLocked && training.canWrite && !training.issue
  const swapRevision = swapIdentity && [swapIdentity, schedule?.version, viewed?.version].join(':')
  const liveSwap = useRef<string | null>(null)
  useLayoutEffect(() => { liveSwap.current = swapReady ? swapRevision : null }, [swapReady, swapRevision])
  const rememberRoutineReturn = useDetailReturn(focused ? editorRoute?.id ?? 'schedule' : planPreset ? 'plan' : undefined, scope?.userId + ':' + scope?.dataGeneration,
    { restoreScroll: bulkMode?.active })
  const canPrepareDetail = enabled && visible && !focused && !planPreset && !!scope
  const pageRead = usePageRead(canPrepareDetail)
  if (!canPrepareDetail && openingRoutineId) {
    setOpeningRoutineId(null)
    setPreparedDetail(null)
  }
  const openFeedback = useSuccessToast(visible && !focused && !planPreset ? 'routine-open' : null)
  const showOpenError = openFeedback.show
  useLayoutEffect(() => {
    const cancel = () => {
      setRequestedPlan(null)
      setOpeningRoutineId(null)
      setPreparedDetail(null)
    }
    const unsubscribe = observeNavigation(cancel)
    window.addEventListener('popstate', cancel)
    return () => { unsubscribe(); window.removeEventListener('popstate', cancel) }
  }, [])
  if (!visible && requestedPlan) setRequestedPlan(null)
  const settlePlan = useCallback((ready: boolean, failure?: string) => {
    if (!ready || !requestedPlan || !visible || focused || planPreset) return
    setRequestedPlan(null)
    if (failure) showOpenError(failure, 'error')
    else setPlanPreset(requestedPlan)
  }, [requestedPlan, visible, focused, planPreset, showOpenError, setPlanPreset])
  const membership = (id: string) => schedule && <PresetMembership presets={schedule.presets} routineId={id} />
  const routineName = (id: string) => state.data?.routines.find(r => r.id === id)?.name ?? '루틴 확인 필요'
  function openSchedule(id = viewed?.id, priorityId?: string, trigger?: HTMLButtonElement) {
    if (!schedule || !id || !schedule.presets.some(preset => preset.id === id) || scheduleBlocked) return
    pageRead.cancel()
    rememberRoutineReturn(trigger)
    setScheduleEditor({ type: 'assign', id, base: schedule, priorityId })
  }
  function newRoutine(trigger: HTMLButtonElement) {
    if (managementBlocked) return
    pageRead.cancel()
    rememberRoutineReturn(trigger)
    setCreated(null)
    setEditor({ routine: null, readOnly: false })
  }
  const routineCopy = (routine: Routine) => copyRoutine(routine, { names: routineList?.map(item => item.name) ?? [],
    exercises: state.data?.exercises ?? [], manufacturers: state.data?.manufacturers ?? [], activities: activities.length ? activities : null, newId })
  async function duplicateRoutine(id: string) {
    const listed = routineList?.find(routine => routine.id === id)
    if (!scope || !listed || managementBlocked) return
    pageRead.cancel()
    openFeedback.clear()
    feedback.clear()
    setCopying(true)
    try {
      // An earlier copy may have been saved without its response. The same request finds or completes it.
      const earlier = unconfirmedCopy.current
      const repeated = earlier?.source === id && earlier.version === listed.version && !routineList?.some(routine => routine.id === earlier.body.id)
      let request = repeated ? earlier : null
      if (!request) {
        const copy = routineCopy(cachedDetail(id) ?? await readWithDeadline(new AbortController().signal, signal => api.routine(scope, id, signal)))
        const current = controller.getSnapshot()
        if (current.scope !== scope || current.busy || current.active || current.attempt) return
        if (!copy.weights.length && !copy.cardio.length) {
          showOpenError('복제할 수 있는 종목이 없어요.', 'warning')
          return
        }
        request = { source: id, version: listed.version, body: copyRequest(copy, scope.dataGeneration, newId), omitted: copy.omitted }
      }
      unconfirmedCopy.current = request
      const { body, omitted } = request
      // Placed before saving, so the list never shows the copy elsewhere first.
      setCopies(previous => ({ presetId: viewed?.id, items: [...previous?.items ?? [], { id: body.id, after: id }] }))
      const saved = await controller.saveRoutine(body, undefined, repeated)
      const result = controller.getSnapshot()
      if (result.scope !== scope) return
      if (saved || result.routineSaveRejected) unconfirmedCopy.current = null
      if (!saved) return
      feedback.show(omitted ? `추가할 수 없는 종목 ${omitted}개를 빼고 복제했어요.` : '루틴을 복제했어요.')
      training.refresh()
    } catch (error) {
      if (boundaryError(error)) controller.invalidateScope(error)
      else showOpenError(readFailure(error, '루틴을 복제하지 못했어요.'), 'error')
    } finally { setCopying(false) }
  }
  function openRoutine(id: string, readOnly: boolean, trigger?: HTMLElement) {
    if (!scope || !readOnly && managementBlocked) return
    if (readOnly && (!canPrepareDetail || openingRoutineId === id)) return
    pageRead.cancel()
    setRequestedPlan(null)
    openFeedback.clear()
    feedback.clear()
    const routine = cachedDetail(id)
    rememberRoutineReturn(trigger)
    if (!readOnly) {
      preparedEditor.current = null
      setEditorIssue(null)
      setEditorData(routine ? { routine, readOnly } : null)
      setEditorRoute({ id, readOnly })
      return
    }
    setOpeningRoutineId(id)
    setPreparedDetail(null)
    void pageRead.read(async signal => {
      const result = routine ?? await api.routine(scope, id, signal)
      await prepareRoutineMemos(result, signal)
      return result
    }, result => {
      setPreparedDetail({ scope, routine: result })
    }, error => {
      setOpeningRoutineId(null)
      if (boundaryError(error)) controller.invalidateScope(error)
      else openFeedback.show(readFailure(error, '루틴을 불러오지 못했어요.'), 'error')
    })
  }
  useImperativeHandle(homeRoutineActionsRef, () => ({
    detail: (id, trigger) => openRoutine(id, true, trigger),
    create: newRoutine,
    schedule: trigger => openSchedule(schedule?.activeId, undefined, trigger),
  }))
  const detailReady = !!preparedDetail && !waitingForDetailFields(preparedDetail.routine)
  useLayoutEffect(() => {
    if (!canPrepareDetail || !preparedDetail || !detailReady) return
    let cancelled = false
    const origin = window.history.state?.overloadNavigation
    queueMicrotask(() => {
      if (cancelled || window.history.state?.overloadNavigation !== origin) return
      const current = controller.getSnapshot()
      const result = preparedDetail.routine
      const listed = current.data?.routines.find(routine => routine.id === result.id)
      setPreparedDetail(null)
      setOpeningRoutineId(null)
      if (current.scope !== preparedDetail.scope || !listed) return
      if (BigInt(result.version) < BigInt(listed.version)) {
        showOpenError('루틴이 변경됐어요. 다시 확인해 주세요.', 'warning')
        return
      }
      setEditorRetry(0)
      setPreviews(previous => new Map(previous).set(result.id, result))
      preparedEditor.current = { id: result.id, version: listed.version, readOnly: true }
      setEditorIssue(null)
      setEditorData({ routine: result, readOnly: true, memosPrepared: !!memoSession })
      setEditorRoute({ id: result.id, readOnly: true })
    })
    return () => { cancelled = true }
  }, [canPrepareDetail, controller, detailReady, memoSession, preparedDetail, setEditorRoute, showOpenError])
  async function deleteRoutine(id: string) {
    const target = editor?.routine?.id === id ? editor.routine : routineList?.find(routine => routine.id === id)
    if (managementBlocked || deletingRoutine || !target) return
    let deleted = false
    await confirm({ title: '루틴을 삭제할까요?', confirmLabel: '삭제', destructive: true,
      description: <p>“{target.name}”의 주간 일정 배정이 모두 해제돼요.<br />기존 운동 기록은 유지돼요.</p>,
      onConfirm: async () => {
        const before = controller.getSnapshot()
        if (before.busy || before.active || before.attempt || before.scope !== scope) return
        setDeletingRoutine(id)
        try {
          await controller.select(id)
          const current = controller.getSnapshot()
          if (current.scope !== scope || current.active || current.attempt || current.selected?.id !== id) return
          deleted = await controller.deleteRoutine(target.version)
          training.refresh()
        } finally { setDeletingRoutine(null) }
      } })
    if (deleted) {
      feedback.show('루틴을 삭제했어요.')
      if (editorRoute) navigateBack(() => setEditor(null))
    }
  }
  const deletingPreset = deleting?.base.presets.find(p => p.id === deleting.id)
  const latestName = renaming && schedule?.presets.find(p => p.id === renaming.id)
  const renameStale = renaming && (renaming.base.version !== schedule?.version || renaming.version !== latestName?.version)
  const readScope = visible ? String(state.userId) : null
  const routinesRecovery = useReadRecoveryToast(readScope, state.status === 'loading' ? 'pending' : state.issue ? 'failed' : state.data ? 'ready' : 'pending')
  const scheduleRecovery = useReadRecoveryToast(readScope, training.loading ? 'pending' : training.issue ? 'failed' : schedule ? 'ready' : 'pending')
  const editorRecovery = useReadRecoveryToast(visible && editorRoute ? editorTarget : null, editorFailure ? editorFailure.attempt !== editorRetry ? 'pending' : 'failed' : editor ? 'ready' : 'pending')
  const routineRecovery = useReadRecoveryToast(visible && editor?.readOnly && editor.routine ? editor.routine.id : null, editorRefresh ? editorRefresh.failed ? 'failed' : 'pending' : editor ? 'ready' : 'pending')
  const retrySchedule = training.issue && <RefreshButton appearance={schedule ? 'refresh' : 'retry'} loading={training.loading} disabled={busy}
    onRefresh={() => scheduleRecovery.retry(training.refresh)} failure={!schedule ? training.issue : null} />
  const unavailableSchedule = training.issue && <ReadError layout="page" title="주간 일정을 불러오지 못했어요" action={retrySchedule} />
  const scheduleUnchanged = scheduleEditor && schedule && schedule.version === scheduleEditor.base.version &&
    (scheduleEditor.type === 'order' || schedule.presets.find(preset => preset.id === scheduleEditor.id)?.version === scheduleEditor.base.presets.find(preset => preset.id === scheduleEditor.id)?.version)
  const confirmSchedule = scheduleUnchanged && !training.loading && training.writeIssueTone === 'warning' &&
    <Button data-toast-clear disabled={busy} onClick={() => { training.clearWriteIssue(); training.refresh() }}>최신 일정 확인</Button>
  const retryRoutines = <RefreshButton appearance="retry" loading={state.status === 'loading'} disabled={busy} retryAt={state.retryAt}
    failure={!state.data ? state.issue : null} onRefresh={() => routinesRecovery.retry(() => void controller.refresh())} />
  const staleRoutines = !!state.data && state.readIssue && !!state.issue && <ReadError title="새로고침하지 못했어요" details={state.issueDetails} action={retryRoutines} />
  const retryEditor = editorFailure && <RefreshButton appearance={editor ? 'refresh' : 'retry'} loading={editorFailure.attempt !== editorRetry}
    failure={!editor ? editorFailure.message : null} onRefresh={() => editorRecovery.retry(() => setEditorRetry(value => value + 1))} />
  const writeIssue = !renaming && !deleting ? training.writeIssue : null
  const scheduleReadIssue = (schedule || scheduleEditor) && !training.loading ? training.issue : undefined
  const workspaceIssue = visible && !renaming && !deleting ? scheduleReadIssue ?? writeIssue
    ?? (editor && editorFailure?.attempt === editorRetry ? editorFailure.message : undefined)
    ?? (state.data && state.readIssue && state.status !== 'loading' ? state.issue : undefined)
    ?? (state.data && (!editor || editor.readOnly) && state.status !== 'loading' && !state.startUnconfirmed ? state.issue : null) : null
  const readFeedback = useReadErrorToast(workspaceIssue, scheduleReadIssue ? 'error' : writeIssue ? training.writeIssueTone ?? 'error' : state.startUnconfirmed ? 'warning' : 'error')
  const creationDialog = <RoutineCreatedDialog offer={created} presets={schedule?.presets} open={visible && !focused && !planPreset && !!created && (fromHome || shownCreation === created.id)}
    blocked={scheduleReadOnly || !schedule?.presets.some(preset => preset.id === created?.presetId)} pending={managementPending} scheduleOptional={!publicDemo}
    onDismiss={() => { if (fromHome && scope && created) onHomeCreationDeferred?.(scope, created.id); setCreated(null) }} onAssign={(id, priorityId) => {
      if (!schedule || scheduleBlocked || !schedule.presets.some(preset => preset.id === id)) return
      pageRead.cancel()
      if (!fromHome) rememberRoutineReturn()
      setScheduleEditor({ type: 'assign', id, base: schedule, priorityId }, 'dialog')
      setCreated(null)
    }} />
  if (fromHome && !focused) return <>{creationDialog}
    <Toast toast={openFeedback.toast} onDismiss={openFeedback.dismiss} bottomClearance="var(--tabs-height, 56px)" /></>
  return <section className={`stack workout-online ${editor ? detailStyles.workspace : ''}`}
    aria-label="루틴"
    data-tab-overview={!focused && !planPreset || undefined}>
    {protection === 'ACTIVE' && !focused && !planPreset && !publicDemo && <DeloadReadOnlyNotice />}
    {!focused && !planPreset && <DemoReadOnlyNotice>데모에서는 루틴을 변경할 수 없어요.</DemoReadOnlyNotice>}
    {protection === 'COMPLETED' && <StatusNotice>디로딩 완료 당일에는 일반 운동을 시작할 수 없어요.</StatusNotice>}
      <div ref={routineListRoot} hidden={focused || !!planPreset}>
        <RoutineCards week={viewed} timeZone={schedule?.timeZone ?? undefined} summaries={state.data?.routines ?? []} busy={busy || presetMotion.selecting} managementBlocked={managementBlocked} managementPending={managementPending} openingRoutineId={openingRoutineId} presetSelecting={presetMotion.selecting}
          bulkDelete={bulkMode && scope && !publicDemo ? {
            ...bulkMode, available: !managementReadOnly, pending: managementPending || !!deletingRoutine,
            revision: JSON.stringify([viewed?.id, viewed?.version, swapDates[0]]),
            submit: async targets => {
              const deleted = await controller.deleteRoutines(scope, targets)
              if (deleted) {
                feedback.show('선택한 루틴을 삭제했어요.')
                training.refresh()
                void controller.refresh(false, 'overview')
              } else if (controller.getSnapshot().issueCode === 'ROUTINE_VERSION_CONFLICT') {
                void controller.refresh(false, 'overview')
              }
              return deleted
            },
          } : undefined}
          swap={!bulkMode?.active && swapIdentity && swapRevision && scope && schedule && viewed && prepareScheduleSwap ? {
            identity: swapIdentity, revision: swapRevision, enabled: swapReady,
            submit: async (from, to) => {
              if (!swapDates.includes(from) || !swapDates.includes(to) || liveSwap.current !== swapRevision) return false
              if (!await prepareScheduleSwap(scope) || liveSwap.current !== swapRevision || !navigator.onLine
                || weekDates(dateInZone(new Date(), swapZone))[0] !== swapDates[0]) return false
              return !!await training.write({ type: 'assign', id: viewed.id, version: viewed.version,
                assignments: swapWeekAssignments(viewed.assignments, dayOfWeek(from), dayOfWeek(to)), swapWeekStart: swapDates[0] }, schedule)
            },
          } : undefined}
          listState={!state.data && (state.issue ? <Card><h2>저장된 루틴</h2><ReadError details={state.issueDetails} action={retryRoutines} /></Card>
            : <LoadingSkeleton layout="list" label="루틴 목록을 확인하고 있어요." />) || undefined}
          listNotice={staleRoutines}
          scheduleLoading={!schedule && !training.issue}
          scheduleState={!schedule && training.issue ? <ReadError action={retrySchedule} /> : undefined}
          onNew={bulkMode?.active ? undefined : newRoutine}
          onEdit={id => void openRoutine(id, false)} onSelect={(id, trigger) => openRoutine(id, true, trigger)} onDelete={id => void deleteRoutine(id)}
          onDuplicate={publicDemo ? undefined : id => void duplicateRoutine(id)} copies={copies?.items} onReorder={() => setCopies(null)}
          presetHeader={schedule && viewed ? viewToggle => <PresetHeader schedule={schedule} viewed={viewed} visible={visible && !focused && !planPreset} busy={busy || training.loading || presetMotion.selecting} readOnly={scheduleReadOnly || !!bulkMode?.active} rotating={training.rotating} viewToggle={viewToggle}
            onPlan={() => { pageRead.cancel(); openFeedback.clear(); feedback.clear(); rememberRoutineReturn(); setRequestedPlan(viewed.id) }}
            onActivate={async () => (await training.write({ type: 'activate', id: viewed.id }))?.activeId === viewed.id}
            onToggle={() => void training.write({ type: 'rotate', enabled: !schedule.autoEnabled, entries: schedule.presets })}
            onRename={schedule.renameSupported ? () => {
              training.clearWriteIssue()
              setRenaming({ id: viewed.id, version: viewed.version, base: schedule, value: viewed.name })
            } : undefined}
            onOrganize={() => { rememberRoutineReturn(); setScheduleEditor({ type: 'order', base: schedule }) }}
            onDelete={() => setDeleting({ id: viewed.id, base: schedule })} /> : !training.issue ? () => <PresetLoadingHeader /> : undefined}
          schedule={!bulkMode?.active && (schedule ? retrySchedule || <Button className="full" disabled={scheduleReadOnly} pending={managementPending || presetMotion.selecting} onClick={() => openSchedule()}>주간 일정 편집</Button>
            : !training.issue && <Button className="full" disabled>주간 일정 편집</Button>)}
          presetNavigation={schedule && viewed ? <PresetNavigation schedule={schedule} viewed={viewed} busy={busy || scheduleBlocked}
            readOnly={!!bulkMode?.active || scheduleReadOnly && !training.issue}
            onView={viewPreset} onAdd={async () => {
              const intent = presetMotion.intent.current
              const saved = await training.write({ type: 'add' })
              const added = saved?.presets.find(p => !schedule.presets.some(old => old.id === p.id))
              if (added && intent === presetMotion.intent.current) presetMotion.select(added.id, 1)
            }} /> : !training.issue && <PresetLoadingNavigation />}
          presetAssignments={schedule ? membership : undefined} />
      </div>
    {planPreset && <RecordSubpageHeader title="주간 근육 계획" backLabel="루틴으로" onBack={() => navigateBack(() => setPlanPreset(null, true))} />}
    {scheduleRoute && (!scheduleEditor || !state.data) && <><RecordSubpageHeader title={scheduleRoute.type === 'order' ? '주간 일정 전체 편집' : '주간 일정 편집'} onBack={() => navigateBack(closeScheduleEditor)} />
      {unavailableSchedule || (state.issue && !state.data ? <ReadError layout="page" title="주간 일정을 불러오지 못했어요" details={state.issueDetails} action={retryRoutines} />
        : training.loading || !state.data ? <LoadingSkeleton layout="detail" label="주간 일정을 확인하고 있어요." /> : <StatusNotice>주간 일정을 찾을 수 없어요.</StatusNotice>)}</>}
    {state.data && state.scope && <>
      {(planPreset || requestedPlan) && schedule && <div hidden={!planPreset}>
        <WeeklyMusclePlan key={planPreset ?? requestedPlan} api={api} scope={state.scope} schedule={schedule}
          initialPreset={planPreset ?? requestedPlan ?? undefined} refreshKey={planRevision} onInvalid={controller.invalidateScope} onReadSettled={settlePlan} />
        {retrySchedule}
      </div>}
      {planPreset && !schedule && (unavailableSchedule || <LoadingSkeleton layout="detail" label="주간 일정을 확인하고 있어요." />)}
      {editorRoute && !editor && <RecordSubpageHeader title="루틴" onBack={backFromEditor} />}
      {editorRoute && editorFailure && !editor && <ReadError layout="page" title="루틴을 불러오지 못했어요" action={retryEditor} />}
      {editorRoute && !editor && !editorFailure && <LoadingSkeleton layout="detail" label="루틴 정보를 확인하고 있어요." />}
      {scheduleEditor?.type === 'assign' && <PresetAssignmentEditor base={scheduleEditor.base} current={schedule} id={scheduleEditor.id}
        priorityId={scheduleEditor.priorityId} routines={state.data.routines} busy={busy} savedReturning={fromHome && homeScheduleReturning} readOnly={scheduleBlocked} readRetry={retrySchedule || confirmSchedule}
        initialApply={scheduleEditor.base.appliedVersion === null && scheduleEditor.id === scheduleEditor.base.activeId}
        navigationKey={scheduleKey} backLabel={fromHome ? '홈으로' : undefined} onSelect={id => { if (schedule) setScheduleEditor({ ...scheduleEditor, id, base: schedule }, true) }}
        onReload={() => { if (schedule && viewed) { training.clearWriteIssue(); setScheduleEditor({ ...scheduleEditor, id: schedule.presets.some(p => p.id === scheduleEditor.id) ? scheduleEditor.id : viewed.id, base: schedule }, true) } }}
        onClose={closeScheduleEditor}
        onSave={async assignments => {
          const preset = scheduleEditor.base.presets.find(p => p.id === scheduleEditor.id)!
          const saved = await training.write({ type: 'assign', id: preset.id, version: preset.version, assignments }, scheduleEditor.base)
          if (!saved) return false
          setViewedId(preset.id)
          return !fromHome || (await prepareHomeReturn?.(saved)) !== false
        }} />}
      {scheduleEditor?.type === 'order' && <PresetOrderEditor key={scheduleEditor.base.version} schedule={scheduleEditor.base} busy={busy}
        stale={!!schedule && scheduleEditor.base.version !== schedule.version} readOnly={scheduleReadOnly && !training.issue}
        locked={scheduleBlocked} readRetry={retrySchedule || confirmSchedule} routineName={routineName}
        navigationKey={scheduleKey} onClose={closeScheduleEditor} onReload={() => { if (schedule) { training.clearWriteIssue(); setScheduleEditor({ type: 'order', base: schedule }, true) } }}
        onSave={async entries => !!await training.write({ type: 'rotate', enabled: scheduleEditor.base.autoEnabled, entries }, scheduleEditor.base)} />}
      {editor?.readOnly && editor.routine && <RoutineDetail routine={editor.routine} exercises={state.data.exercises} activities={activities} manufacturers={state.data.manufacturers}
        presets={schedule?.presets} scheduleLoading={training.loading} timeZone={schedule?.timeZone ?? undefined} managementBlocked={managementBlocked} managementPending={managementPending} memoActive={visible} deleting={deletingRoutine === editor.routine.id}
        memosPrepared={editor.memosPrepared}
        onBack={backFromEditor} backLabel={fromHome ? '홈으로' : undefined} onEdit={bulkMode?.active ? undefined : () => { if (!managementBlocked) setEditor({ ...editor, readOnly: false }, true) }}
        onDelete={bulkMode?.active || protection === 'ACTIVE' ? undefined : () => { if (editor.routine) void deleteRoutine(editor.routine.id) }}
        onDuplicate={bulkMode?.active || protection === 'ACTIVE' || publicDemo ? undefined : () => {
          if (editor.routine && !managementBlocked) setEditor({ routine: null, readOnly: false, memosPrepared: editor.memosPrepared, copy: routineCopy(editor.routine) }, true)
        }}
        retry={editorRefresh && (editorRefresh.failed || editorRefresh.retrying) &&
          <RefreshButton loading={!editorRefresh.failed} failure={editorRefresh.failed ? '최신 루틴을 불러오지 못했어요.' : null}
            onRefresh={() => routineRecovery.retry(() => controller.retryRoutineRefresh(editor.routine!.id))} />} />}
      {editor && !editor.readOnly && <RoutineForm key={editor.routine?.id ?? 'new'} routine={editor.routine} copy={editor.copy} activities={activities}
        savedDistance={!editor.routine && editorRoute?.fromDetail ? 2 : 1}
        recentApi={enabled ? api : undefined} recentScope={state.scope} recordsRevision={state.recordsRevision}
        homeCreation={fromHome && !editor.routine}
        onSaved={(id, name, signal) => {
          const assignmentPreset = fromHome ? schedule?.presets.find(preset => preset.id === schedule.activeId) : viewed
          if (fromHome && !editor.routine && scope && prepareHomeCreation) {
            training.refresh()
            return prepareHomeCreation(scope, id, signal).then(ready => {
              if (ready) setCreated({ id, name, presetId: assignmentPreset?.id ?? '', presetName: assignmentPreset?.name ?? '일정 확인 필요' })
              return ready
            })
          }
          if (!editor.routine && assignmentPreset) setCreated({ id, name, presetId: assignmentPreset.id, presetName: assignmentPreset.name })
          else feedback.show(editor.routine ? '루틴 변경사항을 저장했어요.' : '루틴을 만들었어요.')
          training.refresh()
        }}
        generation={state.scope.dataGeneration} exercises={state.data.exercises} manufacturers={state.data.manufacturers}
        busy={busy} controller={controller} memoActive={visible} memoSession={memoSession} memosPrepared={editorRoute?.fromDetail && editor.memosPrepared}
        offlineMemoEditor={offlineMemoEditor} onClose={() => setEditor(null)} navigationKey={editorKey} backLabel={editorRoute?.fromDetail ? '루틴 상세로' : fromHome ? '홈으로' : undefined} managementBlocked={managementBlocked} />}
    </>}
    {editor && retryEditor}
    {!state.data && editorRoute && <><RecordSubpageHeader title="루틴" onBack={backFromEditor} />
      {state.issue ? <ReadError layout="page" title="루틴을 불러오지 못했어요" details={state.issueDetails} action={retryRoutines} /> : <LoadingSkeleton layout="detail" label="루틴 정보를 확인하고 있어요." />}</>}
    {!state.data && planPreset && (state.issue ? <ReadError layout="page" title="주간 근육 계획을 불러오지 못했어요" details={state.issueDetails} action={retryRoutines} /> : <LoadingSkeleton layout="detail" label="계획을 확인하고 있어요." />)}
    {(focused || !!planPreset) && !training.issue && staleRoutines}
    {enabled && renaming && <Dialog title="주간 일정 이름 변경" dismissBlocked={busy} onClose={() => setRenaming(null)}>
      <form className="stack" onSubmit={async event => {
        event.preventDefault()
        if (scheduleBlocked || renameStale) return
        const name = normalizePresetName(renaming.value)
        if (!validPresetName(name)) {
          const issue = name ? `일정 이름은 줄바꿈 없이 ${presetNameLimit}자 이하로 입력해 주세요.` : '일정 이름을 입력해 주세요.'
          setRenaming({ ...renaming, issue })
          return
        }
        if (await training.write({ type: 'rename', id: renaming.id, name }, renaming.base)) setRenaming(null)
      }}>
        <label className={ui.field}>일정 이름<input className={ui.input} name="name" type="text" value={renaming.value} autoComplete="off"
          aria-invalid={!!renaming.issue} aria-describedby={renaming.issue ? 'preset-name-issue' : undefined} disabled={busy}
          onChange={event => setRenaming({ ...renaming, value: event.target.value, issue: undefined })} /></label>
        {(renaming.issue || training.writeIssue || training.issue) &&
          <p id="preset-name-issue" className="notice error" role="alert">{renaming.issue ?? training.writeIssue ?? training.issue}</p>}
        {training.issue && <RefreshButton disabled={busy} loading={training.loading} onRefresh={() => scheduleRecovery.retry(training.refresh)} />}
        {renameStale && schedule && (latestName
          ? <><p role="status">현재 저장 이름 · {latestName.name}</p>
            <Button disabled={scheduleBlocked} onClick={() => {
              training.clearWriteIssue()
              setRenaming({ ...renaming, base: schedule, version: latestName.version })
            }}>최신 버전 사용</Button></>
          : <p role="status">이 일정이 삭제되었거나 더 이상 조회할 수 없어요.</p>)}
        <div className="row" data-dialog-actions>
          <Button variant="neutral" disabled={busy && !training.busy} pending={training.busy} onClick={() => setRenaming(null)}>취소</Button>
          <Button type="submit" variant="primary" disabled={!!renameStale || scheduleBlocked && !training.busy} pending={training.busy && !renameStale} aria-busy={training.busy || undefined}>저장</Button>
        </div>
      </form>
    </Dialog>}
    {enabled && !publicDemo && deleting && deletingPreset && <Dialog title="주간 일정 삭제" tone="destructive" dismissBlocked={busy} onClose={() => setDeleting(null)}>
      <p>“{deletingPreset.name}”에 저장된 요일 배정이 사라져요.</p>
      {training.writeIssue && <p role="alert">{training.writeIssue}</p>}
      <div className="row"><Button variant="neutral" disabled={busy && !training.busy} pending={training.busy} onClick={() => setDeleting(null)}>취소</Button>
        <Button variant="destructive" disabled={scheduleBlocked && !training.busy || deleting.base.version !== schedule?.version} pending={training.busy} aria-busy={training.busy || undefined}
          onClick={async () => { if (await training.write({ type: 'delete', id: deleting.id }, deleting.base)) setDeleting(null) }}>삭제</Button></div>
    </Dialog>}
    {creationDialog}
    {confirmation}
    <Toast toast={openFeedback.toast ?? readFeedback.toast ?? routinesRecovery.toast ?? scheduleRecovery.toast ?? editorRecovery.toast ?? routineRecovery.toast ?? (visible && (!focused || editor?.readOnly) && !planPreset ? feedback.toast : null)}
      onDismiss={openFeedback.toast ? openFeedback.dismiss : readFeedback.toast ? readFeedback.dismiss : routinesRecovery.toast ? routinesRecovery.dismiss : scheduleRecovery.toast ? scheduleRecovery.dismiss : editorRecovery.toast ? editorRecovery.dismiss : routineRecovery.toast ? routineRecovery.dismiss : feedback.dismiss} bottomClearance={focused ? '0px' : 'var(--tabs-height, 56px)'} />
  </section>
}
export type WorkspaceActions = { prepareGuideTab?: GuideControls['prepare']; settleGuideTab?: GuideControls['settle']; resumeWorkout: () => Promise<void>; switchWorkoutGeneration: (scope: Scope) => Promise<{ cleaned: boolean; settings?: WorkoutSettingsResponse }>; refreshTab: () => void; retryDeloadHome: () => void; canReload: (paint: () => Promise<boolean>, mode?: 'reload' | 'update') => Promise<boolean>; prepareRequiredUpdate: (stage: 'prepare' | 'verify') => Promise<boolean>; updateRecovery: () => Promise<UpdateRecovery | null>; flushMemos: () => Promise<boolean>; hasPendingLogout: () => Promise<boolean>; protectLogout: (mode: LogoutMode, submit: () => Promise<boolean>) => Promise<boolean> }

const blocksHistory = (state: OnlineState) => !!state.active || state.detail?.status === 'ACTIVE'
const activeHistoryMessage = '진행 중인 운동을 마치면 기록을 확인할 수 있어요.'

export function WorkoutWorkspace({ onExitGuard, guideBlocked, tab = 'home', onNavigate, renderShell, actionsRef, preparingTab, onTabPrepared, onWorkoutSettings, settingsReloadReady = false, catalogOpen = false, manufacturerOpen = false, routineFileMode, homeImportOpen = false, onHomeImport, restOpen = false, restAlertsOpen = false, deloadSettingsOpen = false, onSettingsBack, onRestExitGuard }: {
  guideBlocked?: boolean
  onExitGuard?: ExitGuardRegistration; tab?: AppTab; onNavigate?: (tab: AppTab, replace?: boolean, children?: Record<string, unknown>) => Promise<boolean>
  renderShell?: (content: ReactNode, focused: boolean, routineEditor: boolean, prepareCatalog: (open: () => void) => void, checkUpdateBlock: () => Promise<UpdateBlock | undefined>,
    activeEditor: string | null, prepareManufacturers: (open: () => void) => void, displayTheme: DisplayTheme, deloadPending: boolean, localDeviceId: string | null, subScreen: boolean, guides: GuideControls) => ReactNode
  actionsRef?: Ref<WorkspaceActions>
  onWorkoutSettings?: () => void
  preparingTab?: AppTab; onTabPrepared?: (ready: boolean, verify: () => boolean, failed?: boolean) => void
  settingsReloadReady?: boolean
  catalogOpen?: boolean; manufacturerOpen?: boolean; routineFileMode?: RoutineFileMode; restOpen?: boolean; restAlertsOpen?: boolean; deloadSettingsOpen?: boolean; onSettingsBack?: (canLeave?: RestExitGuard) => void
  homeImportOpen?: boolean; onHomeImport?: (trigger: HTMLButtonElement) => void
  onRestExitGuard?: (guard: RestExitGuard | null) => void
} = {}) {
  const { state: auth, controller: authentication } = useAuth()
  const [api] = useState(() => new WorkoutApi(authentication))
  const [statistics] = useState(() => new StatisticsApi(authentication))
  const [store] = useState(() => new WorkoutStore())
  const [controller] = useState(() => new WorkoutOnlineController(api, store, () => authentication.invalidateLocalWorkoutAccess(), workoutGenerationCleanup(store)))
  const editor = useRef<LocalWorkoutController | null>(null)
  const registerEditor = useCallback((value: LocalWorkoutController | null) => { editor.current = value }, [])
  const exitGuard = useRef<(() => Promise<boolean>) | null>(null)
  const [guideGuard, setGuideGuard] = useState(false)
  const registerExit = useCallback<ExitGuardRegistration>(guard => {
    exitGuard.current = guard
    setGuideGuard(!!guard)
    onExitGuard?.(guard)
  }, [onExitGuard])
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot)
  const adoptServer = async () => {
    const account = authentication.getSnapshot(), { userId } = account, before = controller.getSnapshot()
    const current = () => authentication.getSnapshot() === account && account.status === 'authenticated' && account.pending === null
      && controller.getSnapshot() === before
    if (!userId || before.busy || !current() || !await adoptRestoredServer(userId, api, store, current)) return false
    void controller.refresh()
    return true
  }
  const scopeReady = auth.status === 'authenticated' && auth.pending === null && state.scope?.userId === auth.userId && !state.revalidatingScope
  const accountReady = scopeReady && !auth.accountOpen
  const tabReadsEnabled = scopeReady && (accountReady || !!preparingTab && preparingTab !== 'settings')
  const deviceOwner = accountReady ? auth.userId : null
  const readHandoffDevices = useCallback((signal: AbortSignal) => authentication.readDevices(deviceOwner!, signal), [authentication, deviceOwner])
  const memoSession = useMemo(() => {
    const scope = state.scope
    if (!scope) return null
    const authForMemo = () => {
      const current = controller.getSnapshot()
      const account = authentication.getSnapshot()
      if (retiredWorkoutScope(scope) || current.scope !== scope || current.revalidatingScope || account.pending === 'logout' || account.publicDemoDeviceId !== auth.publicDemoDeviceId) return null
      if (account.status === 'authenticated' && account.userId === scope.userId) return 'authenticated'
      if (account.offlineNetworkFailure && account.localWorkoutUserId === scope.userId) return 'offline'
      return null
    }
    return new CombinationMemoSession(scope, api, () => authForMemo() !== null,
      () => navigator.onLine && authForMemo() === 'authenticated' && authentication.getSnapshot().pending === null, controller.invalidateScope, auth.publicDemoDeviceId ? memoryMemoStore() : new CombinationMemoStore())
  }, [api, authentication, controller, state.scope, auth.publicDemoDeviceId])
  const cardioScope = auth.status === 'authenticated' && !state.revalidatingScope && state.scope?.userId === auth.userId ? state.scope : null
  const [cardioChoices, setCardioChoices] = useState<{ key: string; values: CardioActivity[]; verified: boolean } | null>(null)
  const cardioKey = cardioScope ? cardioScope.userId + ':' + cardioScope.dataGeneration : null
  if (cardioChoices && cardioChoices.key !== cardioKey) setCardioChoices(null)
  const [catalogScope, setCatalogScope] = useState<string | null>(null)
  if (catalogOpen && cardioKey && catalogScope !== cardioKey) setCatalogScope(cardioKey)
  const activities = cardioKey && cardioChoices?.key === cardioKey ? cardioChoices.values : []
  const cardioChoicesReady = cardioChoices?.key === cardioKey && cardioChoices?.verified
  useEffect(() => {
    if (!accountReady || !cardioScope || !cardioKey || cardioChoicesReady) return
    const abort = new AbortController()
    void api.cardioChoices(cardioScope.userId, abort.signal).then(values => {
      if (!abort.signal.aborted) setCardioChoices({ key: cardioKey, values, verified: true })
    }).catch(error => {
      if (abort.signal.aborted) return
      setCardioChoices(previous => previous?.key === cardioKey ? previous : { key: cardioKey, values: [], verified: false })
      controller.invalidateScope(error)
    })
    return () => abort.abort()
  }, [api, cardioScope, cardioKey, cardioChoicesReady, controller, accountReady])
  const [visit, setVisit] = useState({ tab, home: 0, routines: tab === 'routines', history: tab === 'history' })
  if (visit.tab !== tab) setVisit({ tab, home: visit.home + Number(tab === 'home'),
    routines: visit.routines || tab === 'routines', history: visit.history || tab === 'history' })
  const routineVersions = state.data?.routines.map(r => r.id + ':' + r.version).join(',')
  const dataRevision = [state.recordsRevision, routineVersions].join('|')
  const overviewRevision = [dataRevision, state.overviewRevision].join(':')
  // Saving a set cannot change the schedule, the deload state or past records.
  const settledRecords = state.recordsRevision - state.progressSaves
  const training = useTrainingSchedule(authentication, cardioScope, [settledRecords, routineVersions, state.overviewRevision].join(':'), controller.invalidateScope,
    tabReadsEnabled, auth.accountOpen, auth.tier !== 'TEST' && !auth.publicDemoDeviceId)
  const period = training.period
  const periodDay = usePeriodDay(period)
  const periodKey = period ? [period.userId, period.dataGeneration, period.id].join(':') : null
  const deloadPlanKey = 'deload-plan:' + periodKey + ':' + tab
  const [planRoute, setDeloadPlanRoute] = useScreenHistory<DeloadPlanRoute>(deloadPlanKey, null)
  const deloadPlanRoute = planRoute && ['detail', 'edit', 'schedule', 'import', 'create'].includes(planRoute.page) ? planRoute : null
  const [generalPeriod, setGeneralPeriod] = useState<string | null>(null)
  const [preparingGeneral, setPreparingGeneral] = useState<string | null>(null)
  const [preparingDeload, setPreparingDeload] = useState<string | null>(null)
  const [deloadOpenIssue, setDeloadOpenIssue] = useState<{ period: string; message: string } | null>(null)
  const generalView = training.completionRestDay || !!periodKey && generalPeriod === periodKey
  const deloadView = period?.status === 'ACTIVE' && !generalView
  const [selectionMode, setSelectionMode] = useScreenHistory<string | null>('routine-selection:' + state.scope?.userId + ':' + state.scope?.dataGeneration, null)
  const selectionContext = deloadView ? periodKey : 'general'
  const bulkMode = {
    active: tab === 'routines' && selectionMode !== null && selectionMode === selectionContext,
    enter: () => setSelectionMode(selectionContext),
    exit: () => navigateBack(() => setSelectionMode(null, true)),
  }
  const deloadControls = useDeloadControls({ transport: authentication, scope: state.scope, training, revision: dataRevision,
    enabled: accountReady, onInvalid: controller.invalidateScope, current: deloadScopeCurrent, prepareTransition: prepareWorkoutPlanChange,
    onReturnHome: () => { if (tab !== 'home') void onNavigate?.('home', true) },
    readActive: async (scope, signal) => (await api.active(scope, signal)).session })
  const deloadLocked = !!deloadControls.busy || deloadControls.startUncertain || !!deloadControls.changeUncertain
  const deloadAttempt = state.attempt?.deloadPeriodId !== undefined
  const afterDeadline = !!period && !!periodDay && (period.status === 'ACTIVE' && periodDay.today > period.maximumEndDate
    || period.status === 'COMPLETED' && !!period.closedDate && periodDay.today > period.closedDate)
  const refreshTraining = training.refresh
  useEffect(() => {
    if (!accountReady || !afterDeadline) return
    const check = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return
      const online = controller.getSnapshot()
      const local = editor.current?.getSnapshot().workout
      if (online.active && !online.busy && local?.sessionId !== online.active.id) {
        void controller.refresh(false, 'overview')
      } else refreshTraining()
    }
    check()
    const timer = window.setInterval(check, 60_000)
    return () => window.clearInterval(timer)
  }, [accountReady, afterDeadline, controller, refreshTraining])
  const overviewSchedule = training.schedule
  const planningRevision = training.completionRestDay ? periodKey : null
  const sharedOverviewRevision = overviewSchedule ? JSON.stringify([overviewRevision, planningRevision, overviewSchedule.activeId, overviewSchedule.appliedVersion,
    overviewSchedule.presets.find(preset => preset.id === overviewSchedule.activeId)?.version]) : undefined
  const historyRefresh = useRef<(() => boolean) | null>(null)
  const [homeReadPending, setHomeReadPending] = useState(false)
  const [tabRefresh, setTabRefresh] = useState<{ scope: Scope | null; tab: 'home' | 'routines' } | null>(null)
  if (tabRefresh && (!accountReady || tabRefresh.scope !== state.scope ||
    !state.busy && !training.loading && (tabRefresh.tab !== 'home' || !state.data || !homeReadPending))) setTabRefresh(null)
  const allowNormalStart = training.canWrite && !deloadLocked
  const canStartFromHome = useRef(allowNormalStart)
  useLayoutEffect(() => { canStartFromHome.current = allowNormalStart }, [allowNormalStart])
  const reportTabReady = useCallback((ready: boolean, failed = false) => {
    onTabPrepared?.(ready, () => {
      const current = controller.getSnapshot()
      return current.userId === auth.userId && current.scope === state.scope && !current.revalidatingScope
        && (!current.scope || !retiredWorkoutScope(current.scope))
        && (preparingTab !== 'history' || !blocksHistory(current))
    }, failed)
  }, [onTabPrepared, controller, auth.userId, state.scope, preparingTab])
  const [permissionIssue, setPermissionIssue] = useState<string | null>(null)
  const [workoutRoute, setWorkoutRoute] = useScreenHistory<string | null>('workout-view:' + state.scope?.userId + ':' + state.scope?.dataGeneration, null)
  const [handoffEntry, setHandoffEntry] = useState<{ scope: Scope; id: string } | null>(null)
  const [handoffRoutine, setHandoffRoutine] = useScreenHistory<string | null>('workout-view:routine:' + state.scope?.userId + ':' + state.scope?.dataGeneration, null)
  const routineRoutes = useRoutineEditorRoutes(state.scope)
  const homeRoutineActions = useRef<HomeRoutineActions>(null)
  const [homeSetupPending, setHomeSetupPending] = useState(false)
  const homeSetupFlight = useRef(false)
  const [navigationIssue, setNavigationIssue] = useState(false)
  const [homeStartIssue, setHomeStartIssue] = useState<string | null>(null)
  const [homeAction, setHomeAction] = useState<'start' | 'retry' | 'resume' | null>(null)
  const [cancellingStart, setCancellingStart] = useState(false)
  const [entry, setEntry] = useState<{ scope: Scope; tab: AppTab; action: 'start' | 'retry' | 'resume'; id: string | null } | null>(null)
  const [openedEditor, setOpenedEditor] = useState<string | null>(null)
  const onEditorOpened = useCallback((session: Session) => setOpenedEditor(editorIdentity(session)), [])
  const [retainedEditor, setRetainedEditor] = useState<Session | null>(null)
  const [finishedHere, setFinishedHere] = useState<(Scope & {
    identity: string; id: string; workoutDate: string; routineId: string | null; performed: boolean; recordsRevision: number
  }) | null>(null)
  const observeSyncedSession = useCallback((server: Session, localFinish?: boolean) => {
    controller.observeSession(server)
    const { detail, recordsRevision } = controller.getSnapshot()
    if (localFinish && detail === server) {
      const { performedSets, cardioResults } = server.snapshot.state
      setFinishedHere({ identity: editorIdentity(server), id: server.id, userId: server.userId,
        dataGeneration: server.dataGeneration, workoutDate: server.workoutDate, routineId: server.initialPlan.routineId,
        performed: server.status === 'FINISHED' && !server.deloadPeriodId && !server.deletedAt
          && (performedSets.length > 0 || cardioResults.some(result => result.status === 'COMPLETED')),
        recordsRevision })
    }
  }, [controller])
  const [settledSummary, setSettledSummary] = useState<string | null>(null)
  const [recordOpening, setRecordOpening] = useState<{ key: string; id: string; origin: unknown; trigger?: HTMLElement } | null>(null)
  const latestRecordRequest = useRef<typeof recordOpening>(null)
  const recordFeedback = useSuccessToast(accountReady ? 'record-open:' + tab : null)
  const showRecordFeedback = recordFeedback.show
  // This reason must survive the return from another tab to HOME.
  const closedFeedback = useSuccessToast(state.scope ? 'workout-closed:' + state.scope.userId : null)
  const showClosedFeedback = closedFeedback.show
  const bootstrapRecovery = useReadRecoveryToast(auth.status === 'authenticated' && !auth.accountOpen ? auth.userId + ':' + tab : null,
    state.status === 'loading' ? 'pending' : state.issue ? 'failed' : state.data ? 'ready' : 'pending')
  useLayoutEffect(() => {
    const cancel = () => { latestRecordRequest.current = null; setRecordOpening(null) }
    const unsubscribe = observeNavigation(cancel)
    window.addEventListener('popstate', cancel)
    return () => { unsubscribe(); window.removeEventListener('popstate', cancel) }
  }, [])
  if (!accountReady && recordOpening) setRecordOpening(null)
  const homeActionPending = useRef(false)
  async function runHomeAction(action: NonNullable<typeof homeAction>, run: () => Promise<void>) {
    if (homeActionPending.current) return
    homeActionPending.current = true
    setHomeAction(action)
    try { await run() }
    finally { homeActionPending.current = false; setHomeAction(null) }
  }
  const admitOffline = useCallback((workout: LocalWorkout) => {
    const allowed = () => {
      const a = authentication.getSnapshot(), s = controller.getSnapshot(), server = s.detail
      return a.status === 'authenticated' && !a.publicDemoDeviceId && a.pending === null && a.userId === workout.userId && s.scope?.dataGeneration === workout.dataGeneration
        && !!server && server.id === workout.sessionId && server.status === 'ACTIVE' && !server.deletedAt && server.writerEpoch === workout.writerEpoch && server.editorDeviceId === workout.editorDeviceId
    }
    const server = controller.getSnapshot().detail
    if (!server || !allowed()) return
    const key = editorIdentity(server)
    void Promise.resolve().then(() => {
      if (!allowed()) return
      offlineAccess.scope({ userId: workout.userId, dataGeneration: workout.dataGeneration })
      return offlineAccess.grant(workout, allowed)
    }).then(() => {
      if (allowed()) setPermissionIssue(issue => issue === key ? null : issue)
    }, () => {
      if (allowed()) setPermissionIssue(key)
    })
  }, [authentication, controller])
  useEffect(() => controller.connect(authentication), [controller, authentication])
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      const owner = authentication.getSnapshot().userId ?? authentication.getSnapshot().localWorkoutUserId
      const before = controller.getSnapshot().scope
      const scope = owner && workoutGenerationEvent(event, owner)
      // Another tab continued on a restored server. This tab still remembers the discarded records.
      if (scope && retiredWorkoutScope(scope)) { window.location.reload(); return }
      if (scope && before?.userId === owner && BigInt(scope.dataGeneration) > BigInt(before.dataGeneration)) {
        void controller.switchGeneration(scope, true)
      }
    }
    const visible = () => {
      if (document.visibilityState === 'visible' && authentication.getSnapshot().status === 'authenticated') {
        void controller.refreshWorkoutSettings('background')
      }
    }
    window.addEventListener('storage', changed)
    document.addEventListener('visibilitychange', visible)
    return () => {
      window.removeEventListener('storage', changed)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [authentication, controller])
  useEffect(() => {
    const scope = state.scope
    if (auth.status !== 'authenticated' || auth.pending !== null || !scope || scope.userId !== auth.userId) return
    try { offlineAccess.scope(scope) } catch { /* An active editor will check access again before admission. */ }
  }, [auth.status, auth.pending, auth.userId, state.scope])
  const localOnly = !!state.userId && auth.localWorkoutUserId === state.userId && state.detail?.status === 'ACTIVE' && state.detail.editorDeviceId === state.deviceId
  const visible = (localOnly || auth.status === 'authenticated' && auth.pending !== 'logout' && state.userId === auth.userId && !state.revalidatingScope) && !auth.accountOpen
  const retainOnlineViews = visible || (auth.accountOpen || auth.pending === 'logout') && auth.status === 'authenticated' && state.scope?.userId === auth.userId && !state.revalidatingScope
  const preserveDrafts = state.revalidatingScope || auth.offlineNetworkFailure && !!state.scope && state.scope.userId === auth.localWorkoutUserId
  const session = state.detail
  const publicDemo = !!auth.publicDemoDeviceId
  const [kept, setKept] = useState<{ scope: Scope; workouts: KeptWorkout[] }>()
  const [keptRevision, setKeptRevision] = useState(0)
  useEffect(() => {
    const scope = state.scope
    if (!scope || !scopeReady || publicDemo || !state.localReady || state.busy) return
    let current = true
    void store.keptWorkouts(scope).then(workouts => {
      if (current) setKept({ scope, workouts })
    }).catch(() => { /* A failed read cannot change the writer or the kept workouts. */ })
    return () => { current = false }
  }, [store, scopeReady, publicDemo, keptRevision, state.scope, state.localReady, state.busy, state.active?.writerEpoch, state.active?.id, state.detail?.status])
  const demoPaused = useDemoTimeLimit() === 'passed' ? demoTimePassed : undefined
  const demoWorkout = useDemoWorkout({ api, tab, data: state.data, activities, onNavigate, onCancelled: () => showClosedFeedback('체험 운동을 취소했어요.') })
  const preparingHome = preparingTab === 'home'
  const preparingHistory = preparingTab === 'history' && !training.schedulePending
  const initialReadFailed = !state.data && !!state.issue && state.status !== 'loading' && !state.revalidatingScope
  const routineRootReady = tabReadsEnabled && !!state.data && !state.busy && !training.loading && !training.busy
  const activeBlocksHistory = blocksHistory(state)
  const screenOwner = state.scope?.userId + ':' + state.scope?.dataGeneration
  const [recordScreen] = useScreenHistory<RecordScreen>('records:' + screenOwner, 'summary')
  const [routinePlan] = useScreenHistory<string | null>('routine-plan:' + screenOwner, null)
  const historyBlocked = tabReadsEnabled && activeBlocksHistory
  useLayoutEffect(() => {
    if (preparingTab === 'routines') reportTabReady((deloadView && !!period || routineRootReady) || initialReadFailed)
    if (preparingHome && !deloadView && !state.data) reportTabReady(initialReadFailed)
    if (preparingTab === 'history' && (!state.scope || historyBlocked || !preparingHistory)) {
      if (historyBlocked) {
        showRecordFeedback(activeHistoryMessage, 'info')
        reportTabReady(false, true)
      } else reportTabReady(initialReadFailed)
    }
  }, [preparingTab, preparingHome, preparingHistory, routineRootReady, initialReadFailed, historyBlocked, state.data, state.scope, reportTabReady, deloadView, period, showRecordFeedback])
  const generalReady = useCallback((ready: boolean) => {
    if (!ready || !periodKey || preparingGeneral !== periodKey || tab !== 'home') return
    setGeneralPeriod(periodKey)
    setPreparingGeneral(null)
  }, [periodKey, preparingGeneral, tab])
  if (preparingGeneral && (tab !== 'home' || !periodKey || !accountReady || state.active)) setPreparingGeneral(null)
  if (preparingDeload && (tab !== 'home' || preparingTab || preparingDeload !== periodKey || !accountReady || state.active || period?.status !== 'ACTIVE')) setPreparingDeload(null)
  if (generalPeriod && (!periodKey || !accountReady)) setGeneralPeriod(null)
  const editable = session?.status === 'ACTIVE' && !session.deletedAt && session.editorDeviceId === state.deviceId && state.copySaved && state.data
    && state.scope?.userId === session.userId && state.scope.dataGeneration === session.dataGeneration ? session : null
  const editableKey = editable && editorIdentity(editable)
  useEffect(() => {
    if (!visible || !editable || !takeWorkoutUpdateResume(editable) || workoutRoute === editable.id) return
    setWorkoutRoute(editable.id, true)
  }, [editable, visible, workoutRoute, setWorkoutRoute])
  if (editable && (!retainedEditor || editorIdentity(retainedEditor) !== editableKey)) setRetainedEditor(editable)
  else if (retainedEditor && (!state.scope || retainedEditor.userId !== state.scope.userId || retainedEditor.dataGeneration !== state.scope.dataGeneration || !session || session.id !== retainedEditor.id)) setRetainedEditor(null)
  // Opening the local editor does not take ownership of the visible route yet.
  const opening = entry && entry.scope === state.scope && entry.tab === tab &&
    (entry.id === null || entry.id === workoutRoute && editableKey && openedEditor !== editableKey) ? entry : null
  const closedWorkoutRoute = visible && session && (session.status !== 'ACTIVE' || !!session.deletedAt) && workoutRoute === session.id ? session : null
  const recentFinish = finishedHere?.userId === state.scope?.userId && finishedHere?.dataGeneration === state.scope?.dataGeneration ? finishedHere : null
  const handoff = closedWorkoutRoute && recentFinish?.identity === editorIdentity(closedWorkoutRoute) && !closedWorkoutRoute.deletedAt ? closedWorkoutRoute : null
  const [homeWorkout, setHomeWorkout] = useState<LocalWorkout | null>(null)
  if (homeWorkout && (!editable || homeWorkout.sessionId !== editable.id || homeWorkout.writerEpoch !== editable.writerEpoch
    || homeWorkout.editorDeviceId !== editable.editorDeviceId || homeWorkout.userId !== editable.userId || homeWorkout.dataGeneration !== editable.dataGeneration)) setHomeWorkout(null)
  const [retainedNames, setRetainedNames] = useState<{ key: string; exercises: StandardExercise[] } | null>(null)
  const nameUser = accountReady ? session?.userId : null
  const missingNames = JSON.stringify([...new Set(session?.snapshot.state.sessionExercises.filter(e => e.kind === 'WEIGHT'
    && !state.data?.exercises.some(d => d.id === e.standardExerciseId)
    && !session.initialPlan.weightExercises.some(p => p.sessionExerciseId === e.id)).map(e => e.standardExerciseId).filter((id): id is string => !!id) ?? [])].sort())
  const nameKey = [nameUser, session?.dataGeneration, missingNames].join(':')
  useEffect(() => {
    const ids: string[] = JSON.parse(missingNames)
    if (!nameUser || !ids.length) return
    const abort = new AbortController()
    void Promise.all(ids.map(id => api.exerciseDetail(nameUser, id, abort.signal))).then(exercises => {
      if (!abort.signal.aborted) setRetainedNames({ key: nameKey, exercises })
    }).catch(error => { if (!abort.signal.aborted && boundaryError(error)) controller.invalidateScope(error) })
    return () => abort.abort()
  }, [api, controller, nameUser, nameKey, missingNames])
  const sessionDefinitions = [...(state.data?.exercises ?? []), ...(retainedNames?.key === nameKey ? retainedNames.exercises : [])]
  const recordKey = 'record-detail:' + state.scope?.userId + ':' + state.scope?.dataGeneration
  const [recordCache, setRecordCache] = useState(() => ({ key: recordKey, entries: new Map<string, ClosedDisplay>() }))
  if (recordCache.key !== recordKey) setRecordCache({ key: recordKey, entries: new Map() })
  const recordList = useRef<HTMLDivElement>(null)
  const findRecordRow = useCallback((id: string) => Array.from(recordList.current?.querySelectorAll<HTMLElement>('[data-session-id]') ?? [])
    .find(row => row.dataset.sessionId === id), [])
  const getListVersion = useCallback((id: string) => findRecordRow(id)?.dataset.sessionVersion, [findRecordRow])
  const { route: recordRoute, open: openRecordRoute, back: backFromRecord } = useRecordDetailHistory(recordKey, tab)

  const pendingRecord = recordOpening?.key === recordKey && !workoutRoute ? recordOpening : null
  const recordId = handoff?.id ?? (!workoutRoute && (tab === 'home' || tab === 'history') ? recordRoute?.id ?? pendingRecord?.id : undefined)
  const summary = !!handoff || recordRoute?.summary === true
  const summaryIdentity = `${recordKey}:${recordId}`
  const summaryPending = !!handoff && settledSummary !== summaryIdentity
  const showSummaryWait = useDelayedPending(summaryPending)
  const detailOpening = !summary && !recordRoute && pendingRecord?.id === recordId ? pendingRecord : null
  // The local view is already read-only after confirmation; keep it mounted while the summary reads.
  const handoffEditor = handoff && state.data && retainedEditor && editorIdentity(handoff) === editorIdentity(retainedEditor) ? retainedEditor : null
  const localSession = editable ?? handoffEditor
  const recordFocused = !!recordId && !detailOpening
  const visibleSummary = visible && !localOnly && recordFocused && summary && !summaryPending ? summaryIdentity : null
  const summaryContent = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (visibleSummary) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [visibleSummary])
  const detailId = workoutRoute
  const detailAttempt = useRef<string | null>(null)
  useEffect(() => {
    if (!accountReady || detailAttempt.current !== detailId) detailAttempt.current = null
    if (detailId && accountReady && state.status === 'ready' && !state.busy
      && state.detail?.id !== detailId && detailAttempt.current !== detailId) {
      detailAttempt.current = detailId
      void controller.showDetail(detailId)
    }
  }, [detailId, accountReady, state.status, state.busy, state.detail?.id, controller])
  const otherEditor = session?.status === 'ACTIVE' && !session.deletedAt && !!state.deviceId && session.editorDeviceId !== state.deviceId
  const requestedHandoff = !!handoffEntry && handoffEntry.scope === state.scope && handoffEntry.id === workoutRoute
  const inHandoff = visible && !publicDemo && otherEditor && requestedHandoff && workoutRoute === session.id
  const showHandoffRoutine = inHandoff && handoffRoutine === session.id
  const focused = demoWorkout.open || inHandoff || visible && !opening && !!editable && (localOnly || workoutRoute === editable.id)
  const workoutContent = useRef<HTMLDivElement>(null)
  const newWorkout = focused && editableKey && entry?.action === 'start' && entry.scope === state.scope && entry.id === editable?.id
    ? editableKey : null
  useWorkoutMotion(workoutContent, newWorkout, '[data-swipe-current], [data-workout-warmup]', 'start')
  useWorkoutMotion(summaryContent, handoff ? visibleSummary : null, '[data-workout-summary-arrival]', 'arrival')
  const readOnlyId = inHandoff ? session.id : null
  const abandonedRoute = !!closedWorkoutRoute && !handoff || visible && otherEditor && workoutRoute === session.id && !requestedHandoff
  const autoClosedHere = closedWorkoutRoute?.status === 'AUTO_CLOSED' && !closedWorkoutRoute.deletedAt
    && closedWorkoutRoute.editorDeviceId === state.deviceId
  const cancelledHere = closedWorkoutRoute?.status === 'AUTO_CLOSED' && !!closedWorkoutRoute.deletedAt
    && closedWorkoutRoute.editorDeviceId === state.deviceId
  useLayoutEffect(() => {
    if (!abandonedRoute) return
    if (cancelledHere) showClosedFeedback('운동을 취소했어요. 기록은 남지 않아요.')
    if (autoClosedHere) showClosedFeedback('운동이 자동 마감됐어요. 서버에 저장된 기록까지만 남았어요.', 'warning')
    if (handoffRoutine) setHandoffRoutine(null, true)
    setWorkoutRoute(null, true)
    if (tab !== 'home') void onNavigate?.('home', true)
  }, [abandonedRoute, autoClosedHere, cancelledHere, showClosedFeedback, handoffRoutine, onNavigate, setHandoffRoutine, setWorkoutRoute, tab])
  if (handoffEntry && (!requestedHandoff || editable || closedWorkoutRoute)) setHandoffEntry(null)
  useEffect(() => {
    if (!accountReady || !readOnlyId) return
    const check = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && !controller.getSnapshot().busy) void controller.showDetail(readOnlyId)
    }
    const timer = window.setInterval(check, 15_000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', check)
    }
  }, [accountReady, readOnlyId, controller])
  const enteredWorkout = focused && entry?.id === workoutRoute ? workoutRoute : null
  useLayoutEffect(() => { if (enteredWorkout) window.scrollTo(0, 0) }, [enteredWorkout])
  const workoutLoading = visible && !opening && !!workoutRoute && !inHandoff && !abandonedRoute
    && (workoutRoute !== session?.id || session.status === 'ACTIVE' && !editable)
  const preparingDeloadHome = !!periodKey && (preparingHome && deloadView || preparingDeload === periodKey)
  const periodRecords = useDeloadRecords(deloadControls.api, statistics, state.scope, period, training.periodReadVersion, String(state.recordsRevision),
    tabReadsEnabled && (preparingDeloadHome || !recordFocused && !focused && !workoutLoading &&
      (tab === 'home' || tab === 'routines' || tab === 'history' || preparingTab === 'history')),
    tabReadsEnabled && (preparingDeloadHome || tab === 'home' && deloadView) ? periodDay?.today : undefined,
    tabReadsEnabled && (tab === 'history' || preparingTab === 'history'), controller.invalidateScope)
  const { sessionsVerified, sessionFailed, retrySessions } = periodRecords
  const deloadHomeReady = routineRootReady && !!periodDay && training.protection === 'ACTIVE' && sessionsVerified && !!periodRecords.homeWeek
  const deloadHomeFailure = !training.loading && training.protection !== 'ACTIVE' ? training.issue
    : sessionFailed ? '디로딩 최근 운동을 불러오지 못했어요. 다시 선택해 주세요.'
    : periodRecords.homeWeekFailed ? '디로딩 일정을 불러오지 못했어요. 다시 선택해 주세요.' : undefined
  const { preparingStartHome, finishStartHome } = deloadControls
  useLayoutEffect(() => {
    if (tab === 'home' && !deloadControls.busy && preparingStartHome && (deloadHomeReady || deloadHomeFailure)) finishStartHome()
  }, [tab, preparingStartHome, deloadHomeReady, deloadHomeFailure, deloadControls.busy, finishStartHome])
  const deloadOpenFeedback = useReadErrorToast(deloadOpenIssue?.period === periodKey && tabReadsEnabled ? deloadOpenIssue?.message : undefined)
  const retryDeloadHome = () => {
    if (deloadOpenIssue?.period !== periodKey) return
    setDeloadOpenIssue(null)
    if (sessionFailed || periodRecords.homeWeekFailed) retrySessions()
    if (!training.loading && training.protection !== 'ACTIVE') refreshTraining()
  }
  if (preparingDeloadHome && periodKey && deloadHomeFailure && deloadOpenIssue?.message !== deloadHomeFailure) {
    setDeloadOpenIssue({ period: periodKey, message: deloadHomeFailure })
  }
  if (preparingDeload && (deloadHomeReady || deloadHomeFailure)) {
    if (deloadHomeReady) setGeneralPeriod(null)
    setPreparingDeload(null)
  }
  useLayoutEffect(() => {
    if (preparingHome && deloadView) reportTabReady(deloadHomeReady || initialReadFailed, !!deloadHomeFailure)
  }, [deloadHomeFailure, deloadHomeReady, deloadView, initialReadFailed, preparingHome, reportTabReady])
  const recordCalendarBands = useMemo(() => ({
    bands: deloadBands(periodRecords.history ?? [], period, periodDay?.today),
    ready: !!periodRecords.history && !periodRecords.hasMore && !periodRecords.historyFailed,
    issue: periodRecords.historyFailed,
    pending: periodRecords.historyPending,
    accessLost: periodRecords.historyAccessLost,
    retry: periodRecords.moreHistory,
  }), [period, periodDay?.today, periodRecords.history, periodRecords.hasMore, periodRecords.historyFailed, periodRecords.historyPending, periodRecords.historyAccessLost, periodRecords.moreHistory])
  const deloadRecent = periodRecords.sessions?.slice().reverse().flatMap(session => {
    const row = deloadRecordRow(session)
    return row && !state.deletedRecords?.has(row.id) ? [row] : []
  }).slice(0, 3)
  const [recheckingWorkoutLoad, setRecheckingWorkoutLoad] = useState(false)
  const offlineMemoEditor = !localOnly && preserveDrafts && auth.pending !== 'logout' && !!auth.offlineNetworkFailure
    && auth.localWorkoutUserId === state.scope?.userId && tab === 'routines' && routineRoutes.editorRoute?.readOnly === false
  const homeRoutineFocused = tab === 'home' && !deloadView && routineRoutes.focused
  const homeScheduleOpen = homeRoutineFocused && routineRoutes.scheduleRoute?.type === 'assign'
  const homeCreateOpen = homeRoutineFocused && routineRoutes.editorRoute?.id === 'new'
  const readyHomePlan = useRef<{ scope: Scope; version: string | null } | null>(null)
  const homeReturn = useRef<{ scope: Scope; resolve: (ready: boolean) => void } | null>(null)
  const [homeScheduleTarget, setHomeScheduleTarget] = useState<{ scope: Scope; version: string | null; failed: boolean }>()
  const [homeScheduleReturning, setHomeScheduleReturning] = useState(false)
  const [homeSetupChoice, setHomeSetupChoice] = useState<{ scope: Scope; id: string }>()
  if (homeSetupChoice && (homeSetupChoice.scope !== state.scope || tab !== 'home' || deloadView)) setHomeSetupChoice(undefined)
  const [unverifiedRoutineList, setUnverifiedRoutineList] = useState<{ scope: Scope; before: NonNullable<OnlineState['data']>['routines'] }>()
  const routinesStale = !!unverifiedRoutineList && unverifiedRoutineList.scope === state.scope && unverifiedRoutineList.before === state.data?.routines
  if (unverifiedRoutineList && !routinesStale) setUnverifiedRoutineList(undefined)
  const [creationRead, setCreationRead] = useState<{ scope: Scope; timedOut: boolean }>()
  const creationReady = useRef<(() => void) | undefined>(undefined)
  const preparingCreationHome = !!creationRead && creationRead.scope === state.scope && homeCreateOpen
  if (creationRead && (creationRead.scope !== state.scope || tab !== 'home' || !homeCreateOpen && !creationRead.timedOut)) setCreationRead(undefined)
  const reportCreationHomeReady = useCallback((ready: boolean) => {
    if (!ready) return
    creationReady.current?.()
    setCreationRead(current => current?.timedOut ? undefined : current)
  }, [])
  async function prepareHomeCreation(scope: Scope, id: string, signal: AbortSignal) {
    const origin = window.history.state?.overloadNavigation
    const current = () => !signal.aborted && deloadScopeCurrent(scope) && window.history.state?.overloadNavigation === origin
    if (!current()) return false
    const latest = controller.getSnapshot()
    if (latest.data && latest.issue && !latest.data.routines.some(routine => routine.id === id)) {
      setUnverifiedRoutineList({ scope, before: latest.data.routines })
    }
    setCreationRead({ scope, timedOut: false })
    try {
      await readWithDeadline(signal, () => new Promise<void>(resolve => { creationReady.current = resolve }))
    } catch {
      if (current()) setCreationRead({ scope, timedOut: true })
    } finally { creationReady.current = undefined }
    return current()
  }
  const settleHomeReturn = useCallback((ready: boolean) => {
    const waiting = homeReturn.current
    if (!waiting) return
    homeReturn.current = null
    setHomeScheduleReturning(false)
    waiting.resolve(ready)
  }, [])
  const homePlanReady = useCallback((version: string | null) => {
    if (!state.scope) return
    readyHomePlan.current = { scope: state.scope, version }
    if (homeScheduleTarget?.scope === state.scope && scheduleVersionReady(version, homeScheduleTarget.version)) {
      setHomeScheduleTarget(undefined)
      settleHomeReturn(true)
    }
  }, [homeScheduleTarget, settleHomeReturn, state.scope])
  useLayoutEffect(() => {
    if (!homeScheduleOpen || !accountReady || homeReturn.current && homeReturn.current.scope !== state.scope) settleHomeReturn(false)
  }, [accountReady, homeScheduleOpen, settleHomeReturn, state.scope])
  useLayoutEffect(() => () => {
    const waiting = homeReturn.current
    if (waiting) { waiting.resolve(false); homeReturn.current = null }
  }, [])
  useEffect(() => {
    if (!homeScheduleTarget || homeScheduleTarget.failed || homeScheduleTarget.scope !== state.scope) return
    const timer = window.setTimeout(() => {
      setHomeScheduleTarget({ ...homeScheduleTarget, failed: true })
      settleHomeReturn(true)
    }, readDeadlineMs)
    return () => clearTimeout(timer)
  }, [homeScheduleTarget, settleHomeReturn, state.scope])
  function prepareHomeReturn(schedule: LiveSchedule) {
    const scope = controller.getSnapshot().scope
    if (!scope || !deloadScopeCurrent(scope)) return Promise.resolve(false)
    setHomeSetupChoice(undefined)
    if (readyHomePlan.current?.scope === scope && scheduleVersionReady(readyHomePlan.current.version, schedule.appliedVersion)) return Promise.resolve(true)
    setHomeScheduleTarget({ scope, version: schedule.appliedVersion, failed: false })
    setHomeScheduleReturning(true)
    return new Promise<boolean>(resolve => { homeReturn.current = { scope, resolve } })
  }
  const scheduleRecheck = homeScheduleTarget && homeScheduleTarget.scope === state.scope
    ? homeScheduleTarget.failed || !!training.issue && !training.loading ? 'failed' : 'pending' : undefined
  const routineEditor = offlineMemoEditor || visible && (deloadView
    ? (tab === 'home' || tab === 'routines') && (deloadPlanRoute?.page === 'edit' || deloadPlanRoute?.page === 'create') : homeRoutineFocused || tab === 'routines' && routineRoutes.focused)
  const shellFocused = routineEditor || demoWorkout.open || visible && (focused || workoutLoading || recordFocused || bulkMode.active)
  const catalogRead = usePageRead(accountReady && tab === 'settings' && !catalogOpen)
  const [loadedCatalog, setLoadedCatalog] = useState<{ scope: Scope; items: CatalogExercise[] }>()
  if (loadedCatalog && (!accountReady || loadedCatalog.scope !== state.scope)) setLoadedCatalog(undefined)
  const catalogFeedback = useSuccessToast(accountReady && tab === 'settings' && !catalogOpen ? 'settings-catalog' : null)
  const prepareCatalog = (open: () => void) => {
    const scope = state.scope
    if (!scope || !accountReady) return
    catalogFeedback.clear()
    if (loadedCatalog?.scope === scope) { open(); return }
    void catalogRead.read(signal => api.publicCatalog(scope.userId, signal), items => {
      if (controller.getSnapshot().scope !== scope) return
      setLoadedCatalog({ scope, items })
      open()
    }, error => {
      if (boundaryError(error)) controller.invalidateScope(error)
      else catalogFeedback.show(readFailure(error, '운동 목록을 불러오지 못했어요.'), 'error')
    })
  }
  const [manufacturerEditing, setManufacturerEditing] = useState(false)
  const manufacturerRouteKey = 'manufacturer-settings:' + state.scope?.userId + ':' + state.scope?.dataGeneration
  const [manufacturerRoute, setManufacturerRoute] = useScreenHistory<string | null>(manufacturerRouteKey, null)
  const manufacturerSource = useRef<HTMLButtonElement>(null)
  const previousManufacturerRoute = useRef<string | null>(null)
  const manufacturerShortcutOpen = !!manufacturerRoute && accountReady && !!state.data?.manufacturerPreferences
  const rememberManufacturerSource = useDetailReturn(manufacturerShortcutOpen ? manufacturerRoute : undefined, manufacturerRouteKey, { restoreScroll: true })
  const manufacturerFeedback = useSuccessToast(accountReady ? manufacturerRouteKey : null)
  const manufacturerRead = usePageRead(accountReady && !manufacturerOpen && !manufacturerShortcutOpen)
  useLayoutEffect(() => {
    const previous = previousManufacturerRoute.current
    previousManufacturerRoute.current = manufacturerRoute
    if (manufacturerRoute || !previous) return
    const trigger = manufacturerSource.current
    if (!trigger || trigger.id !== previous) return
    const frame = requestAnimationFrame(() => {
      if (trigger.isConnected && trigger.getClientRects().length && !trigger.closest('[hidden], [inert]') && !trigger.disabled
          && trigger.ariaExpanded === 'false') trigger.click()
    })
    return () => cancelAnimationFrame(frame)
  }, [manufacturerRoute])
  const prepareManufacturers = (open: () => void) => {
    const scope = state.scope
    if (!scope || !accountReady) return
    manufacturerFeedback.clear()
    void manufacturerRead.read(signal => controller.readManufacturerPreferences(scope, signal), () => {
      if (controller.getSnapshot().scope === scope) open()
    }, error => {
      if (boundaryError(error)) controller.invalidateScope(error)
      else manufacturerFeedback.show(readFailure(error, '제조사 설정을 불러오지 못했어요.'), 'error')
    })
  }
  const openManufacturerSettings = (trigger: HTMLButtonElement, close: () => void) => {
    prepareManufacturers(() => {
      if (!trigger.isConnected || trigger.closest('[hidden], [inert]') || trigger.ariaExpanded !== 'true') return
      rememberManufacturerSource(trigger)
      manufacturerSource.current = trigger
      close()
      setManufacturerRoute(trigger.id)
    })
  }
  const refreshTab = () => {
    if (tab === 'settings') {
      void controller.refreshWorkoutSettings('background')
      return
    }
    if (tab === 'history' && historyRefresh.current) {
      if (historyRefresh.current()) void controller.refreshWorkoutSettings('background')
      return
    }
    const latest = controller.getSnapshot()
    if (tabRefresh || latest.busy || training.busy || training.loading || homeActionPending.current) return
    if ((tab === 'home' || tab === 'routines') && latest.scope) setTabRefresh({ scope: latest.scope, tab })
    void controller.refreshWorkoutSettings('background')
    void controller.refresh(false, 'overview')
  }
  const canReload = async (paint: () => Promise<boolean>, mode: 'reload' | 'update' = 'reload') => {
    const before = controller.getSnapshot()
    const idle = (current: OnlineState) => current.scope === before.scope && current.status === 'ready' && !current.busy
      && !current.revalidatingScope && current.localReady && !current.active && !current.attempt && current.detail?.status !== 'ACTIVE'
      && !exitGuard.current && !training.hasPendingWrite() && !homeActionPending.current && !deloadLocked
    if (!before.scope || !idle(before) || !await paint() || !idle(controller.getSnapshot())) return false
    // The update path has already checked durable work across every local account and generation.
    if (mode === 'reload' && (await store.attempt(before.scope) || await store.hasPendingWorkoutWrites(before.scope))) return false
    return idle(controller.getSnapshot())
  }
  const hasPendingLogout = async () => {
    if (publicDemo) return false
    const workout = controller.getSnapshot()
    const local = editor.current?.getSnapshot()
    if (!workout.scope || local?.pending || local?.unsavedDrafts || local && hasPendingWorkoutSave(local.workout) || deloadLocked) return true
    return !!await store.attempt(workout.scope) || await store.hasPendingWorkoutWrites(workout.scope)
  }
  function deloadScopeCurrent(scope: Scope) {
    const account = authentication.getSnapshot(), snapshot = controller.getSnapshot()
    return account.status === 'authenticated' && account.pending === null && account.userId === scope.userId
      && snapshot.scope?.userId === scope.userId && snapshot.scope.dataGeneration === scope.dataGeneration
      && !account.accountOpen && !snapshot.revalidatingScope && !retiredWorkoutScope(scope)
  }
  async function prepareWorkoutPlanChange(scope: Scope) {
    const ready = () => deloadScopeCurrent(scope) && !controller.getSnapshot().busy && !training.hasPendingWrite() && !homeActionPending.current
    if (!ready()) return false
    const local = editor.current?.getSnapshot()
    if (local?.pending || local?.unsavedDrafts || local && hasPendingWorkoutSave(local.workout)) return false
    const [attempt, pending] = await Promise.all([store.attempt(scope), store.hasPendingWorkoutWrites(scope)])
    return !attempt && !pending && ready()
  }
  const protectLogout = async (mode: LogoutMode, submit: () => Promise<boolean>) => {
    const before = authentication.getSnapshot()
    const initialScope = controller.getSnapshot().scope
    if (before.status !== 'authenticated' || !before.userId || before.pending !== null) return false
    if (before.publicDemoDeviceId) return submit()
    const { scope } = initialScope ? { scope: initialScope } : await api.readBootstrapScope(before.userId, AbortSignal.timeout(10_000))
    const current = () => {
      const account = authentication.getSnapshot(), workspace = controller.getSnapshot()
      return account.status === 'authenticated' && account.pending === null && account.userId === scope.userId
        && (!workspace.scope || workspace.scope.userId === scope.userId && workspace.scope.dataGeneration === scope.dataGeneration)
    }
    return current() && protectWorkoutLogout({ api, store, scope, mounted: editor.current, mode, current, submit })
  }
  const requiredUpdateContext = () => {
    const { scope } = controller.getSnapshot(), owner = authentication.getSnapshot()
    const current = () => !!scope && authentication.getSnapshot() === owner && controller.getSnapshot().scope === scope
      && !retiredWorkoutScope(scope) && !homeActionPending.current && !training.hasPendingWrite() && !deloadLocked && navigator.onLine
    return scope && owner.status === 'authenticated' && owner.pending === null && owner.userId === scope.userId && current() ? { scope, current } : null
  }
  const updateEditor = () => editor.current?.isStopped() ? null : editor.current
  const prepareRequiredUpdate = async (stage: 'prepare' | 'verify') => {
    const context = requiredUpdateContext()
    if (!context) return false
    const { scope, current } = context
    if (stage === 'prepare') {
      const mounted = updateEditor()
      let flushed = true
      if (mounted) {
        flushed = await mounted.flushDrafts()
        if (!current()) return false
        if (flushed) {
          await mounted.retrySync()
          await mounted.syncSettled()
        }
      }
      if (!current() || await memoSession?.flushLocal() === false) return false
      await controller.refresh()
      if (current() && controller.getSnapshot().readIssue && navigator.onLine) await controller.refresh()
      if (current() && controller.getSnapshot().localReady && !controller.getSnapshot().issue) {
        const { active, deviceId } = controller.getSnapshot()
        if (deviceId) for (const key of await store.workoutKeysForRequiredUpdate(scope, deviceId)) {
          if (!current() || active?.id === key.sessionId && active.writerEpoch === key.writerEpoch && active.editorDeviceId === deviceId) continue
          const known = active?.id === key.sessionId ? active
            : await api.detail(scope, key.sessionId, AbortSignal.timeout(5000)).catch(() => null)
          if (current() && known && (known.status !== 'ACTIVE' || known.deletedAt
            || BigInt(known.writerEpoch) > BigInt(key.writerEpoch))) await store.saveSession(scope, known)
        }
        for (const write of await store.pendingClosedWrites(scope)) {
          const checked = await readWithDeadline(AbortSignal.timeout(5000), async signal => {
            const [server, changes] = await Promise.all([api.detail(scope, write.sessionId, signal), api.changes(scope, write.sessionId, signal)])
            return server.status !== 'ACTIVE' && server.version === changes.version
              && (write.ack === true || closedWriteFact(write, server, changes))
          }).catch(() => false)
          if (checked && current()) await store.saveClosedWrite({ ...write, status: 'CONFIRMED' }, write, current)
        }
      }
      await updateEditor()?.settled()
      if (!flushed && updateEditor()?.getSnapshot().unsavedDrafts) return false
    }
    const latest = controller.getSnapshot()
    const mounted = updateEditor(), local = mounted?.getSnapshot()
    if (!current() || latest.status !== 'ready' || latest.busy || latest.issue || !latest.localReady || !latest.deviceId
      || local?.pending || local?.unsavedDrafts || await memoSession?.hasPendingUpdateData()) return false
    const edit = local?.workout && !local.workout.finish?.ack ? local.workout.editVersion : undefined
    const safe = await store.canResumeAfterRequiredUpdate(scope, latest.deviceId, latest.active, edit)
    const now = mounted?.getSnapshot(), workspace = controller.getSnapshot()
    const validated = safe && current() && workspace.active === latest.active && workspace.deviceId === latest.deviceId
      && workspace.status === 'ready' && workspace.localReady && !workspace.busy && !workspace.issue && updateEditor() === mounted
      && !now?.pending && !now?.unsavedDrafts && now?.workout === local?.workout
    if (validated && stage === 'verify') rememberWorkoutUpdateResume(latest.active?.editorDeviceId === latest.deviceId ? latest.active : null)
    return validated
  }
  const updateRecovery = async (): Promise<UpdateRecovery | null> => {
    const context = requiredUpdateContext(), latest = controller.getSnapshot()
    if (!context || !latest.deviceId || !latest.localReady || latest.issue || latest.busy || latest.status !== 'ready'
      || await memoSession?.hasPendingUpdateData()) return null
    const { scope, current } = context, { active, deviceId } = latest
    const mounted = updateEditor(), initial = mounted?.getSnapshot()
    if (initial?.pending || initial?.unsavedDrafts || initial?.loading) return null
    if (await store.canResumeAfterRequiredUpdate(scope, deviceId, active)) return null
    const work = await store.recoveryForRequiredUpdate(scope, deviceId, active)
    if (!work || !current() || controller.getSnapshot() !== latest) return null
    if (work.kind === 'closed') {
      const server = await api.detail(scope, work.key[3], AbortSignal.timeout(5000)).catch(() => null)
      if (!server || server.status === 'ACTIVE' || !current()) return null
    }
    return { kind: work.kind, commit: async signal => {
      await mounted?.syncSettled()
      const allowed = () => {
        const local = mounted?.getSnapshot()
        return !signal.aborted && current() && controller.getSnapshot() === latest && updateEditor() === mounted
          && !local?.pending && !local?.unsavedDrafts && local?.workout?.editVersion === initial?.workout?.editVersion
      }
      if (!allowed()) return false
      const { session } = await api.active(scope, signal)
      if (session?.id !== active?.id || session?.version !== active?.version || session?.writerEpoch !== active?.writerEpoch
        || session?.editorDeviceId !== active?.editorDeviceId || !allowed()) return false
      if (!await store.discardForRequiredUpdate(scope, deviceId, active, work, allowed, signal)) return false
      if (work.kind === 'workout') mounted?.stop()
      return true
    } }
  }
  const checkUpdateBlock = async (): Promise<UpdateBlock | undefined> => {
    // A required release cannot wait for a workout that nothing keeps.
    if (demoWorkout.running && pwaSnapshot().kind !== 'required') return 'workout'
    const { scope } = controller.getSnapshot()
    const readBlock = (): UpdateBlock | undefined => {
      const workout = controller.getSnapshot(), account = authentication.getSnapshot()
      if (!scope || workout.scope !== scope || account.status !== 'authenticated' || account.userId !== scope.userId
        || account.pending || workout.revalidatingScope) return 'unknown'
      if (workout.active || workout.detail?.status === 'ACTIVE') return 'workout'
      if (workout.attempt || hasPendingWorkoutSave(homeWorkout)) return 'unsaved'
      if (!navigator.onLine || !workout.data || !workout.localReady || workout.busy || workout.issue) return 'unknown'
    }
    const block = readBlock()
    if (block || !scope) return block
    const [pending, memos] = await Promise.all([store.hasProtectedUpdateData(), memoSession?.hasPendingUpdateData()])
    return readBlock() ?? (pending || memos ? 'unsaved' : undefined)
  }
  const displayedWorkout = focused ? localSession ?? session : recordFocused && recordId
    ? recordCache.entries.get(recordId)?.server ?? (session?.id === recordId ? session : null) : null
  const overviewVisible = visible && !focused && !workoutLoading && !recordFocused
  const homeVisible = overviewVisible && tab === 'home' && !homeRoutineFocused && !homeImportOpen
  const deloadDetailVisible = homeVisible && deloadControls.detailOpen && !!state.scope
  const displayTheme: DisplayTheme = !demoWorkout.open && (displayedWorkout ? displayedWorkout.initialPlan.routineId === null
    : !!period && !period.returnedToGeneral && (!generalView || deloadDetailVisible)) ? 'deload' : 'normal'
  const deloadNavigation = deloadDetailVisible || overviewVisible && deloadView && !!deloadPlanRoute && (tab === 'home' || tab === 'routines')
  const generalRoutineWorkspaceVisible = overviewVisible && !deloadView && (tab === 'routines' || tab === 'home' && !deloadDetailVisible && !homeImportOpen)
  // Screens opened from a tab's main screen. The bottom menu belongs to the main screens only.
  const subScreen = overviewVisible && (tab === 'history' ? !!state.scope && !activeBlocksHistory && recordScreen !== 'summary'
    : tab === 'routines' && generalRoutineWorkspaceVisible && !!routinePlan)
  const currentWorkoutScope = auth.status === 'authenticated' && state.status === 'ready' && !state.revalidatingScope
    && state.scope?.userId === auth.userId && !retiredWorkoutScope(state.scope)
  const localDeviceId = auth.publicDemoDeviceId ?? (currentWorkoutScope && state.localReady ? state.deviceId : null)
  const activeEditor = demoWorkout.running ? localDeviceId : currentWorkoutScope && state.active?.status === 'ACTIVE' && !state.active.deletedAt ? state.active.editorDeviceId : null
  const guidePending = useCallback(async () => {
    const [writes, memos] = await Promise.all([store.hasProtectedUpdateData(), memoSession?.hasPendingUpdateData()])
    return writes || !!memos
  }, [store, memoSession])
  const guideExitGuard = useCallback(() => !!exitGuard.current || homeActionPending.current, [])
  const guides = useGuides({
    tab, state, snapshot: controller.getSnapshot, historyBlocked, schedule: training.schedule,
    normal: !deloadView && !deloadLocked && !(period?.status === 'ACTIVE' && generalView),
    root: overviewVisible && !routineRoutes.focused && !homeImportOpen && !deloadDetailVisible && !manufacturerShortcutOpen,
    blocked: !!guideBlocked || !!homeAction || !!homeStartIssue || !!navigationIssue || !!permissionIssue ||
      !!scheduleRecheck || !!training.issue || training.busy || training.hasPendingWrite() ||
      !!homeSetupPending || focused || recordFocused || workoutLoading || !!opening || hasPendingWorkoutSave(homeWorkout),
    guarded: guideGuard, pending: guidePending, exitGuard: guideExitGuard,
  })
  useImperativeHandle(actionsRef, () => ({ prepareGuideTab: guides.prepare, settleGuideTab: guides.settle, refreshTab, retryDeloadHome, canReload, prepareRequiredUpdate, updateRecovery, hasPendingLogout, protectLogout,
    resumeWorkout,
    switchWorkoutGeneration: async scope => {
      const cleaned = await controller.switchGeneration(scope)
      const settings = controller.getSnapshot().data?.settings
      return { cleaned, settings: settings?.userId === scope.userId && BigInt(settings.dataGeneration) >= BigInt(scope.dataGeneration)
        ? settings : undefined }
    },
    flushMemos: () => memoSession?.flushLocal() ?? Promise.resolve(true) }))
  const present = (content: ReactNode) => <ManufacturerPreferencesContext.Provider value={state.data?.manufacturerPreferences}>
    <ReadOnlyDetailContext.Provider value={period?.status === 'ACTIVE' && generalView && tab !== 'settings' && !deloadDetailVisible}>
    {renderShell ? renderShell(content, shellFocused || deloadNavigation || manufacturerShortcutOpen || manufacturerOpen && manufacturerEditing, routineEditor, prepareCatalog, checkUpdateBlock,
      activeEditor, prepareManufacturers, displayTheme, training.analysisPending, localDeviceId, subScreen, guides) : content}
    {guides.overlay}
    </ReadOnlyDetailContext.Provider>
  </ManufacturerPreferencesContext.Provider>
  const homeReady = auth.status === 'authenticated' && auth.pending !== 'restore' && tab === 'home' && (
    visible && (focused || workoutLoading || recordFocused || deloadView && !!period && !!state.data &&
      (deloadHomeReady || !training.loading && !!deloadHomeFailure))
    || deloadDetailVisible && !training.loading
    || state.userId === auth.userId && !!state.issue && !state.data
  )
  useStartupReveal(homeReady, homeReady || settingsReloadReady && auth.pending !== 'restore' &&
    state.userId === auth.userId && state.status === 'ready' && !state.revalidatingScope)
  // The tab that opened the workout. Home is the default everywhere.
  const workoutOrigin = tab === 'routines' ? '루틴' : tab === 'settings' ? '설정' : undefined
  useEffect(() => {
    if (handoff && !summaryPending) void onNavigate?.('history', true, { [recordKey]: { id: handoff.id, summary: true, backLabel: (workoutOrigin ?? '홈') + '으로' } })
  }, [handoff, summaryPending, onNavigate, recordKey, workoutOrigin])
  const settingsVisible = accountReady && (restOpen || restAlertsOpen)
  useEffect(() => {
    if (settingsVisible) void controller.refreshWorkoutSettings()
  }, [settingsVisible, restOpen, restAlertsOpen, controller])
  useEffect(() => {
    const online = () => { void controller.refreshWorkoutSettings('background') }
    window.addEventListener('online', online)
    return () => window.removeEventListener('online', online)
  }, [controller])
  const fileScope = state.scope
  const homeManagementReady = accountReady && training.canWrite && !deloadLocked && !deloadAttempt && !state.busy
    && !state.active && !state.attempt && !state.readIssue && !state.revalidatingScope
  useEffect(() => {
    if (routineFileMode !== 'routine-export' || !accountReady || !fileScope || shellFocused) return
    const abort = new AbortController()
    void controller.refreshRoutineList(fileScope, abort.signal).catch(error => {
      if (!abort.signal.aborted && boundaryError(error)) void controller.refresh(true)
    })
    return () => abort.abort()
  }, [accountReady, controller, fileScope, routineFileMode, shellFocused])
  const fileCurrent = () => {
    const current = authentication.getSnapshot(), workspace = controller.getSnapshot()
    return !!fileScope && !retiredWorkoutScope(fileScope) && workspace.scope === fileScope && !workspace.revalidatingScope
      && current.status === 'authenticated' && current.userId === fileScope.userId && current.pending === null && !current.accountOpen
  }
  const manufacturerSettings = fileScope && state.data?.manufacturerPreferences &&
    <ManufacturerSettings key={fileScope.userId + ':' + fileScope.dataGeneration} manufacturers={state.data.manufacturers}
      preferences={state.data.manufacturerPreferences}
      backLabel={manufacturerShortcutOpen ? focused ? '운동 진행으로 돌아가기' : '루틴 편집으로 돌아가기' : undefined}
      onBack={manufacturerShortcutOpen ? guard => navigateBack(async () => {
        if (!guard || await guard()) setManufacturerRoute(null, true)
      }) : guard => onSettingsBack?.(guard)}
      onExitGuard={onRestExitGuard} onEditingChange={setManufacturerEditing}
      onRead={signal => controller.readManufacturerPreferences(fileScope, signal)}
      onSave={(base, all, ids, signal) => controller.saveManufacturerPreferences(fileScope, base.version, all, ids, signal)} />
  // These screens need the loaded workout data. Until it arrives they keep their heading, a retry and the way back.
  const waitingSettings = shellFocused || auth.status !== 'authenticated' ? undefined
    : deloadSettingsOpen && !accountReady ? '디로딩 설정'
      : manufacturerOpen && !(accountReady && manufacturerSettings) ? '사용 제조사 설정'
        : restAlertsOpen && !(state.data && state.userId === auth.userId) ? '휴식 타이머 알림' : undefined
  const settingsDetail = onSettingsBack && <>
    {waitingSettings && <><RecordSubpageHeader title={waitingSettings} backLabel="설정으로" onBack={onSettingsBack} />
      {state.issue ? <ReadError layout="page" title="설정을 불러오지 못했어요" details={state.issueDetails}
        action={<RefreshButton appearance="retry" loading={state.status === 'loading'} retryAt={state.retryAt} failure={state.issue} onRefresh={() => bootstrapRecovery.retry(() => void controller.refresh(true))} />} />
        : <LoadingSkeleton layout="detail" label="설정을 불러오고 있어요." />}</>}
    {deloadSettingsOpen && accountReady && !shellFocused && <DeloadAnalysisSettings key={state.scope?.userId + ':' + state.scope?.dataGeneration}
      training={training} controls={deloadControls} onBack={onSettingsBack} onExitGuard={onRestExitGuard} />}
    {manufacturerOpen && accountReady && !shellFocused && manufacturerSettings}
    {routineFileMode === 'routine-export' && !shellFocused &&
      <RoutineExportSettings key={fileScope?.userId + ':' + fileScope?.dataGeneration} active ready={accountReady} busy={state.busy} current={fileCurrent} loadIssue={state.issue}
        retryLoad={() => void controller.refresh()} onBack={onSettingsBack} onExitGuard={onRestExitGuard} routines={state.data?.routines}
        preview={fileScope && state.data ? { api, scope: fileScope, definitions: state.data.exercises, activities, manufacturers: state.data.manufacturers } : undefined}
        memoSession={memoSession} activitiesPending={!!cardioKey && cardioChoices?.key !== cardioKey}
        getRoutineVersion={id => controller.getSnapshot().data?.routines.find(routine => routine.id === id)?.version}
        onPreviewInvalid={controller.invalidateScope}
        exportFile={async (ids, include, signal) => {
          try { return await api.exportRoutines(fileScope!, ids, include, signal) }
          catch (error) {
            if (fileCurrent() && boundaryError(error)) void controller.refresh(true)
            if (fileCurrent() && (error as { code?: string })?.code === 'ROUTINE_NOT_FOUND') void controller.refreshRoutineList(fileScope!, signal).catch(() => {})
            throw error
          }
        }} />}
    {(fileScope || routineFileMode === 'routine-import') &&
      <RoutineImportSettings key={'routine-file:' + fileScope?.userId + ':' + fileScope?.dataGeneration}
        active={routineFileMode === 'routine-import' && !shellFocused} fromHome={homeImportOpen}
        ready={accountReady && (!homeImportOpen || homeManagementReady)} busy={state.busy} current={fileCurrent} loadIssue={state.issue}
        retryLoad={() => void controller.refresh()} generation={fileScope?.dataGeneration} onBack={onSettingsBack} onExitGuard={onRestExitGuard}
        onImported={homeImportOpen ? result => {
          const latest = controller.getSnapshot()
          if (!fileScope || !fileCurrent() || !latest.data) return
          setUnverifiedRoutineList({ scope: fileScope, before: latest.data.routines })
          setHomeSetupChoice({ scope: fileScope, id: result.routineIds[0] })
        } : undefined}
        importFile={async (body, count, signal) => {
          if (training.protection || deloadLocked) throw new WorkoutApiError('DELOAD_ACTIVE_PERIOD', 409)
          if (homeImportOpen && (!homeManagementReady || !fileScope || !await prepareWorkoutPlanChange(fileScope) || !fileCurrent()
            || controller.getSnapshot().active || controller.getSnapshot().attempt)) throw new WorkoutApiError('ACTIVE_SESSION_EXISTS', 409)
          return api.importRoutines(fileScope!, body, count, signal)
        }}
        refreshRoutines={async signal => {
          await readWithDeadline(signal, read => controller.refreshRoutineList(fileScope!, read))
          if (fileCurrent()) void controller.readManufacturerPreferences(fileScope!, signal).catch(error => {
            if (fileCurrent() && boundaryError(error)) controller.invalidateScope(error)
          })
        }} onGenerationChange={() => void controller.refresh(true)} />}
    {restOpen && !shellFocused && <RestSettings key={'rest-settings:' + state.userId + ':' + state.scope?.dataGeneration}
    settings={state.userId === auth.userId && !state.revalidatingScope ? state.data?.settings : undefined} hidden={auth.status !== 'authenticated'} busy={!accountReady || state.busy} loadIssue={state.issue}
    onBack={onSettingsBack} onRequest={controller.requestWorkoutSettings} onRetry={() => void controller.refresh()} onExitGuard={onRestExitGuard} />}
    {restAlertsOpen && !shellFocused && state.data && state.userId === auth.userId &&
      <AccountRestAlertSettings key={state.userId + ':' + state.scope?.dataGeneration}
        settings={state.data.settings} hidden={auth.status !== 'authenticated' || !!state.revalidatingScope}
        locked={!accountReady || state.busy} onRequest={controller.requestWorkoutSettings}
        onBack={onSettingsBack} onExitGuard={onRestExitGuard} />}
    {(catalogOpen || cardioKey && catalogScope === cardioKey) && <PublicCatalog key={'public-catalog:' + cardioKey} api={api} userId={cardioScope?.userId ?? null}
      active={!localOnly && !shellFocused && tab === 'settings' && catalogOpen} enabled={accountReady} prefetched={loadedCatalog?.scope === state.scope ? loadedCatalog?.items : undefined} onInvalid={controller.invalidateScope} onBack={onSettingsBack} />}</>
  if (!retainOnlineViews && !preserveDrafts) return present(auth.status === 'authenticated' && auth.pending === null && !auth.accountOpen && tab === 'home'
    ? <HomeStartup /> : settingsDetail)
  const flush = async () => {
    const before = controller.getSnapshot(), guard = exitGuard.current
    const saved = await (guard?.() ?? Promise.resolve(true))
    const latest = controller.getSnapshot(), account = authentication.getSnapshot()
    const current = latest.userId === before.userId && latest.scope?.dataGeneration === before.scope?.dataGeneration
      && latest.detail?.id === before.detail?.id && latest.detail?.writerEpoch === before.detail?.writerEpoch && exitGuard.current === guard
      && account.pending !== 'logout' && (account.userId === before.userId || account.localWorkoutUserId === before.userId)
    if (current) setNavigationIssue(!saved)
    return saved && current
  }
  const navigate = async (next: AppTab) => onNavigate ? onNavigate(next) : flush()
  async function openHomeSetup(action: 'create' | 'schedule' | 'importFile', trigger: HTMLButtonElement) {
    const scope = state.scope
    const origin = window.history.state?.overloadNavigation
    if (!scope || publicDemo || !homeVisible || !homeManagementReady || homeSetupFlight.current || !navigator.onLine) return
    homeSetupFlight.current = true
    setHomeSetupPending(true)
    try {
      const ready = await prepareWorkoutPlanChange(scope)
      const latest = controller.getSnapshot()
      if (window.history.state?.overloadNavigation !== origin || !deloadScopeCurrent(scope)) return
      if (!ready || latest.active || latest.attempt || !navigator.onLine) {
        recordFeedback.show('저장할 운동이 있는지 확인한 뒤 다시 시도해 주세요.', 'warning')
        return
      }
      if (action !== 'schedule' && latest.data?.routines.length !== 0) return
      if (action === 'importFile') onHomeImport?.(trigger)
      else homeRoutineActions.current?.[action](trigger)
    } catch {
      if (window.history.state?.overloadNavigation === origin) recordFeedback.show('운동 저장 상태를 확인하지 못했어요. 다시 시도해 주세요.', 'error')
    } finally {
      homeSetupFlight.current = false
      setHomeSetupPending(false)
    }
  }
  const openHistory = () => {
    if (blocksHistory(controller.getSnapshot())) {
      recordFeedback.show(activeHistoryMessage, 'info')
      return
    }
    void onNavigate?.('history', false, { ['records:' + state.scope?.userId + ':' + state.scope?.dataGeneration]: 'history' })
  }
  const openRecord = async (id: string) => {
    const entry = window.history.state?.overloadNavigation
    const active = document.activeElement
    const row = findRecordRow(id)
    const trigger = row ?? (active instanceof HTMLElement && active.matches('button, a[href]') ? active : undefined)
    const request = { key: recordKey, id, origin: entry, trigger }
    latestRecordRequest.current = request
    recordFeedback.clear()
    if (!accountReady || !await flush()) return
    if (window.history.state?.overloadNavigation === entry && latestRecordRequest.current === request) {
      const version = getListVersion(id)
      const cached = recordCache.entries.get(id)
      if (matchesRecordCache(cached, state.scope, id, version, controller.getSnapshot().detail)) {
        setRecordOpening(null)
        openRecordRoute(id, trigger)
      } else {
        recordCache.entries.delete(id)
        setRecordOpening(request)
      }
    }
  }
  async function resume() {
    const origin = window.history.state?.overloadNavigation
    const id = state.active?.id
    if (!id || !await flush() || window.history.state?.overloadNavigation !== origin) return
    const settings = controller.refreshWorkoutSettings()
    const confirmed = await controller.showDetail(id)
    await settings
    const latest = controller.getSnapshot(), detail = latest.detail
    if (window.history.state?.overloadNavigation !== origin || !latest.scope || !latest.deviceId
      || detail?.id !== id || detail.status !== 'ACTIVE' || detail.deletedAt) return
    if (detail.editorDeviceId !== latest.deviceId) {
      if (!confirmed) return
      setHandoffEntry({ scope: latest.scope, id })
    }
    setEntry({ scope: latest.scope, tab, action: 'resume', id })
    setWorkoutRoute(id)
  }
  async function resumeWorkout() {
    if (demoWorkout.running) demoWorkout.resume()
    else await runHomeAction('resume', resume)
  }
  const startWorkout = async (deload?: DeloadStartPlan | 'retry', settings = controller.refreshWorkoutSettings()) => {
    const origin = window.history.state?.overloadNavigation
    const initial = controller.getSnapshot()
    if (!initial.scope) return
    const opening = { scope: initial.scope, tab, action: initial.attempt ? 'retry' as const : 'start' as const, id: null }
    setEntry(opening)
    await settings
    if (controller.getSnapshot().scope === opening.scope && window.history.state?.overloadNavigation === origin) await controller.start(deload)
    const latest = controller.getSnapshot()
    if (window.history.state?.overloadNavigation === origin && latest.scope === opening.scope && latest.detail?.status === 'ACTIVE' && latest.copySaved) {
      setEntry({ ...opening, id: latest.detail.id })
      setWorkoutRoute(latest.detail.id)
    } else setEntry(value => value === opening ? null : value)
  }
  const startDeload = (plan: SavedPlan) => runHomeAction('start', async () => {
    const { scope, active, attempt } = controller.getSnapshot()
    if (!scope || period?.status !== 'ACTIVE' || training.protection !== 'ACTIVE' || training.loading || deloadLocked
      || active || attempt || !await prepareDeloadTransitionForStart(scope) || !await flush() || !deloadScopeCurrent(scope)) return
    await startWorkout({ periodId: period.id, planId: plan.id, version: plan.version, date: plan.plannedDate, timeZone: period.timeZone })
  })
  const cancelStart = async () => {
    if (cancellingStart) return
    setCancellingStart(true)
    try {
      const result = await controller.cancelStart()
      if (result) showRecordFeedback(result === 'cancelled' ? '운동 시작을 취소했어요.' : '운동이 이미 시작됐어요. 이어서 진행해 주세요.', result === 'cancelled' ? 'success' : 'info')
      else if (controller.getSnapshot().startUnconfirmed) showRecordFeedback('시작 상태를 확인하지 못해 취소하지 않았어요. 연결을 확인하고 다시 시도해 주세요.', 'error')
    } finally { setCancellingStart(false) }
  }
  const retryDeloadStart = () => runHomeAction('retry', () => startWorkout('retry'))
  async function prepareDeloadTransitionForStart(scope: Scope) {
    if (!deloadScopeCurrent(scope) || training.hasPendingWrite() || controller.getSnapshot().busy) return false
    return !await store.hasPendingWorkoutWrites(scope) && deloadScopeCurrent(scope)
  }
  const leaveWorkout = () => navigateBack(() => { void (async () => {
    if (await flush()) setWorkoutRoute(null, true)
  })() })
  const recheckWorkoutSession = async (id: string) => {
    const previous = controller.getSnapshot()
    const route = window.history.state?.overloadNavigation
    if (previous.busy || !accountReady || !await flush()) return null
    const current = controller.getSnapshot()
    if (current.scope !== previous.scope || window.history.state?.overloadNavigation !== route) return null
    return controller.showDetail(id)
  }
  const authorized = () => {
    const a = authentication.getSnapshot(), s = controller.getSnapshot()
    return a.pending !== 'logout' && !!session && !retiredWorkoutScope(session) && s.scope?.dataGeneration === session.dataGeneration && s.detail?.id === session.id
      && s.detail.writerEpoch === session.writerEpoch && s.detail.editorDeviceId === session.editorDeviceId && s.detail.status === 'ACTIVE'
      && (a.status === 'authenticated' && a.userId === session.userId || a.localWorkoutUserId === session.userId)
  }
  const starting = opening !== null && opening.action !== 'resume'
  const homeActive = demoWorkout.running ?? state.active
  const activeDeloadHome = deloadView
  const prepareGeneral = activeDeloadHome && preparingGeneral === periodKey
  const deloadHeader = <HomeTrainingHeader analysis={training.analysis} analysisPending={training.analysisPending} protection={training.completionRestDay ? null : period?.status ?? training.protection}
    day={periodDay?.day} generalView={generalView} onOpen={accountReady && (!state.active || !!period && state.active.deloadPeriodId === period.id) ? deloadControls.open : undefined}
    opening={deloadControls.opening} pending={prepareGeneral || !!preparingDeload || deloadLocked}
    onToggle={period?.status === 'ACTIVE' && periodKey && !state.active ? () => {
      if (generalView) { retryDeloadHome(); setPreparingDeload(periodKey) }
      else setPreparingGeneral(periodKey)
    } : undefined}
    onReturn={period?.status === 'COMPLETED' && period.endReason === 'MANUAL_COMPLETION' && !period.returnedToGeneral && accountReady && !publicDemo
      ? () => void deloadControls.returnToGeneral(period) : undefined} />
  const keptNotice = scopeReady && !publicDemo && kept && kept.scope === state.scope && !focused && tab === 'home' &&
    <KeptWorkouts store={store} scope={kept.scope} workouts={kept.workouts} definitions={state.data?.exercises ?? []}
      onChanged={() => setKeptRevision(value => value + 1)} />
  const historyVisible = overviewVisible && tab === 'history'
  const workoutNavigationIssue = navigationIssue ? workoutNavigationFailure : undefined
  const workoutPermissionIssue = editable && localSession?.status === 'ACTIVE' && !summaryPending &&
    permissionIssue === editorIdentity(localSession) ? workoutPermissionFailure : undefined
  return present(<>
    <div hidden={manufacturerShortcutOpen} inert={manufacturerShortcutOpen} style={manufacturerShortcutOpen ? undefined : { display: 'contents' }}>
    <OpenManufacturerSettingsContext.Provider value={accountReady && !localOnly && !publicDemo ? openManufacturerSettings : undefined}>
    <CombinationMemoProvider session={memoSession} online={auth.status === 'authenticated' && auth.pending === null
    && auth.userId === state.scope?.userId && !state.revalidatingScope}><SearchExerciseDetails api={localOnly ? undefined : api} userId={state.scope?.userId}
      enabled={accountReady || localOnly && focused} onInvalid={controller.invalidateScope} workout={focused}>
    <Toast toast={deloadOpenFeedback.toast} onDismiss={deloadOpenFeedback.dismiss} />
    {state.revalidatingScope && state.issue && !waitingSettings && <ReadError layout="page" title="운동 정보를 불러오지 못했어요" details={state.issueDetails}
      action={<RefreshButton appearance="retry" loading={state.status === 'loading'} retryAt={state.retryAt} failure={state.issue} onRefresh={() => bootstrapRecovery.retry(() => void controller.refresh(true))} />} />}
    {visible && !localSession && workoutNavigationIssue && <StatusNotice error>{workoutNavigationIssue}</StatusNotice>}
    <div ref={tab === 'home' && !activeDeloadHome ? recordList : undefined} data-tab-overview hidden={!homeVisible || activeDeloadHome || deloadDetailVisible}>{retainOnlineViews && !localOnly && (state.scope && state.data ? <HomePanel
      key={'home:' + state.scope.userId + ':' + state.scope.dataGeneration} scope={state.scope} routines={state.data.routines} api={api} training={training} statistics={statistics} visit={visit.home}
      enabled={accountReady || preparingHome && tabReadsEnabled} visible={(!activeDeloadHome || prepareGeneral) && (homeVisible || preparingHome || homeScheduleOpen || homeImportOpen || preparingCreationHome || summary)}
      startupHome={homeVisible && !activeDeloadHome && !deloadDetailVisible} deletedRecords={state.deletedRecords} recentFinish={recentFinish ?? undefined}
      recordsRevision={state.recordsRevision} homeVisit={visit.home + Number(preparingHome && tab !== 'home')}
      routinesStale={routinesStale} routinesLoading={state.status === 'loading'} scheduleRecheck={scheduleRecheck ?? (creationRead?.timedOut ? 'failed' : undefined)}
      regularSetup={publicDemo ? undefined : { blocked: !homeManagementReady || !navigator.onLine, pending: homeSetupPending, registered: homeSetupChoice?.id,
        create: trigger => void openHomeSetup('create', trigger), importFile: trigger => void openHomeSetup('importFile', trigger),
        schedule: trigger => void openHomeSetup('schedule', trigger) }} onPlanReady={homePlanReady}
      deloadHeader={deloadHeader} notice={!activeDeloadHome && keptNotice} deloadBlocked={deloadLocked || deloadAttempt}
      recentSessionScope={period?.status === 'ACTIVE' ? 'GENERAL' : undefined}
      generalRecordsOnly={!!period && period.status !== 'ACTIVE'}
      refreshKey={[overviewRevision, planningRevision].join('|')} sharedOverviewRevision={sharedOverviewRevision} active={starting ? null : homeActive} progress={!starting && homeActive ? activeWorkoutProgress(homeActive, demoWorkout.running ? demoWorkout.workout : homeWorkout, state.data.exercises) : undefined}
      guides={guides} onReadPending={setHomeReadPending} onNavigationReady={creationRead ? reportCreationHomeReady : prepareGeneral ? generalReady : preparingHome && !deloadView ? reportTabReady : undefined} tabRefreshing={tabRefresh?.tab === 'home'} onRefreshRoutines={() => void controller.refresh(false, 'overview')}
      routineRefreshes={state.routineRefreshes} onRetryRoutineRefresh={controller.retryRoutineRefresh}
      attempt={!deloadAttempt && (starting ? opening.action === 'retry' : state.attempt !== null)} busy={state.busy} localReady={state.localReady} localIssue={state.localIssue} action={opening?.action ?? homeAction}
      onCancelStart={() => void cancelStart()} cancellingStart={cancellingStart} startUnconfirmed={state.startUnconfirmed} issueDetails={homeStartIssue ? undefined : state.issueDetails} retryAt={state.retryAt}
      startIssueTone={homeStartIssue || state.issueCode === 'ROUTINE_VERSION_CONFLICT' ? 'warning' : undefined}
      startPaused={demoPaused} issue={homeStartIssue ?? (state.readIssue ? null : state.issue)} readIssue={state.readIssue ? state.issue : null}
      onInvalid={controller.invalidateScope} onHistory={openHistory} onNavigate={next => void navigate(next)} onOpen={id => void openRecord(id)}
      onOpenRoutine={(id, trigger) => homeRoutineActions.current?.detail(id, trigger)} onResume={() => void resumeWorkout()} onRetry={() => void runHomeAction('retry', startWorkout)}
      onStart={async routine => {
        const proceed = () => runHomeAction('start', async () => {
          const before = controller.getSnapshot(), origin = window.history.state?.overloadNavigation
          if (!canStartFromHome.current || before.busy || before.active || before.attempt || before.routineRefreshes.has(routine.id) || !await flush()) return
          setHomeStartIssue(null)
          const settings = controller.refreshWorkoutSettings()
          await controller.select(routine.id)
          const latest = controller.getSnapshot(), account = authentication.getSnapshot()
          if (latest.scope?.userId !== routine.userId || latest.scope.dataGeneration !== routine.dataGeneration || account.status !== 'authenticated' || account.pending !== null || account.userId !== routine.userId || latest.active || latest.attempt) return
          if (latest.selected?.id !== routine.id || window.history.state?.overloadNavigation !== origin) return
          if (latest.selected.version !== routine.version) { setHomeStartIssue('루틴이 변경됐어요. 다시 확인해 주세요.'); return }
          if (!canStartFromHome.current || latest.routineRefreshes.has(routine.id)) return
          if (publicDemo) {
            await settings
            demoWorkout.start(latest.selected)
          } else await startWorkout(undefined, settings)
        })
        guides.start(routine, publicDemo ? async () => { if (await demoWorkout.confirmStart()) await proceed() } : proceed)
      }} /> : state.issue ? <ReadError layout="page" title="홈을 불러오지 못했어요" details={state.issueDetails}
        action={<RefreshButton appearance="retry" loading={state.status === 'loading'} retryAt={state.retryAt} failure={state.issue} onRefresh={() => bootstrapRecovery.retry(() => void controller.refresh())} />}>
        {state.issueCode === 'WORKOUT_GENERATION_UNVERIFIED' && <RestoredServer busy={state.busy} onAdopt={adoptServer} />}
      </ReadError> : <HomeStartup />)}</div>
    {homeVisible && deloadControls.readIssue && !deloadDetailVisible && <StatusNotice error>{deloadControls.readIssue}</StatusNotice>}
    {homeVisible && deloadAttempt && !activeDeloadHome && !state.active && !deloadDetailVisible && <StatusNotice>
      <Button loading={homeAction === 'retry'} keepLabelDuringLoading onClick={() => void retryDeloadStart()}>{homeAction === 'retry' ? '확인 중' : '운동 시작 상태 확인'}</Button>
      <Button loading={cancellingStart} disabled={homeAction === 'retry'} onClick={() => void cancelStart()}>시작 취소</Button>
    </StatusNotice>}
    {homeVisible && !deloadDetailVisible && <DeloadStartRetry controls={deloadControls} />}
    {homeVisible && !deloadDetailVisible && <DeloadEndRetry controls={deloadControls} />}
    {homeVisible && !deloadDetailVisible && deloadControls.issue?.action === 'return' && <StatusNotice error>{deloadControls.issue.text}</StatusNotice>}
    {deloadDetailVisible && state.scope && <DeloadDetail key={state.scope.userId + ':' + state.scope.dataGeneration + ':' + !!period?.returnedToGeneral} scope={state.scope}
      controls={deloadControls} training={training} onInvalid={controller.invalidateScope} active={state.active} startHomeReady={deloadHomeReady || !!deloadHomeFailure}
      routineSource={state.data ? { api, routines: state.data.routines, exercises: state.data.exercises,
        manufacturers: state.data.manufacturers, activities, memoSession } : undefined}
      periodDay={periodDay ?? undefined} />}
    {homeVisible && !deloadDetailVisible && !publicDemo && !state.active && !state.attempt && period?.status === 'ACTIVE'
      && training.protection === 'ACTIVE' && periodDay && periodDay.day >= 8 && !afterDeadline &&
      <DeloadReminder key={periodKey} period={period} controls={deloadControls} onInvalid={controller.invalidateScope} />}
    {period?.status === 'ACTIVE' && periodDay && state.data && <div
      ref={tab === 'home' && activeDeloadHome ? recordList : undefined} data-tab-overview={!deloadPlanRoute || undefined}
      hidden={!deloadView || !overviewVisible || deloadDetailVisible || tab !== 'routines' && (tab !== 'home' || !activeDeloadHome)}>
      <DeloadPeriodPane key={periodKey} period={period} today={periodDay.today} tab={tab === 'routines' ? 'routines' : 'home'} header={deloadHeader} notice={activeDeloadHome && keptNotice} records={periodRecords} recordsRevision={state.recordsRevision}
        swapVisible={deloadView && overviewVisible && !deloadDetailVisible && tab === 'routines' && !state.attempt}
        route={deloadPlanRoute} setRoute={setDeloadPlanRoute} navigationKey={deloadPlanKey} generalSchedule={training.schedule}
        bulkMode={deloadView && tab === 'routines' ? bulkMode : undefined}
        publishPeriod={training.publishPeriod} refreshPeriod={training.refresh}
        generalSource={{ api, routines: state.data.routines, exercises: state.data.exercises, manufacturers: state.data.manufacturers, activities, memoSession }}
        serverActive={state.active} writable={accountReady && !publicDemo && training.protection === 'ACTIVE' && !training.loading}
        writePending={accountReady && !publicDemo && training.protection === 'ACTIVE' && training.loading}
        inheritedLock={state.busy || training.busy} exercises={state.data.exercises} activities={activities}
        manufacturers={state.data.manufacturers} controller={controller} controls={deloadControls} onRoutines={() => void navigate('routines')}
        onStart={!publicDemo && !state.attempt && state.localReady && !afterDeadline ? plan => void startDeload(plan) : undefined}
        onRetryStart={deloadAttempt ? () => void retryDeloadStart() : undefined} onCancelStart={() => void cancelStart()} cancellingStart={cancellingStart} action={homeAction}
        progress={state.active && !starting ? activeWorkoutProgress(state.active, homeWorkout, state.data.exercises) : undefined}
        onResume={() => void resumeWorkout()} onRefresh={refreshTab}
        onOpen={id => void openRecord(id)} onHistory={openHistory}
        startIssue={state.issue ?? (!training.loading && training.protection !== 'ACTIVE' ? training.issue : undefined)} recentRecords={deloadRecent} />
    </div>}
    {(!localOnly || preserveDrafts) && <div hidden={!offlineMemoEditor && (localOnly || !generalRoutineWorkspaceVisible)}>
      <WorkspaceView activities={activities} activitiesPending={!!cardioKey && cardioChoices?.key !== cardioKey} memoSession={memoSession} training={training} enabled={accountReady && (visit.routines || tab === 'home') && !deloadView} api={api} key={state.userId + ':' + (state.scope?.dataGeneration ?? 'checking')} state={state} controller={controller} routes={routineRoutes} publicDemo={publicDemo}
        prepareScheduleSwap={prepareWorkoutPlanChange}
        bulkMode={!deloadView && tab === 'routines' ? bulkMode : undefined}
        fromHome={tab === 'home'} homeRoutineActionsRef={homeRoutineActions}
        homeScheduleReturning={homeScheduleReturning} prepareHomeReturn={prepareHomeReturn} prepareHomeCreation={prepareHomeCreation}
        onHomeCreationDeferred={(scope, id) => setHomeSetupChoice({ scope, id })}
        deloadLocked={deloadLocked} offlineMemoEditor={offlineMemoEditor} visible={offlineMemoEditor || !localOnly && generalRoutineWorkspaceVisible} />
    </div>}

    <div ref={tab === 'history' ? recordList : undefined} hidden={!historyVisible}
      data-tab-overview={(!state.scope || activeBlocksHistory) || undefined}>{retainOnlineViews && !localOnly &&
      (activeBlocksHistory ? <StatusNotice>{activeHistoryMessage}</StatusNotice>
        : state.scope ? <StatisticsPanel enabled={accountReady && visit.history || tabReadsEnabled && preparingHistory} visible={historyVisible || preparingHistory} deletedRecords={state.deletedRecords} key={'statistics:' + state.scope.userId + ':' + state.scope.dataGeneration} api={statistics} scope={state.scope} refreshRef={historyRefresh}
          onNavigationReady={preparingHistory ? reportTabReady : undefined}
          sessionScope={period && !generalView ? 'DELOAD' : 'GENERAL'} generalViewReadOnly={period?.status === 'ACTIVE' && generalView}
          calendarBands={recordCalendarBands}
          workoutApi={api} schedule={training.schedule} scheduleLoading={training.loading} scheduleIssue={training.issue} onRetrySchedule={training.refresh}
          dataRevision={dataRevision} sharedOverviewRevision={sharedOverviewRevision} refreshKey={[dataRevision,training.schedule?.appliedVersion,planningRevision,training.periodReadVersion].join(':')} onInvalid={controller.invalidateScope} onOpen={id => void openRecord(id)} />
          : state.issue ? <ReadError layout="page" title="운동 기록을 불러오지 못했어요"
            action={<RefreshButton appearance="retry" loading={state.status === 'loading'} failure={state.issue} onRefresh={() => bootstrapRecovery.retry(() => void controller.refresh())} />} />
            : <LoadingSkeleton layout="detail" label="운동 기록을 불러오고 있어요." />)}</div>
    {workoutLoading && <><RecordSubpageHeader title="운동 진행" onBack={leaveWorkout} backLabel="이전 화면으로" backDisabled={recheckingWorkoutLoad} />
      {state.scope && (state.issue || recheckingWorkoutLoad) && <ReadError layout="page" title="운동을 불러오지 못했어요" details={state.issueDetails}
        action={<RefreshButton appearance="retry" loading={recheckingWorkoutLoad} failure={state.issue} onRefresh={() => {
          if (!accountReady || controller.getSnapshot().busy || recheckingWorkoutLoad) return
          setRecheckingWorkoutLoad(true)
          void controller.showDetail(workoutRoute).finally(() => setRecheckingWorkoutLoad(false))
        }} />} />}
      {!state.issue && !recheckingWorkoutLoad && <LoadingSkeleton layout="workout" label="운동 정보를 확인하고 있어요." />}</>}
    {inHandoff && session && (showHandoffRoutine && session.initialPlan.routineId !== null && state.scope && state.data
      ? <HandoffRoutine key={session.id} api={api} scope={state.scope} routineId={session.initialPlan.routineId}
          definitions={sessionDefinitions} activities={activities} manufacturers={state.data.manufacturers}
          onBack={() => navigateBack(() => setHandoffRoutine(null, true))} />
      : <><RecordSubpageHeader title="운동 진행" onBack={leaveWorkout} backLabel="이전 화면으로" />
        <WorkoutHandoff key={session.id} session={session} saved={state.copySaved} busy={state.busy}
          readDevices={deviceOwner ? readHandoffDevices : undefined}
          definitions={sessionDefinitions} onRefresh={() => void recheckWorkoutSession(session.id)}
          onTakeover={controller.takeover} onRoutine={session.initialPlan.routineId === null ? undefined : () => setHandoffRoutine(session.id)} /></>)}
    {summaryPending && !handoffEditor && <RecordSubpageHeader title="운동 기록 요약" onBack={leaveWorkout} />}
    {showSummaryWait && !handoffEditor && <StatusNotice>운동 기록 요약을 불러오고 있어요.</StatusNotice>}
    <div ref={workoutContent} style={{ display: 'contents' }}>
    {localSession && <LocalWorkoutScreen key={editorIdentity(localSession)}
      assessmentApi={localOnly ? undefined : api}
      visible={focused || summaryPending} timingVisible={focused || !!opening?.id && visible && opening.id === localSession.id}
      onController={registerEditor} preparingSummary={summaryPending} onHome={leaveWorkout} backLabel={workoutOrigin}
      onSettings={localOnly ? undefined : onWorkoutSettings} openingSettings={preparingTab === 'settings'}
      navigationIssue={workoutNavigationIssue} permissionIssue={workoutPermissionIssue}
      accountIssue={localOnly ? auth.issue?.message : undefined} onReconnect={() => void authentication.restore()}
      onRecheckSession={() => { void recheckWorkoutSession(localSession.id) }}
      recheckBeforeOpen={() => recheckWorkoutSession(localSession.id)}
      recentApi={accountReady ? api : undefined} recordsRevision={settledRecords} progressSaves={state.progressSaves}
      server={localSession} settings={state.data!.settings} definitions={localOnly ? [] : sessionDefinitions} manufacturers={localOnly ? [] : state.data!.manufacturers} activities={localOnly ? [] : activities} authorized={authorized} localOnly={localOnly} onExitGuard={registerExit} onReady={admitOffline} onWorkoutChange={setHomeWorkout} onOpened={onEditorOpened}
      sync={{ api, online: () => { const a = authentication.getSnapshot(), s = controller.getSnapshot(); return navigator.onLine && !retiredWorkoutScope(localSession) && s.scope?.dataGeneration === localSession.dataGeneration && a.status === 'authenticated' && a.pending === null && a.userId === localSession.userId && s.status === 'ready' && !s.busy }, onServer: observeSyncedSession, onSaved: controller.observeWorkoutSave, onInvalid: controller.invalidateScope }} authenticated={!localOnly && auth.pending === null && state.status === 'ready' && !state.busy} />}
    </div>
    <DemoWorkoutScreen demo={demoWorkout} recentApi={accountReady ? api : undefined} origin={workoutOrigin}
      onSettings={onWorkoutSettings} openingSettings={preparingTab === 'settings'} />
    {demoWorkout.confirmation}
    <div ref={summaryContent} hidden={!visible || focused || !recordFocused || summaryPending}>
      {((visible && !localOnly) || preserveDrafts) && recordId && state.scope && recordCache.key === recordKey && <ClosedWorkout key={[recordKey, recordId, auth.publicDemoDeviceId].join(':')} api={api} scope={state.scope} recordId={recordId} cache={recordCache.entries}
      getListVersion={summary ? undefined : getListVersion}
      generalReadOnly={!!period && !training.completionRestDay || deloadLocked}
      session={session?.id === recordId && session.status !== 'ACTIVE' ? session : null}
      accountReady={accountReady} summary={summary} manufacturers={state.data?.manufacturers} definitions={sessionDefinitions} backLabel={recordRoute?.backLabel ?? (tab === 'routines' ? '루틴으로' : tab === 'home' ? '홈으로' : '기록으로')}
      onSettled={handoff ? () => setSettledSummary(summaryIdentity) : detailOpening
        ? loaded => {
          if (latestRecordRequest.current !== detailOpening || window.history.state?.overloadNavigation !== detailOpening.origin) return
          setRecordOpening(null)
          if (loaded) openRecordRoute(recordId, detailOpening.trigger)
          else recordFeedback.show('운동 기록을 불러오지 못했어요.', 'error')
        } : undefined}
      onBack={backFromRecord} onServer={controller.observeClosedRecord} onRoutineApproved={controller.observeRoutineApproval} onInvalid={error => { if (boundaryError(error)) controller.invalidateScope(error) }} authorized={() => {
      const a = authentication.getSnapshot(), s = controller.getSnapshot()
      return a.status === 'authenticated' && a.pending === null && !a.accountOpen && a.publicDemoDeviceId === auth.publicDemoDeviceId && a.userId === state.scope?.userId
        && s.scope?.dataGeneration === state.scope?.dataGeneration && (window.history.state?.overloadNavigation?.values?.[recordKey]?.id === recordId
          || !!detailOpening && latestRecordRequest.current === detailOpening && window.history.state?.overloadNavigation === detailOpening.origin
          || window.history.state?.overloadNavigation?.values?.['workout-view:' + state.scope?.userId + ':' + state.scope?.dataGeneration] === recordId && s.detail?.id === recordId && s.detail.status === 'FINISHED')
    }} />}</div>
    {settingsDetail}
    <Toast toast={catalogFeedback.toast} onDismiss={catalogFeedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />
    <Toast toast={closedFeedback.toast ?? recordFeedback.toast ?? bootstrapRecovery.toast}
      onDismiss={closedFeedback.toast ? closedFeedback.dismiss : recordFeedback.toast ? recordFeedback.dismiss : bootstrapRecovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
    {localOnly && !localSession && <NoticeButton icon centered onClick={() => void authentication.restore()}>로그인 상태 확인</NoticeButton>}</SearchExerciseDetails></CombinationMemoProvider>
    </OpenManufacturerSettingsContext.Provider>
    </div>
    {manufacturerShortcutOpen && manufacturerSettings}
    <Toast toast={manufacturerFeedback.toast} onDismiss={manufacturerFeedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </>)
}
