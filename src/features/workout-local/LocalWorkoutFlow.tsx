import { AddLabel } from '../../components/icons/Glyph.tsx'
import { sessionTimers } from './session-clock.ts'
import { ErrorDetails, ErrorDetailsDialog, ErrorDetailsLine } from '../../components/common-ui/ErrorDetails.tsx'
import type { ErrorDetailsData } from '../../app/request-issue.ts'
import { useRetryDelay } from '../../components/useRetryDelay.ts'
import { revealWorkingWeight } from '../workout-flow/revealWorkingWeight.ts'
import { animateWorkoutStart, captureWorkoutStart, motionPreference } from '../workout-flow/workoutMotion.ts'
import { benchmarkIncrease } from './benchmark-reference.ts'
import type { SessionBenchmarks } from '../workout-online/types.ts'
import { CombinationMemo } from '../workout-online/CombinationMemo.tsx'
import { changedOriginalCombination, matchesOriginalCombination, roundWeightToLoadStep } from '../workout-online/approval-weight.ts'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { boundaryError } from '../home/load.ts'
import type { WorkoutApi } from '../workout-online/api.ts'
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { draftSaveFailure } from '../../components/common-ui/message-copy.ts'
import { EntryPause } from '../../components/entry-pause.ts'
import { createRepeatPointerGuard } from '../../components/repeatPointerGuard.ts'
import { WorkoutFrame, Warmup, RestActions, StartActions, ExerciseNavigation, WeightRecommendation } from '../workout-flow/WorkoutFrame.tsx'
import type { ExerciseScrollPosition } from '../workout-flow/WorkoutFrame.tsx'
import { WorkoutExit, WeightFocus, EquipmentEditor } from '../workout-flow/WeightFocus.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import type { ToastMessage } from '../../components/common-ui/Toast.tsx'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { NoticeButton } from '../../components/common-ui/NoticeButton.tsx'
import { CardioFocus } from '../workout-flow/CardioFocus.tsx'
import { formatDuration } from '../../components/duration.ts'
import { ExerciseList, WeightChange, ConfirmWorkoutAction, SessionExerciseSearch, SessionCardioPlan } from '../workout-flow/WorkoutDialogs.tsx'
import { exerciseDescription } from '../workout-online/catalog-label.ts'
import { equipmentLabel } from '../workout-online/equipment.ts'
import type { CardioActivity, Manufacturer, ProgressAssessment, StandardExercise, WorkoutSettingsResponse } from '../workout-online/types.ts'
import { activeRestPolicy } from '../workout-online/workout-settings.ts'
import { decimalDraft } from '../workout-online/validation.ts'
import type { EditorState, LocalWorkoutController } from './controller.ts'
import type { CancelResult } from './sync.ts'
import type { LocalWorkout } from './types.ts'
import { slotKey } from './types.ts'
import * as model from './model.ts'
import { flowCardio, flowWeights, inputDraft, isWeightDone } from './flow-data.ts'
import type { RecentCardio, RecentPerformance, Suggestions } from '../workout-online/recent-performance.ts'
import { suggestedWeight } from '../workout-online/recent-performance.ts'
import { draftSaveFailed, saveMessages, workoutSaveLocations, workoutSaveStatus } from './save-status.ts'
import { FootNote, SaveLocations, SaveNote } from '../workout-flow/SaveStatus.tsx'
import { DialogClose } from '../../components/Dialog.tsx'
import { WorkoutActionError } from './action-error.ts'
import type { WorkoutActionFailure } from './action-error.ts'
import { cardioCompletionInput, setCompletionInput } from './completion-input.ts'
import { useRestAudio, useRestTimerAudio } from '../workout-flow/useRestAudio.ts'
import { AuthContext, usePublicDemo } from '../auth/context.ts'
import { readRestTestMode } from '../workout-flow/useRestTestMode.ts'
import { useStartCountdown } from '../workout-flow/useStartCountdown.ts'
import { useAutoStart, useCardioEstimate } from '../settings/convenience.ts'
import { defaultRestAlerts, restAlertPreferences, restAlertVisual } from '../workout-flow/rest-alerts.ts'
import styles from '../workout-flow/WorkoutFlow.module.css'

type Modal = 'list' | 'weight' | 'end' | 'cancel' | 'add' | 'replace' | 'cardio' | 'edit-cardio' | 'remove' | 'undo-cardio' | { undo: number }
const restKey = (rest: LocalWorkout['rests'][string] | undefined) => rest ? [rest.sessionExerciseId, rest.ordinal, rest.startedAt].join(':') : null
const REST_TRANSITION_GUARD_MS = 275
const cancelIssues: Record<Exclude<CancelResult, 'cancelled'>, string> = {
  offline: '서버에 연결된 뒤 취소할 수 있어요. 운동 기록은 그대로예요.',
  recorded: '수행한 기록이 있는 디로딩 운동은 취소할 수 없어요. 운동 종료를 이용해 주세요.',
  failed: '취소 결과를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.',
}
const FINAL_SET_REVIEW_WINDOW_MS = 750
const readOnlyReason = '지금은 보기만 할 수 있어요.'
export function LocalWorkoutView({ settings, state, controller, definitions, manufacturers = [], activities = [], suggestions, cardioSuggestions, equipmentApi, onInvalidEquipment, visible = true, timingVisible = visible, currentCardioReference, onHome = () => {}, onSettings, openingSettings, backLabel, statusMessage, pausedReason, notices, progressAssessment, progressAssessmentPending = false, readRecovery, benchmarks, createSetId, preparingSummary = false, confirmingFinish = false, navigationIssue, recheckIssue, localOnly = false, accountIssue, onReconnect, onRecheckSession, onReopenLocal, retryFinish, reopeningLocal = false }: {
  settings?: WorkoutSettingsResponse; state: EditorState; controller: LocalWorkoutController; definitions: StandardExercise[]; manufacturers?: Manufacturer[]
  timingVisible?: boolean
  currentCardioReference?: { id: string; reference?: RecentCardio['previous'] }
  activities?: CardioActivity[]; suggestions?: Suggestions<RecentPerformance>; cardioSuggestions?: Suggestions<RecentCardio>
  equipmentApi?: Pick<WorkoutApi, 'recentPerformance'>; onInvalidEquipment?: (error: unknown) => void
  visible?: boolean; onHome?: () => void; onSettings?: () => void; openingSettings?: boolean; backLabel?: string; statusMessage?: string; notices?: ReactNode
  /** Why every entry waits for now, although the workout itself is fine. */
  pausedReason?: string
  progressAssessment?: ProgressAssessment; progressAssessmentPending?: boolean; benchmarks?: SessionBenchmarks
  readRecovery?: { toast: ToastMessage | null; dismiss: (id: ToastMessage['id']) => void }
  createSetId?: () => string; preparingSummary?: boolean; confirmingFinish?: boolean; navigationIssue?: string; recheckIssue?: string
  localOnly?: boolean; accountIssue?: string; onReconnect?: () => void; onRecheckSession?: () => void; onReopenLocal?: () => void; reopeningLocal?: boolean
  retryFinish?: () => Promise<string | undefined>
}) {
  const [now, setNow] = useState(Date.now), [modal, setModal] = useState<Modal | null>(null), [editing, setEditing] = useState(false)
  const demo = usePublicDemo()
  const [saveDetailsOpen, setSaveDetailsOpen] = useState(false)
  const [openedError, setOpenedError] = useState<ErrorDetailsData>()
  const syncCoolingDown = useRetryDelay(state.syncRetryAt)
  if (!visible && saveDetailsOpen) setSaveDetailsOpen(false)
  const [modalFailure, setModalFailure] = useState<{ target: Modal; message: string } | null>(null)
  if (modalFailure && modalFailure.target !== modal) setModalFailure(null)
  // A finish that the server refused returns to editing. Its reason must not wait behind the status label.
  const sealedSession = state.workout?.finish ? state.workout.sessionId : null
  const [previousSealed, setPreviousSealed] = useState(sealedSession)
  if (previousSealed !== sealedSession) {
    setPreviousSealed(sealedSession)
    if (!sealedSession && state.workout?.sessionId === previousSealed) setSaveDetailsOpen(true)
  }
  const [hiddenRecommendations,setHiddenRecommendations]=useState<Set<string>>(()=>new Set())
  const [completedScroll, setCompletedScroll] = useState<{ exerciseId: string; top: number; startLayout?: Map<Element, number> } | null>(null)
  const [exerciseScroll, setExerciseScroll] = useState<ExerciseScrollPosition | null>(null)
  const [swipeDestination, setSwipeDestination] = useState<string>()
  const [memoOpen, setMemoOpen] = useState<Record<string, boolean>>({})
  const [restChange, setRestChange] = useState<{ key: string; kind: 'manual' | 'undo' } | null>(null)
  const [finishing, setFinishing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [retryingFinish, setRetryingFinish] = useState(false)
  const [finishRetryIssue, setFinishRetryIssue] = useState<string>()
  const [finishAssessment, setFinishAssessment] = useState<ProgressAssessment>()
  const finishInFlight = finishing || preparingSummary || confirmingFinish || retryingFinish
  // An open dialog explains why its entry cannot be applied. It still closes.
  const entryReason = pausedReason ?? (!state.writable && !state.workout?.finish && !finishInFlight && !cancelling ? readOnlyReason : null)
  const [openPickers, setOpenPickers] = useState(0)
  const entryPause = useMemo(() => ({ reason: entryReason, hold: () => {
    setOpenPickers(count => count + 1)
    return () => setOpenPickers(count => count - 1)
  } }), [entryReason])
  const [completion, setCompletion] = useState<{ exerciseId: string; ordinal?: number; saving: boolean } | null>(null)
  const [footerRepeatGuard] = useState(createRepeatPointerGuard)
  const [guardedSet, setGuardedSet] = useState<string | null>(null)
  const previousRest = useRef<{ nextSet: string | null; active: boolean } | null>(null)
  const completionGuard = useRef<string | null>(null)
  const guardTimer = useRef<number | undefined>(undefined)
  const manualEndPending = useRef(false)
  const action = useRef(false), clock = useRef<HTMLDivElement>(null)
  const workout = state.workout
  const authController = useContext(AuthContext)?.controller
  const preferences = workout && settings?.userId === workout.userId && settings.dataGeneration === workout.dataGeneration ? settings : undefined
  const alerts = restAlertPreferences(preferences?.alerts, false)
  const [estimateCardio] = useCardioEstimate(workout?.userId ?? null)
  const [autoStart] = useAutoStart(workout?.userId ?? null)
  const feedback = useSuccessToast(workout && visible ? workout.sessionId + ':' + workout.currentExerciseId : null)
  const showFeedback = feedback.show
  useEffect(() => {
    if (visible && navigationIssue && state.unsavedDrafts) showFeedback(navigationIssue, 'error')
  }, [visible, navigationIssue, state.unsavedDrafts, showFeedback])
  useEffect(() => {
    if (visible && recheckIssue) showFeedback(recheckIssue, 'error')
  }, [visible, recheckIssue, showFeedback])
  const waitingForEditor = !state.writable && state.openFailure?.kind === 'lock'
  useEffect(() => {
    if (visible && waitingForEditor && !reopeningLocal) showFeedback('운동을 열어 둔 다른 창을 닫은 뒤 다시 확인해 주세요.', 'info')
  }, [visible, waitingForEditor, reopeningLocal, showFeedback])
  const weights = useMemo(() => state.workout ? flowWeights(state, suggestions, definitions) : [], [state, suggestions, definitions])
  const weight = weights.find(weight => weight.id === workout?.currentExerciseId)
  const startedWeight = !!workout && !!weight && model.weightStarted(workout, weight.id)
  const nextSet = weight?.sets.find(set => !set.result)
  const completeWeight = !!weight && isWeightDone(weight)
  const changedCombination = !!workout && changedOriginalCombination(workout.initialPlan, workout.snapshot)
  const prior = workout && weight && !changedCombination
    ? benchmarkIncrease(workout, weight.id, weight.approved, benchmarks) : null
  const activeCompletion = completion?.exerciseId === weight?.id ? completion : null
  const awaitingReview = !!activeCompletion && !!workout && !!weight && completeWeight && visible && !editing && !finishInFlight
    && state.writable && !workout.finish && !state.syncIssue && state.syncStatus !== 'WAITING'
    && progressAssessmentPending && weight.mode !== 'today' && !changedCombination && !prior
    && !hiddenRecommendations.has(workout.sessionId + ':' + weight.id)
  const completionOrdinal = nextSet?.id ?? (awaitingReview ? activeCompletion?.ordinal : undefined)
  if (completion && !completion.saving && !awaitingReview) setCompletion(null)
  if (completedScroll && (!visible || completedScroll.exerciseId !== workout?.currentExerciseId)) setCompletedScroll(null)
  useEffect(() => {
    if (!awaitingReview) return
    // Optional advice cannot keep the next action waiting on a slow connection.
    const timeout = window.setTimeout(() => setCompletion(null), FINAL_SET_REVIEW_WINDOW_MS)
    return () => window.clearTimeout(timeout)
  }, [awaitingReview])
  const timingReady = !!workout && state.writable && !workout.finish
  const rest = workout ? model.exerciseRest(workout, workout.currentExerciseId) : undefined
  const endingRest = restChange?.kind === 'manual'
  const changingCurrentRest = !!rest && restKey(rest) === restChange?.key
  const remaining = workout && rest && (!changingCurrentRest || endingRest)
    ? model.restRemaining(workout, Math.max(now, Date.parse(rest.startedAt)), workout.currentExerciseId) : 0
  const showingRest = remaining > 0 || endingRest && changingCurrentRest
  const warmup = workout?.warmupCompleted === false && weights.length > 0
  const blocked = !state.writable || !!workout?.finish || finishInFlight
  const preparingWeight = !!weight && !completeWeight && !startedWeight
  const autoStartId = workout && autoStart.on && !warmup && preparingWeight ? workout.sessionId + ':' + weight.id : null
  const countdown = useStartCountdown({ id: autoStartId, seconds: autoStart.minutes * 60, held: !visible || blocked || editing || !!modal, now })
  const footerMayChange = showingRest || !!autoStartId
  const nextSetScope = workout && nextSet ? `${workout.userId}:${workout.dataGeneration}:${workout.sessionId}:${workout.currentExerciseId}:${nextSet.id}` : null
  const restScope = timingReady && visible && !editing && restChange?.kind !== 'undo' ? nextSetScope : null
  const restProtected = nextSetScope !== null && guardedSet === nextSetScope
  useLayoutEffect(() => {
    const previous = previousRest.current
    previousRest.current = { nextSet: restScope, active: footerMayChange }
    if (!restScope || previous?.nextSet !== restScope || !previous.active || footerMayChange) return

    // Start at the committed transition, including a rest or automatic start observed by the timer.
    const until = performance.now() + REST_TRANSITION_GUARD_MS
    completionGuard.current = restScope
    setGuardedSet(restScope)
    window.clearTimeout(guardTimer.current)
    const release = () => {
      const left = until - performance.now()
      if (left > 0) { guardTimer.current = window.setTimeout(release, Math.ceil(left)); return }
      completionGuard.current = null
      setGuardedSet(null)
    }
    guardTimer.current = window.setTimeout(release, REST_TRANSITION_GUARD_MS)
  }, [restScope, footerMayChange])
  useEffect(() => () => window.clearTimeout(guardTimer.current), [])
  useEffect(() => {
    if (!timingReady) return
    const observe = () => { void controller.observeWeightVisibility(timingVisible && document.visibilityState === 'visible') }
    observe()
    const hide = () => { void controller.observeWeightVisibility(false) }
    document.addEventListener('visibilitychange', observe)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', observe)
    return () => {
      document.removeEventListener('visibilitychange', observe)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', observe)
    }
  }, [controller, timingReady, timingVisible])
  const latestRest = workout && model.latestRestForAudio(workout)
  const audioRest = latestRest && restKey(latestRest) !== restChange?.key && Date.parse(latestRest.endsAt) > now ? latestRest : undefined
  const restStarted = audioRest ? Date.parse(audioRest.startedAt) : undefined
  const restEnd = audioRest ? Date.parse(audioRest.endsAt) : undefined
  const restNow = Math.max(now, restStarted ?? now)
  const audioAlerts = audioRest?.audio ?? alerts
  const audio = useRestAudio(audioAlerts.sound || audioAlerts.middle, audioAlerts.volume)
  const { stop, unlock } = audio
  const alertsActive = visible && state.writable && !workout?.finish && !finishing
  useRestTimerAudio(audio, {
    id: alertsActive ? restKey(audioRest) : null, ends: restEnd, now: restNow,
    remaining: restEnd === undefined ? 0 : Math.max(0, Math.ceil((restEnd - restNow) / 1000)),
    countdown: audioAlerts.sound, middleAt: audioAlerts.middle ? audioRest?.middleAt ?? defaultRestAlerts.middleAt : undefined,
    // The alert history of a trial stays in this page.
    userId: demo ? undefined : workout?.userId, dataGeneration: workout?.dataGeneration, workoutId: workout ? `${workout.dataGeneration}:${workout.sessionId}` : undefined,
  })
  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const timer = window.setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('pageshow', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('pageshow', tick)
    }
  }, [visible])
  useLayoutEffect(() => {
    if (!completedScroll || completedScroll.exerciseId !== workout?.currentExerciseId || !visible || awaitingReview) return
    const { top, startLayout } = completedScroll
    if (startLayout && !startedWeight) return
    const abort = new AbortController()
    const { signal } = abort
    const clear = () => setCompletedScroll(current => current === completedScroll ? null : current)
    const interrupt = () => {
      abort.abort()
      clear()
    }
    if (startLayout) {
      for (const event of ['pointerdown', 'wheel', 'touchstart', 'touchmove', 'keydown', 'pagehide', 'resize']) {
        window.addEventListener(event, interrupt, { capture: true, passive: true, signal })
      }
      document.addEventListener('visibilitychange', interrupt, { signal })
    }
    const animations = startLayout ? animateWorkoutStart(startLayout) : []
    const cancelLayout = () => animations.filter(animation => animation.id === 'workout-start-layout').forEach(animation => animation.cancel())
    if (animations.length) {
      matchMedia(motionPreference).addEventListener('change', cancelLayout, { signal })
      document.addEventListener('visibilitychange', cancelLayout, { signal })
    }
    const scroll = () => {
      if (signal.aborted) return
      const motion = revealWorkingWeight(clock.current, top, !!startLayout, startLayout ? signal : undefined)
      if (motion) void motion.then(() => { if (!signal.aborted) clear() })
      else clear()
    }
    let frame = 0
    if (animations.length) {
      void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
        if (!signal.aborted) frame = requestAnimationFrame(scroll)
      })
    } else frame = requestAnimationFrame(scroll)
    return () => {
      abort.abort()
      cancelAnimationFrame(frame)
      cancelLayout()
    }
  }, [awaitingReview, completedScroll, startedWeight, visible, workout?.currentExerciseId])
  if (!workout) return null
  const id = workout.currentExerciseId
  const cardio = flowCardio(state, now)
  const exercises = [...weights, ...cardio]
  const items = exercises.map(exercise => ({ id: exercise.id, name: 'plan' in exercise ? exercise.plan.name : exercise.name, cardio: 'plan' in exercise }))
  const index = items.findIndex(e => e.id === id)
  const activity = cardio.find(c => c.id === id)
  const savingCompletion = completion?.exerciseId === id && completion.saving
  const visual = restAlertVisual(alerts, alertsActive && weight && !warmup ? remaining : 0)
  const intervalId = restKey(rest)
  const restScreen = visual.dim && intervalId && !editing && !blocked && !modal
    ? { exerciseId: id, intervalId, seconds: remaining } : undefined
  const preparing = !warmup && (preparingWeight || activity?.phase === 'ready')
  const allWeights = weights.every(isWeightDone)
  const clocks = sessionTimers(workout, now)
  const allDone = clocks.phase === 'COMPLETED_WAIT'
  const pending = items.slice(index + 1).concat(items.slice(0, index + 1)).find(item => {
    const w = weights.find(e => e.id === item.id), c = cardio.find(e => e.id === item.id)
    return w ? !isWeightDone(w) : c?.phase !== 'completed' && c?.phase !== 'skipped'
  })
  const showFailure = (failure: WorkoutActionFailure, inDialog = false) => {
    if (inDialog && modal) setModalFailure({ target: modal, message: failure.message })
    else feedback.show(failure.message, 'error')
  }
  const validate = <T,>(check: () => T) => {
    try { return check() }
    catch (error) {
      feedback.show(error instanceof WorkoutActionError ? error.message : '입력값을 확인해 주세요.', 'warning')
      return false
    }
  }
  const act = async (transform: (w: LocalWorkout, now: number) => void, close = false) => {
    if (action.current || blocked) return false
    action.current = true
    try {
      const saved = await controller.complete(transform, failure => showFailure(failure, close))
      if (close && saved) setModal(null)
      return saved
    }
    finally { action.current = false }
  }
  const endRest = () => {
    if (blocked) return
    const current = controller.getSnapshot().workout
    const rest = current ? model.exerciseRest(current, id) : undefined, key = restKey(rest)
    if (!rest || !key || manualEndPending.current) return
    manualEndPending.current = true
    if (key === restKey(audioRest)) stop()
    const change = { key, kind: 'manual' as const }
    setRestChange(change)
    // Serialize behind an in-flight extension instead of dropping the manual end.
    void controller.complete(w => { if (restKey(model.exerciseRest(w, id)) === key) delete w.rests[id] }, showFailure).finally(() => {
      manualEndPending.current = false
      setRestChange(current => current === change ? null : current)
    })
  }
  const go = async (next: string, fromSwipe = false) => {
    if (action.current || blocked) return false
    setSwipeDestination(fromSwipe ? next : undefined)
    const scrollPosition = next === id ? null : { exerciseId: next, top: window.scrollY }
    if (scrollPosition) setExerciseScroll(scrollPosition)
    const saved = await act(w => { w.currentExerciseId = next }, modal === 'list')
    if (saved) {
      if (next !== id) setMemoOpen(value => ({ ...value, [next + ':preparation']: true }))
      setModal(null)
      setEditing(false)
    } else if (scrollPosition) {
      setExerciseScroll(position => position === scrollPosition ? null : position)
    }
    return saved
  }
  /** The change may open another exercise. It then starts at the top, outside the edit view. */
  const actAndArrive = async (transform: (w: LocalWorkout, now: number) => void, close = false) => {
    setSwipeDestination(undefined)
    const saved = await act(transform, close)
    const destination = controller.getSnapshot().workout?.currentExerciseId
    if (saved && destination && destination !== id) {
      setMemoOpen(value => ({ ...value, [destination + ':preparation']: true }))
      setEditing(false)
      setExerciseScroll({ exerciseId: destination, top: 0 })
    }
    return saved
  }
  const end = async () => {
    if (action.current || blocked) return
    action.current = true
    stop()
    setFinishAssessment(progressAssessment)
    setFinishing(true)
    try {
      if (await controller.finish(Date.now(), failure => showFailure(failure, modal === 'end'))) {
        setModal(null)
      }
    }
    finally { action.current = false; setFinishing(false) }
  }
  // The server keeps a deload workout that has a recorded performance.
  const requestCancel = workout.initialPlan.routineId === null && (workout.snapshot.performedSets.length > 0 || workout.snapshot.cardioResults.some(result => result.status === 'COMPLETED'))
    ? undefined : () => { if (!blocked) setModal('cancel') }
  const exit = { onSettings, openingSettings, onCancel: requestCancel }
  const cancelWorkout = async () => {
    if (action.current || blocked) return
    action.current = true
    setModalFailure(null)
    setCancelling(true)
    try {
      const result = await controller.cancelWorkout()
      if (result === 'cancelled') { stop(); setModal(null) }
      else setModalFailure({ target: 'cancel', message: cancelIssues[result] })
    }
    finally { action.current = false; setCancelling(false) }
  }
  const undoSet = async (ordinal: number) => {
    if (manualEndPending.current || action.current || blocked) return
    const key = rest?.ordinal === ordinal ? restKey(rest) : null
    const change = key ? { key, kind: 'undo' as const } : null
    if (change) {
      if (key === restKey(audioRest)) stop()
      setRestChange(change)
    }
    try {
      await act(w => {
        const record = w.snapshot.performedSets.find(s => s.sessionExerciseId === id && s.ordinal === ordinal)
        if (record) model.undoSet(w, record.id)
      }, true)
    } finally {
      if (change) setRestChange(current => current === change ? null : current)
    }
  }
  const requestEnd = () => { if (blocked) return; if (allDone) void end(); else setModal('end') }
  const completeExercise = async (transform: (w: LocalWorkout, now: number) => void, ordinal?: number) => {
    const request = { exerciseId: id, ordinal, saving: true }
    setCompletion(request)
    try {
      return await actAndArrive((w, at) => {
        if (w.currentExerciseId !== id) throw new WorkoutActionError('현재 종목을 다시 확인해 주세요.')
        transform(w, at)
        model.advanceAfterCompletion(w, id)
      })
    } finally {
      setCompletion(current => current === request ? { ...request, saving: false } : current)
    }
  }
  const complete = (ordinal: number, event?: MouseEvent<HTMLButtonElement>) => {
    if (!weight || preparingWeight || warmup || remaining > 0 || manualEndPending.current || action.current || blocked) return
    if (nextSetScope && completionGuard.current === nextSetScope) return
    const current = controller.getSnapshot()
    if (!current.workout || current.workout.currentExerciseId !== id) return
    const draft = inputDraft(current.workout, id, ordinal, suggestions, current.drafts[slotKey(id, ordinal)])
    if (weight.workingInitial && !draft.weight) {
      feedback.show(weight.workingUnavailable === 'pending'
        ? '이전 중량을 확인 중이에요. 잠시 기다리거나 진행 중량을 입력해 주세요.'
        : '이전 중량을 확인하지 못했어요. 진행 중량을 입력해 주세요.', 'warning')
      return
    }
    if (!validate(() => setCompletionInput(draft, weight.loadType))) return
    feedback.clearError()
    if (event && weight.sets.filter(set => !set.result).length === 1) footerRepeatGuard.arm(event)
    const completionTop = window.scrollY
    void unlock()
    void completeExercise((w, at) => {
      if (!model.weightStarted(w, id) || model.restRemaining(w, at, id) > 0) throw new WorkoutActionError('운동을 시작하고 휴식을 마친 뒤 완료해 주세요.')
      const saved = w.drafts[slotKey(id, ordinal)]
      if ((saved?.reps !== undefined && saved.reps !== draft.reps) || (saved?.weight !== undefined && saved.weight !== draft.weight)) {
        throw new WorkoutActionError('입력값이 변경됐어요. 현재 값을 확인한 뒤 완료해 주세요.')
      }
      model.editDraft(w, id, ordinal, draft)
      const testMode = readRestTestMode(w, authController?.getSnapshot())
      model.completeSet(w, id, ordinal, at, createSetId, { ...alerts, testMode }, preferences && activeRestPolicy(preferences))
    }, ordinal).then(saved => {
      if (saved && controller.getSnapshot().workout?.currentExerciseId === id) setCompletedScroll({ exerciseId: id, top: completionTop })
    })
  }
  const startExercise = () => {
    if (action.current || blocked) return
    const startTop = window.scrollY
    const startLayout = weight ? captureWorkoutStart(clock.current) : undefined
    void unlock()
    return act((w, at) => model.startExercise(w, id, at)).then(saved => {
      if (saved && weight && controller.getSnapshot().workout?.currentExerciseId === id) {
        setCompletedScroll({ exerciseId: id, top: startTop, startLayout })
      }
      return saved
    })
  }
  const addSet = () => void act(w => {
    const plan = w.snapshot.appliedPlan.weightExercises.find(p => p.sessionExerciseId === id)!
    model.updateTargets(w, id, plan.setCount + 1, plan.minReps, plan.maxReps)
  })
  const finishRecovery = !!workout.finish && !finishInFlight
  const keepFinalActions = (finishRecovery || finishInFlight) && (!pending || allWeights) && !warmup && !editing &&
    (completeWeight || activity?.phase === 'completed' || activity?.phase === 'skipped')
  const recoverFinish = async () => {
    if (action.current || finishInFlight || syncCoolingDown) return
    if (localOnly) { onReconnect?.(); return }
    action.current = true
    setRetryingFinish(true)
    try {
      if (retryFinish) setFinishRetryIssue(await retryFinish())
      else if (state.writable) await controller.retrySync()
      else (onReopenLocal ?? onRecheckSession)?.()
    } finally { action.current = false; setRetryingFinish(false) }
  }
  const finishIssue = finishRetryIssue ?? state.issue ?? state.syncIssue ?? recheckIssue
  const finishConflict = state.syncStatus === 'OTHER' || state.syncStatus === 'CHECK' || !!state.issue || !!workout.pendingSnapshot?.rejected
  const finishDescription = workout.finish?.ack ? '운동은 종료됐어요. 저장된 요약을 다시 불러와 주세요.'
    : finishConflict && finishIssue ? finishIssue
    : localOnly ? '운동 기록은 이 기기에 남아 있어요. 같은 계정으로 로그인되어 있는지 확인해 주세요.'
      : '서버에서 운동 종료를 확인하지 못했어요. 이 기기에 저장한 기록은 유지돼요.'
  const finishRecoveryLabel = localOnly ? '로그인 상태 확인' : workout.finish?.ack ? '운동 요약 다시 조회' : '운동 종료 상태 확인'
  // Completion controls and final controls must not share a button's visual state.
  const finishAction = <Button key={id + ':finish'} variant={pending ? 'warning' : 'primary'} data-click-action={id + ':finish'} pending={finishInFlight}
    loading={finishInFlight && modal !== 'end'} loadingLabel="운동 종료 중"
    disabled={finishRecovery && syncCoolingDown} onClick={finishRecovery ? () => void recoverFinish() : () => void end()}>
    {finishRecovery ? finishRecoveryLabel : pending ? '남은 유산소 건너뛰고 종료' : '운동 종료 및 요약'}
  </Button>
  const finalActions = <>{allWeights && <Button key={id + ':add-cardio'} data-click-action={id + ':add-cardio'} disabled={finishRecovery} onClick={() => setModal('cardio')}><AddLabel>유산소 추가</AddLabel></Button>}
    {pending && <Button key={id + ':next'} variant="primary" data-click-action={id + ':next'} disabled={finishRecovery} onClick={() => void go(pending.id)}>다음 종목으로</Button>}
    {(!pending || allWeights) && finishAction}</>
  const candidate = (finishInFlight || keepFinalActions ? finishAssessment : progressAssessment)?.evaluation?.exercises.find(e => e.sessionExerciseId === id)
  const advice = weight && completeWeight && weight.mode !== 'today' && candidate?.eligible && candidate.comparisonContext
    && decimalDraft(weight.working) === candidate.comparisonContext.approvedWeightKg ? candidate : null
  const direction=advice?.advice==='INCREASE'?'increase':advice?.advice==='DECREASE'?'decrease':prior?'increase':null
  const referenceKg=advice?.comparisonContext?.approvedWeightKg??prior?.kg
  const recommendation=weight&&!changedCombination&&direction&&!hiddenRecommendations.has(workout.sessionId+':'+id)?<WeightRecommendation provisional={!prior} source={advice?.advice==='INCREASE'||advice?.advice==='DECREASE'?'current':'benchmark'} direction={direction} kg={referenceKg} loadType={weight.loadType} loadSemantics={weight.loadSemantics} onDismiss={()=>setHiddenRecommendations(ids=>new Set(ids).add(workout.sessionId+':'+id))}/>:null

  // The header of the weight screen moves between exercises. A locked screen has no other way back.
  const weightExit = !!weight && !warmup
  let actions: ReactNode
  if (keepFinalActions) actions = finalActions
  else if (finishRecovery) actions = finishAction
  else if (pausedReason) actions = weightExit && <Button onClick={onHome}>{(backLabel ?? '홈') + '으로 돌아가기'}</Button>
  else if (blocked && !finishInFlight) {
    const recheck = localOnly ? onReconnect : onReopenLocal ?? onRecheckSession
    actions = (weightExit || recheck) && <div className={styles.actions}>
      {weightExit && <Button onClick={onHome}>{(backLabel ?? '홈') + '으로'}</Button>}
      {recheck && <Button className={styles.mainAction} loading={reopeningLocal} onClick={recheck}>{localOnly ? '로그인 상태 확인'
        : waitingForEditor ? '편집 권한 다시 확인' : '서버 저장 상태 다시 확인'}</Button>}
    </div>
  }
  else if (warmup) actions = <Button variant="primary" data-click-action="warmup" onClick={() => {
    void unlock()
    void act(model.completeWarmup).then(saved => { if (saved) setExerciseScroll({ exerciseId: id, top: 0 }) })
  }}>준비운동 완료</Button>
  else if (weight && editing) actions = <Button variant="primary" className={styles.editClose} onClick={() => { feedback.clear(); setEditing(false) }}>편집 닫기</Button>
  else if (preparing) actions = <StartActions key={id} countdown={countdown} clickAction={id + ':start'} onStart={startExercise} />
  else if (weight && showingRest) actions = <RestActions remaining={remaining} flash={visual.bottom} disabled={endingRest}
    onEnd={endRest}
    onExtend={() => {
      if (manualEndPending.current) return
      void act(w => {
        const current = model.exerciseRest(w, id)
        if (current) current.endsAt = new Date(Date.parse(current.endsAt) + 30_000).toISOString()
      })
    }} />
  else if (weight && completionOrdinal !== undefined) {
    const ordinal = completionOrdinal
    const saving = activeCompletion?.ordinal === ordinal && activeCompletion.saving
    actions = <Button className={restProtected || endingRest ? styles.restProtected : undefined}
      variant="primary" data-click-action={id + ':complete:' + ordinal} pending={restProtected || endingRest || awaitingReview || saving}
      aria-busy={awaitingReview || saving || undefined} onClick={event => complete(ordinal, event)}>{ordinal}세트 완료</Button>
  }
  else if (weight) actions = finalActions
  else if (activity?.phase === 'review') actions = <Button variant="primary" data-click-action={id + ':confirm-cardio'}
    pending={savingCompletion} aria-busy={savingCompletion || undefined} onClick={event => {
    if (action.current || blocked) return
    const confirmed = validate(() => cardioCompletionInput(activity.draft, activity.plan.kind, activity.activeMs, estimateCardio))
    if (!confirmed) return
    feedback.clearError()
    footerRepeatGuard.arm(event)
    void completeExercise((w, at) => model.completeCardio(w, id, at, createSetId, estimateCardio, confirmed)).then(saved => {
      if (saved && controller.getSnapshot().workout?.currentExerciseId === id) window.scrollTo(0, 0)
    })
  }}>유산소 기록 확정</Button>
  else if (activity?.phase === 'completed' || activity?.phase === 'skipped') actions = finalActions
  else actions = <div className={styles.actions}>
    <Button onClick={() => void act((w, at) => model.timerAction(w, id, activity?.phase === 'running' ? 'pause' : 'start', at))}>{activity?.phase === 'running' ? '일시정지' : '재개'}</Button>
    <Button variant="primary" data-click-action={id + ':review-cardio'} onClick={event => {
      if (action.current || blocked) return
      footerRepeatGuard.arm(event)
      void act((w, at) => model.reviewCardio(w, id, at, estimateCardio))
    }}>유산소 완료</Button>
  </div>
  const footerRecommendation = !warmup && !editing && (!blocked || finishInFlight || keepFinalActions) && recommendation
  const performingWeight = clocks.phase === 'WEIGHT' && !showingRest && !allDone
  const moving = !warmup && !activity && clocks.phase === 'PREPARE_OR_MOVE' && !allDone
  const preparedFrom = activity && preparing ? model.exercisePreparationStartedAt(workout, id) : undefined
  const timerHeading = allDone ? '운동 상태' : showingRest ? '휴식 시간' : performingWeight ? '현재 세트 시간'
    : moving ? '이동 시간' : preparing ? '종목 준비' : activity ? '유산소 시간' : '운동 상태'
  const timerLabel = allDone ? '모든 종목 완료' : warmup || preparing ? '준비 중' : activity?.phase === 'skipped' ? '건너뜀' : '완료'
  const timer = allDone ? undefined : showingRest ? remaining * 1000 : performingWeight ? clocks.currentWeightMs
    : moving ? clocks.phaseMs : preparedFrom ? Math.max(0, now - Date.parse(preparedFrom))
    : activity && activity.phase !== 'skipped' ? activity.activeMs : undefined
  const issue = entryReason ? <StatusNotice>{entryReason}</StatusNotice> : modal && modal === modalFailure?.target ? <StatusNotice error>{modalFailure.message}</StatusNotice> : null
  const dataStatus = workoutSaveStatus(state, finishInFlight)
  const draftRecovery = draftSaveFailed(state)
  const localIssue = (state.unsavedDrafts ? navigationIssue : undefined) ?? recheckIssue ?? state.issue
  const rejected = workout.pendingSnapshot?.rejected || workout.pendingResolution?.rejected
  const saveError = localIssue ? state.issueDetails ?? state.syncDetails : state.syncDetails
  const showSyncDetails = dataStatus === 'recovering' || dataStatus === 'waiting' || !!state.syncIssue || state.syncStatus === 'CHECK' || state.syncStatus === 'OTHER' || !!rejected
  const canReview = !!onRecheckSession && !localOnly && (!state.writable || state.syncStatus === 'OTHER') && !workout.finish
  const canRetrySync = showSyncDetails && state.writable && !localOnly && !workout.finish
  const canReconnect = localOnly && !!onReconnect && !workout.finish
  const hasApprovalForm = workout.approvalResults.some(result => result.status === 'PENDING') || !!workout.pendingResolution
  const messages = saveMessages(state, { localIssue, localOnly, accountIssue, finish: finishRecovery ? finishDescription : undefined })
  const explainsError = !!saveError && (!!localIssue || !!state.syncIssue || draftRecovery)
  const hasSaveAction = draftRecovery || canRetrySync || canReview || !!onReopenLocal || canReconnect || explainsError
  const renderExercise = (at: number, preview = false) => {
    const exercise = exercises[at]
    if (!exercise) return null
    const weight = 'sets' in exercise ? exercise : undefined
    const activity = 'plan' in exercise ? exercise : undefined
    const previousCardio = activity && (currentCardioReference?.id === activity.id ? currentCardioReference.reference
      : cardioSuggestions?.get(activity.id)?.value?.previous)
    const navigation = <ExerciseNavigation previous={items[at - 1]} next={items[at + 1]} onList={() => setModal('list')} onGo={go} preview={preview} />
    const id = exercise.id
    const started = model.weightStarted(workout, id)
    const resting = model.restRemaining(workout, now, id) > 0
    const preparing = !!weight && !started && !resting && !isWeightDone(weight)
    const memoKey = preparing ? id + ':preparation' : id
    const open = memoOpen[memoKey] ?? preparing
    return <>
      {weight && <WeightFocus preview={preview} weight={weight} position={at + 1} manufacturers={manufacturers} deload={workout.initialPlan.routineId === null}
        description={exerciseDescription(definitions.find(d => d.id === weight.standardId) ?? { id: weight.standardId, name: weight.name, aliases: [] })}
        preparing={preparing}
        resting={!started || resting || id === workout.currentExerciseId && endingRest}
        completionProtected={id === workout.currentExerciseId && restProtected} editing={!preview && editing}
        memoOpen={open} onMemoToggle={() => setMemoOpen(value => ({ ...value, [memoKey]: !open }))}
        memoContent={<CombinationMemo preview={preview} hiddenLabel compact exerciseId={weight.standardId} equipment={weight} active={visible && open && !preview} />}
        progressNote={workout.snapshot.sessionExercises.some(e => e.id === id && e.replacesInitialExerciseId) ? '바꾼 운동 ' + weight.sets.filter(s => s.result).length + '/' + weight.sets.length + '세트' + (demo ? '' : ' · 원래 계획을 달성했는지는 운동을 저장한 뒤 알 수 있어요.') : changedCombination ? demo ? '오늘만 바꾼 구성' : '오늘만 바꾼 구성 · 승인 중량 검토에서 제외' : undefined}
        approvalNote={workout.approvalResults.some(r => r.sessionExerciseId === id && r.status === 'PENDING') ? '승인 확인 필요' : '승인 요청 상태 확인'}
        onReps={(ordinal, reps) => {
          feedback.clearError()
          if (controller.getSnapshot().workout) controller.draft(id, ordinal, { reps })
        }}
        onComplete={complete} onUndo={ordinal => setModal({ undo: ordinal })} onAddSet={addSet}
        onExcludeSet={ordinal => void act(w => {
          if (w.snapshot.performedSets.some(s => s.sessionExerciseId === id && s.ordinal === ordinal)) throw new WorkoutActionError('완료 기록을 먼저 취소해 주세요.')
          const plan = w.snapshot.appliedPlan.weightExercises.find(p => p.sessionExerciseId === id)!
          model.updateTargets(w, id, plan.setCount - 1, plan.minReps, plan.maxReps)
          w.excludedSetOrdinals = { ...w.excludedSetOrdinals, [id]: [...(w.excludedSetOrdinals?.[id] ?? []), ordinal] }
        })}
        onWeight={() => setModal('weight')} onEdit={() => setEditing(true)}
        onList={() => setModal('list')} onEnd={requestEnd} exit={exit}
        editTools={<>{visible && !blocked && <EquipmentEditor key={`${id}:${!!equipmentApi}`} equipment={weight} manufacturers={manufacturers} editingWeight={!editing || modal === 'weight'}
          readWeight={async (value, field, signal) => {
            feedback.clear()
            if (field === 'loadType') {
              if (weight.working) return roundWeightToLoadStep(weight.working, value.loadType)
              feedback.show('부하 방식을 적용하기 전에 진행 중량을 입력해 주세요.', 'warning')
              return null
            }
            try {
              if (equipmentApi) {
                const { items: [recent] } = await readWithDeadline(signal, readSignal => equipmentApi.recentPerformance(workout,
                  [{ ...value, key: id, standardExerciseId: weight.standardId, sourcePlacementId: null }], readSignal))
                return suggestedWeight({ status: 'ready', value: recent })
              }
            } catch (error) {
              if (signal.aborted) return null
              if (boundaryError(error)) { onInvalidEquipment?.(error); return null }
            }
            feedback.show('이전 중량을 확인하지 못했어요. 연결을 확인한 뒤 다시 적용해 주세요.', 'error')
            return null
          }}
          onApply={async (value, kg) => {
            if (kg === undefined) return false
            const saved = await act((w, time) => {
              model.changeEquipment(w, id, value)
              model.changeWeight(w, id, kg, false, time)
            })
            if (saved) feedback.show('다음 세트부터 적용했어요.')
            return saved
          }} />}
          <Card><p className="muted small">변경은 이번 운동에만 적용돼요. 완료 세트를 취소한 뒤 교체하거나 제외할 수 있어요.</p>
            <Button onClick={() => setModal('add')}><AddLabel>다음 종목 추가</AddLabel></Button>
            <Button disabled={weight.sets.some(s => !!s.result)} onClick={() => setModal('replace')}>현재 종목 교체</Button>
            <Button variant="danger" disabled={weight.sets.some(s => !!s.result) || items.length < 2} onClick={() => setModal('remove')}>현재 종목 제외</Button>
          </Card></>} />}
      {activity && <CardioFocus key={id} preview={preview} cardio={{ ...activity, previous: previousCardio ?? undefined }} activeMs={activity.activeMs} estimate={estimateCardio} navigation={navigation} editing={!preview && editing}
        onEdit={() => setEditing(v => !v)} onUndo={() => setModal('undo-cardio')}
        onDraft={patch => { feedback.clearError(); controller.cardioDraft(id, patch) }}
        onCancelReview={() => void act(w => { if (w.timers[id]) w.timers[id].reviewing = false })}
        editTools={<Card><p className="muted small">이번 운동에만 적용돼요. 제외하려면 진행 중인 측정을 멈추고, 완료한 기록은 먼저 취소해 주세요.</p>
          <Button onClick={() => setModal('add')}><AddLabel>종목 추가</AddLabel></Button>
          <Button disabled={activity.phase === 'completed' || activity.phase === 'skipped'} onClick={() => setModal('edit-cardio')}>유산소 계획 편집</Button>
          <Button variant="danger" disabled={!!workout.snapshot.cardioResults.find(c => c.sessionActivityId === id) || activity.phase === 'running' || items.length < 2} onClick={() => setModal('remove')}>현재 종목 제외</Button></Card>} />}
      {activity && <WorkoutExit {...exit} preview={preview} />}
    </>
  }
  return <EntryPause value={entryPause}>
    <WorkoutFrame hidden={!visible} routine={workout.initialPlan.routineName} deload={workout.initialPlan.routineId === null} exerciseScroll={exerciseScroll}
      feedback={<Toast toast={feedback.toast ?? readRecovery?.toast ?? null} onDismiss={feedback.toast ? feedback.dismiss : readRecovery?.dismiss ?? feedback.dismiss} passThrough
        bottomClearance="max(0px, calc(var(--workout-footer-height, 0px) - env(safe-area-inset-bottom)))" />}
      workoutMs={clocks.workoutMs} weightTime={{ accumulatedMs: clocks.accumulatedWeightMs, emphasized: performingWeight }}
      position={warmup ? 0 : index + 1} count={items.length}
      flash={visual.top} restScreen={restScreen}
      timerHeading={timerHeading} timerLabel={timerLabel} timer={timer} clockRef={clock}
      phase={`${timerHeading}:${activity?.phase ?? ''}`} swipeDestination={swipeDestination}
      navigation={weight && !warmup ? { previous: items[index - 1], next: items[index + 1], onGo: go } : undefined}
      swipe={!warmup && index >= 0 ? { currentId: id, previous: items[index - 1], next: items[index + 1],
        renderPreview: next => renderExercise(exercises.findIndex(exercise => exercise.id === next), true),
        disabled: !visible || blocked || !!modal || editing, canMove: () => !action.current, onGo: next => go(next, true) } : undefined}
      cardioFocus={!!activity && !warmup}
      onHome={onHome} backLabel={backLabel} onEnd={requestEnd} paused={!!pausedReason}
      actions={actions || footerRecommendation ? <>{footerRecommendation}{actions}</> : undefined}
      actionsBlocked={finishInFlight} footerGuard={footerRepeatGuard}
      statusMessage={statusMessage} dataStatus={dataStatus} syncing={state.syncStatus === 'SENDING'}
      onDataStatusDetails={() => setSaveDetailsOpen(open => !open)}
      saveDetails={saveDetailsOpen && <section className={styles.saveStatus} aria-label="데이터 저장 상태">
        <div className={styles.saveHeading}><h2>데이터 저장 상태</h2>
          <DialogClose onClick={() => setSaveDetailsOpen(false)} /></div>
        <SaveLocations {...workoutSaveLocations(state, finishInFlight, localOnly)} />
        {messages.map(message => <SaveNote key={message.title} {...message} />)}
        {hasSaveAction && <div className={styles.saveActions}>
          {draftRecovery && <NoticeButton icon loading={state.pending > 0} onClick={() => void controller.retryDrafts()}>{draftSaveFailure.retry}</NoticeButton>}
          {canRetrySync && <NoticeButton icon disabled={syncCoolingDown} pending={state.syncStatus === 'SENDING' || reopeningLocal}
            onClick={() => void controller.retrySync()}>
            {state.syncStatus === 'READ' ? '운동 정보 다시 조회' : '저장 결과 확인'}
          </NoticeButton>}
          {canReview && <NoticeButton icon onClick={onRecheckSession}>운동 정보 다시 확인</NoticeButton>}
          {onReopenLocal && <NoticeButton icon loading={reopeningLocal} onClick={onReopenLocal}>이 기기의 운동 다시 확인</NoticeButton>}
          {canReconnect && <NoticeButton icon onClick={onReconnect}>로그인 상태 확인</NoticeButton>}
          {explainsError && <ErrorDetails details={saveError} onOpen={setOpenedError} />}
        </div>}
        {syncCoolingDown && <p className="muted small">안내된 대기 시간이 지나면 다시 확인할 수 있어요.</p>}
        {notices}
        {saveError && !explainsError && <ErrorDetailsLine details={saveError} onOpen={setOpenedError} />}
        {state.lastSyncFailure && <ErrorDetailsLine details={state.lastSyncFailure} title="최근 재시도 오류" onOpen={setOpenedError} />}
        <FootNote>{draftRecovery ? draftSaveFailure.next : hasApprovalForm ? '완료한 세트와 이전 기록은 그대로예요.' : '미완료 입력은 이 기기에만 남아요.'}</FootNote>
      </section>}>
      <fieldset inert={finishInFlight} disabled={blocked && !finishInFlight && !(entryReason && openPickers)} className={styles.controls}>
        {warmup ? <Warmup next={weight ? { name: weight.name, target: `${weight.working || '중량 미지정'}kg · ${weight.min}–${weight.max}회 × ${weight.plannedCount ?? weight.sets.length}세트`,
          equipment: equipmentLabel(weight, manufacturers) } : { name: activity!.plan.name, target: '목표 ' + formatDuration(activity!.plan.targetSeconds * 1000) }} /> : renderExercise(index)}
        {warmup && <WorkoutExit {...exit} />}
      </fieldset>
    </WorkoutFrame>
    {openedError && <ErrorDetailsDialog details={openedError} onClose={() => setOpenedError(undefined)} />}
    {modal === 'list' && <ExerciseList saveIssue={issue} current={id} weights={weights.map(w => ({ id: w.id, name: w.name, status: `${w.sets.filter(s => s.result).length}/${w.plannedCount ?? w.sets.length}세트 완료` }))}
      cardio={cardio.map(c => ({ id: c.id, name: c.plan.name, status: c.phase === 'completed' ? '완료' : c.phase === 'skipped' ? '건너뜀' : '진행/준비' }))}
      onClose={() => setModal(null)} onSelect={go} onApply={order => void actAndArrive(w => model.reorderExercises(w, order), true)} />}
    {modal === 'weight' && weight && <WeightChange saveIssue={issue} weight={weight} progressionAllowed={workout.initialPlan.routineId !== null && matchesOriginalCombination(workout.initialPlan, workout.snapshot, id)}
      progressionNote="승인을 요청하고, 저장한 뒤 적용 결과를 알려드려요." onClose={() => setModal(null)}
      onSave={async (value, mode) => {
        feedback.clear()
        const saved = await act(w => model.changeWeight(w, id, value, mode === 'progression', Date.now()), true)
        if (saved && mode === 'today') feedback.show('다음 세트부터 적용했어요.')
      }} />}
    {(modal === 'add' || modal === 'replace') && <SessionExerciseSearch saveIssue={issue} replace={modal === 'replace'} exercises={definitions}
      onClose={() => setModal(null)} onSelect={exercise => void act(w => {
        const index = w.snapshot.appliedPlan.weightExercises.findIndex(e => e.sessionExerciseId === id)
        if (modal === 'replace') model.replaceWeight(w, id, exercise.id, exercise.name, undefined, exercise.loadSemantics)
        else {
          model.addWeight(w, exercise.id, exercise.name, undefined, undefined, exercise.loadSemantics)
          if (index >= 0) {
            const plan = w.snapshot.appliedPlan.weightExercises
            const addition = plan.pop()!
            plan.splice(index + 1, 0, addition)
          }
        }
      }, true)} />}
    {modal === 'cardio' && <SessionCardioPlan saveIssue={issue} activities={activities} index={cardio.length} onClose={() => setModal(null)} onSave={plan => void act(w => model.addCardio(w, plan), true)} />}
    {modal === 'edit-cardio' && activity && <SessionCardioPlan saveIssue={issue} activities={activities} index={index - weights.length} plan={activity.plan}
      canReplace={activity.phase === 'ready' && !workout.timers[id]?.startedAt} onClose={() => setModal(null)} onSave={plan => void act(w => {
        if (plan.standardExerciseId !== activity.plan.standardExerciseId || plan.activityId !== activity.plan.activityId) model.replaceCardio(w, id, plan, createSetId)
        else model.updateCardioPlan(w, id, plan, estimateCardio)
      }, true)} />}
    {modal === 'remove' && <ConfirmWorkoutAction tone="destructive" saveIssue={issue} title="현재 종목을 제외할까요?"
      message={<>이번 운동에서만 제외돼요.<br />루틴과 시작 당시 계획은 유지돼요.</>} action="종목 제외"
      onClose={() => setModal(null)} onConfirm={() => void actAndArrive(w => model.removeExercise(w, id), true)} />}
    {typeof modal === 'object' && modal && <ConfirmWorkoutAction saveIssue={issue} title="세트 완료를 취소할까요?" message="세트가 미완료로 돌아가고 입력값은 복원돼요." action="완료 취소"
      onClose={() => setModal(null)} onConfirm={() => void undoSet(modal.undo)} />}
    {modal === 'undo-cardio' && <ConfirmWorkoutAction saveIssue={issue} title="유산소 완료를 취소할까요?" message="타이머가 일시정지 상태로 돌아가요." action="완료 취소"
      onClose={() => setModal(null)} onConfirm={() => void act(w => {
        const record = w.snapshot.cardioResults.find(c => c.sessionActivityId === id)
        if (record) model.undoCardio(w, record.id)
        if (w.timers[id]) w.timers[id].reviewing = false
      }, true)} />}
    {modal === 'cancel' && <ConfirmWorkoutAction tone="destructive" saveIssue={issue} title="운동을 취소할까요?" dismiss="계속 운동"
      message={demo ? <>지금까지 체험한 내용이 모두 사라져요.<br />결과를 보려면 운동 종료를 이용해 주세요.</>
        : <>이번 기록은 모두 지워지고 되돌릴 수 없어요.<br />기록을 남기려면 운동 종료를 이용해 주세요.</>}
      action="운동 취소" pending={cancelling} onClose={() => { if (!cancelling) setModal(null) }} onConfirm={() => void cancelWorkout()} />}
    {modal === 'end' && <ConfirmWorkoutAction tone="warning" saveIssue={issue} title="운동을 종료할까요?"
      message={<>미완료 종목이 있어요.<br />{demo ? '완료한 내용만 결과에 표시돼요.' : '완료한 기록만 요약에 표시돼요.'}</>}
      action="운동 종료" pending={finishing} onClose={() => { if (!finishing) setModal(null) }} onConfirm={() => void end()} />}
  </EntryPause>
}
