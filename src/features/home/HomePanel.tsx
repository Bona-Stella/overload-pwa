import { StatusMark } from '../../components/icons/Glyph.tsx'
import { cardioRecordedValue } from '../workout-online/cardio-measurement.ts'
import { compactDuration, formatDuration } from '../../components/duration.ts'
import type { ReactNode } from 'react'
import { useContext, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { ErrorDetails } from '../../components/common-ui/ErrorDetails.tsx'
import { useRetryDelay } from '../../components/useRetryDelay.ts'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { ContentError, EmptyState } from '../../components/common-ui/ContentFeedback.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { usePageRead } from '../../app/usePageRead.ts'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { chevronRight } from '../../components/icons/common.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { ConnectedDropdown } from '../../components/common-ui/ConnectedDropdown.tsx'
import { WeekDatePlaceholders } from '../../components/common-ui/WeekDateGrid.tsx'
import dropdown from '../../components/common-ui/ConnectedDropdown.module.css'
import type { AppTab } from '../../app/types.ts'
import type { WorkoutApi } from '../workout-online/api.ts'
import type { OnlineState } from '../workout-online/controller.ts'
import type { Routine, RoutineList, Scope, Session } from '../workout-online/types.ts'
import type { StatisticsApi } from '../statistics/api.ts'
import type { TrainingSchedule } from '../workout-online/useTrainingSchedule.ts'
import { HomeTrainingHeader } from './HomeTrainingHeader.tsx'
import { activeCardio, activeWeights, addDays, dateInZone, dayOfWeek, dayStatus, weekdays, weekDates } from './model.ts'
import { boundaryError, readAccessDenied, readSelectedRoutine, routineDetailKey } from './load.ts'
import type { HomeData, HomeWeek } from './load.ts'
import { loadRecent } from './recent.ts'
import { HomeReviewContext } from '../../app/review-context.ts'
import { useStartupReveal } from '../../app/useStartupReveal.ts'
import { supportsWorkoutEditing } from '../workout-local/lock.ts'
import { RecentWorkout } from './RecentWorkout.tsx'
import { RecentWorkoutHeading } from '../../components/common-ui/RecentWorkoutHeading.tsx'
import { DeloadMoon } from '../../components/DeloadMoon.tsx'
import { scheduleRoutineLabel } from './tags.ts'
import { DeloadReadOnlyNotice } from '../deload/DeloadReadOnlyNotice.tsx'
import { presetNumber } from '../workout-online/preset-schedule.ts'
import { PresetNumberBadge } from '../workout-online/PresetControls.tsx'
import type { SchedulePreset } from '../workout-online/preset-schedule.ts'
import type { ActiveWorkoutProgress, PlanWeight, PlanCardio } from './active-workout.ts'
import filterStyles from '../../components/common-ui/FilterTags.module.css'
import optionText from '../../components/common-ui/RoutineOptionText.module.css'
import { RoutineTag } from '../../components/common-ui/RoutineTag.tsx'
import styles from './Home.module.css'

const wordmark = new URL('../../assets/OVERLOAD_white_transparent_4x.png', import.meta.url).href

export function HomeHeader({ children }: { children?: ReactNode }) {
  return <header className={styles.homeHeader}><img className={styles.brand} src={wordmark} alt="OVERLOAD" width={3624} height={428} />{children ?? <span className={styles.headerIcon}><DeloadMoon /></span>}</header>
}

function HomePlaceholder({ area }: { area: 'today' | 'week' | 'recent' | 'chooser' }) {
  return <div className={styles.placeholder} data-loading-skeleton={`home-${area}`} aria-hidden="true"><span />{area === 'today' && <><span /><span /></>}</div>
}

export function HomeStartup({ label = '홈 정보를 확인하는 중입니다.' }: { label?: string }) {
  return <section className={styles.home} aria-label="홈" aria-busy="true">
    <span role="status" className="sr-only">{label}</span>
    <HomeHeader />
    <Card hero className={styles.today} aria-label="오늘의 루틴"><HomePlaceholder area="today" /></Card>
    <HomePlaceholder area="chooser" />
    <Card className={styles.week} aria-label="이번 주 일정"><HomePlaceholder area="week" /></Card>
    <section className={styles.recent} aria-label="최근 운동"><HomePlaceholder area="recent" /></section>
  </section>
}

export function RoutinePlan({ routine }: { routine: Routine }) {
  return <PlanList weights={activeWeights(routine).map(weight => ({ ...weight, weightKg: weight.approvedWeightKg }))} cardio={activeCardio(routine)} />
}
function PlanList({ weights, cardio }: { weights: PlanWeight[]; cardio: PlanCardio[] }) {
  return <>
    <div className={styles.planSection}><h3>WEIGHT <span>총 {weights.length}종목</span></h3><ol>{weights.map(p => <li key={p.id}><span title={p.exerciseName}>{p.exerciseName}</span><strong>{p.weightKg == null ? '중량 미확인' : p.weightKg + 'kg'} · {p.setCount}세트 · {p.minReps === p.maxReps ? p.minReps : `${p.minReps}~${p.maxReps}`}회</strong></li>)}</ol>{!weights.length && <p className={styles.emptyPlan}>계획된 웨이트 없음</p>}</div>
    <div className={styles.planSection}><h3>CARDIO <span>총 {cardio.length}종목</span></h3><ol>{cardio.map(p => <li className={styles.cardioPlan} key={p.id}><span title={p.plan.name}>{p.plan.name}</span><strong>{compactDuration(p.plan.targetSeconds * 1000)}{p.plan.targetDistanceKm !== null && ' · ' + cardioRecordedValue(p.plan.targetDistanceKm) + 'km'}</strong></li>)}</ol>{!cardio.length && <p className={styles.emptyPlan}>유산소 계획 없음</p>}</div>
  </>
}
function ActiveRoutine({ routineName, progress }: {
  routineName: string; progress: ActiveWorkoutProgress
}) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const interval = window.setInterval(tick, 1000)
    window.addEventListener('pageshow', tick)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('pageshow', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  const plannedSets = progress.weights.reduce((sum, weight) => sum + weight.setCount, 0)
  return <Card hero className={styles.today} aria-label="진행 중인 운동">
    <div className={styles.kicker}><span>진행 중인 운동</span><span className={styles.activeStatus}>{progress.status(now)}</span></div>
    <h2>{routineName}</h2>
    <div className={styles.activeSummary}><span>전체 경과시간 <strong>{formatDuration(Math.max(0, now - progress.startedAt))}</strong></span>
      <span>웨이트 <strong>{progress.completedSets}/{plannedSets}세트</strong></span></div>
    <PlanList weights={progress.weights} cardio={progress.cardio} />
  </Card>
}
type Props = {
  readIssue?: string | null
  enabled?: boolean
  visible?: boolean
  startupHome?: boolean
  deletedRecords?: ReadonlySet<string>
  recentFinish?: { id: string; workoutDate: string; routineId: string | null }
  scope: Scope; routines: RoutineList['routines']; api: WorkoutApi; training: TrainingSchedule; statistics: StatisticsApi; visit: number;
  refreshKey: string; active: Session | null; sharedWorkoutBusy?: boolean; attempt: boolean; busy: boolean; localReady: boolean; localIssue?: string; issue: string | null;
  progress?: ActiveWorkoutProgress
  action?: 'start' | 'retry' | 'resume' | null
  startUnconfirmed?: boolean
  issueDetails?: OnlineState['issueDetails']; retryAt?: number
  startIssueTone?: 'warning'
  onStart: (routine: Routine) => Promise<void>; onResume: () => void; onRetry: () => void; onNavigate: (tab: AppTab) => void;
  onHistory?:()=>void; onOpen: (id: string) => void; onInvalid: (error: unknown) => void
  onOpenRoutine?: (id: string, trigger: HTMLButtonElement) => void
  onRefreshRoutines?: () => void
  routineRefreshes?: OnlineState['routineRefreshes']
  onRetryRoutineRefresh?: (routineId: string) => void
  onReadPending?: (pending: boolean) => void
  onNavigationReady?: (ready: boolean) => void
  sharedOverviewRevision?: string
  tabRefreshing?: boolean
  deloadHeader?: ReactNode
  deloadBlocked?: boolean
  generalRecordsOnly?: boolean
  recentSessionScope?: 'GENERAL'
}
type RoutineOverride = { date: string; routineId: string | null }

function routineSelection(summaries: RoutineList['routines'], assignments: HomeData['schedule']['assignments'],
  today: string, override: RoutineOverride | null) {
  const temporary = override?.date === today ? override.routineId : undefined
  const overrideId = temporary && summaries.some(routine => routine.id === temporary) ? temporary : null
  const defaultId = assignments.find(assignment => assignment.dayOfWeek === dayOfWeek(today))?.routineId
  const restSelected = temporary === null
  return { defaultId, overrideId, restSelected, chosenId: restSelected ? null : overrideId ?? defaultId }
}

export function HomePanel(props: Props) {
  const review = useContext(HomeReviewContext)
  const editingSupported = supportsWorkoutEditing()
  const { scope, routines, api, training, statistics, refreshKey, sharedOverviewRevision } = props
  const canRead = props.enabled !== false && props.visible !== false
  const { schedule, protection, analysis, refresh } = training
  const [clock, setClock] = useState(() => new Date())
  const [reload, setReload] = useState(0)
  const lastWeekReload = useRef(0)
  const weekFlight = useRef<AbortController | null>(null)
  const [override, setOverride] = useState<RoutineOverride | null>(null)
  const [changingRoutine, setChangingRoutine] = useState(false)
  const [selectionIssue, setSelectionIssue] = useState<string | null>(null)
  const [weekly, setWeekly] = useState<{ key: string; context: string; finishId?: string; data: HomeWeek } | null>(null)
  const [weekFailed, setWeekFailed] = useState<string | null>(null)
  const [recent, setRecent] = useState<{ context: string; request: string; data?: Awaited<ReturnType<typeof loadRecent>>; failed?: boolean } | null>(null)
  const [detailFailure, setDetailFailure] = useState<string | null>(null)
  const [details, setDetails] = useState(() => new Map<string, Routine>())
  const invalid = useRef(props.onInvalid)
  useEffect(() => { invalid.current = props.onInvalid }, [props.onInvalid])
  useEffect(() => {
    const tick = () => setClock(new Date())
    const interval = window.setInterval(tick, 30000)
    window.addEventListener('pageshow', tick); document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(interval); window.removeEventListener('pageshow', tick); document.removeEventListener('visibilitychange', tick) }
  }, [])
  const zone = schedule?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const today = dateInZone(clock, zone)
  const [fromDate, , , , , , sunday] = weekDates(today)
  const toDateExclusive = addDays(sunday, 1)
  const preset = schedule?.presets.find(p => p.id === schedule.activeId)
  const owner = scope.userId + ':' + scope.dataGeneration
  const context = [owner, zone, fromDate].join('|')
  const { defaultId, chosenId } = routineSelection(routines, preset?.assignments ?? [], today, preset ? override : null)
  const acknowledged = props.progress?.confirmedFinished ? props.active : null
  const recentFinish = acknowledged
    ? { id: acknowledged.id, workoutDate: acknowledged.workoutDate, routineId: acknowledged.initialPlan.routineId }
    : props.recentFinish
  const finishId = defaultId && recentFinish?.routineId === defaultId && recentFinish.workoutDate === today
    ? recentFinish.id : undefined
  const requestKey = [context, schedule?.activeId, preset?.version, schedule?.appliedVersion, refreshKey, reload, finishId].join('|')
  const recentContext = JSON.stringify([owner, props.recentSessionScope, props.generalRecordsOnly, zone])
  const recentRequest = JSON.stringify([recentContext, refreshKey, today, reload])
  const chosenVersion = routines.find(routine => routine.id === chosenId)?.version
  const detailKey = chosenId && chosenVersion !== undefined ? routineDetailKey(scope, chosenId, chosenVersion) : null
  const detail = detailKey ? details.get(detailKey) : undefined
  const detailRequest = [detailKey, refreshKey, reload].join('|')
  const detailFailed = !!detailKey && detailFailure === detailRequest
  const wantsDetail = !!detailKey && !props.active && !props.attempt && !props.routineRefreshes?.has(chosenId!)
  const detailPending = canRead && wantsDetail && !detail && !detailFailed
  const hasSchedule = !!preset
  const canChooseRoutine = canRead && hasSchedule && !props.active && !props.attempt && !protection
  const routineRead = usePageRead(canChooseRoutine)
  const cancelRoutineRead = routineRead.cancel
  const selectionContext = JSON.stringify([context, today, schedule?.activeId, preset?.version, refreshKey, canChooseRoutine])
  const [previousSelectionContext, setPreviousSelectionContext] = useState(selectionContext)
  if (previousSelectionContext !== selectionContext) {
    setPreviousSelectionContext(selectionContext)
    setChangingRoutine(false)
    setSelectionIssue(null)
  }
  useLayoutEffect(() => cancelRoutineRead, [cancelRoutineRead, selectionContext])

  function chooseRoutine(next: RoutineOverride | null) {
    if (!canChooseRoutine || holdingPlan) return
    routineRead.cancel()
    setSelectionIssue(null)
    const { chosenId: id } = routineSelection(routines, preset?.assignments ?? [], today, next)
    const version = routines.find(routine => routine.id === id)?.version
    if (!id || version === undefined || details.has(routineDetailKey(scope, id, version))) {
      setChangingRoutine(false)
      setOverride(next)
      return
    }
    setChangingRoutine(true)
    void routineRead.read(signal => readSelectedRoutine(scope, api, id, version, signal), routine => {
      setDetails(previous => new Map(previous).set(routineDetailKey(scope, id, version), routine))
      setOverride(next)
      setChangingRoutine(false)
    }, error => {
      setChangingRoutine(false)
      if (boundaryError(error) || readAccessDenied(error)) setDetails(new Map())
      if (boundaryError(error)) invalid.current(error)
      setSelectionIssue(readFailure(error, '선택한 루틴을 불러오지 못했어요.'))
    })
  }
  useEffect(() => {
    if (!canRead || !wantsDetail || !detailKey || !chosenId || chosenVersion === undefined || detail || detailFailed) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => readSelectedRoutine(scope, api, chosenId, chosenVersion, signal)).then(value => {
      if (!abort.signal.aborted) setDetails(previous => new Map(previous).set(detailKey, value))
    }).catch(error => {
      if (abort.signal.aborted) return
      if (boundaryError(error) || readAccessDenied(error)) setDetails(new Map())
      if (boundaryError(error)) invalid.current(error)
      setDetailFailure(detailRequest)
    })
    return () => abort.abort()
  }, [scope, api, canRead, detailRequest, detailKey, chosenId, chosenVersion, detail, detailFailed, wantsDetail])

  const readWeek = useEffectEvent(() => {
    if (weekFlight.current || weekly?.key === requestKey || weekFailed === requestKey) return
    const share = lastWeekReload.current === reload ? sharedOverviewRevision : undefined
    lastWeekReload.current = reload
    const abort = new AbortController()
    weekFlight.current = abort
    void readWithDeadline(abort.signal, signal => statistics.overview(scope, { fromDate, toDateExclusive }, signal, share)).then(overview => {
      if (!abort.signal.aborted) setWeekly({ key: requestKey, context, finishId, data: { overview } })
    }).catch(error => {
      if (abort.signal.aborted) return
      if (boundaryError(error) || readAccessDenied(error)) { setWeekly(null); setDetails(new Map()) }
      if (boundaryError(error)) invalid.current(error)
      setWeekFailed(requestKey)
    }).finally(() => {
      if (weekFlight.current === abort) weekFlight.current = null
    })
  })
  // The record tab can join an Overview already started by Home.
  useEffect(() => () => {
    weekFlight.current?.abort()
    weekFlight.current = null
  }, [props.enabled, hasSchedule, requestKey, statistics, scope])
  useEffect(() => {
    if (canRead && hasSchedule) readWeek()
  }, [canRead, hasSchedule, requestKey, statistics, scope])

  const readRecent = useEffectEvent(() => {
    if (recent?.request === recentRequest) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => loadRecent(api, scope, signal, props.recentSessionScope)).then(data => {
      if (!abort.signal.aborted) setRecent({ context: recentContext, request: recentRequest, data })
    }).catch(error => {
      if (abort.signal.aborted) return
      if (boundaryError(error)) invalid.current(error)
      setRecent(previous => ({ context: recentContext, request: recentRequest, failed: true,
        data: !readAccessDenied(error) && !boundaryError(error) && previous?.context === recentContext ? previous.data : undefined }))
    })
    return () => abort.abort()
  })
  useEffect(() => {
    if (canRead) return readRecent()
  }, [api, scope, recentRequest, canRead])
  const data = useMemo(() => schedule && preset ? { summaries: routines, schedule: { version: schedule.appliedVersion ?? '0', assignments: preset.assignments },
    routines: new Map(detail ? [[detail.id, detail]] : []), unavailable: detailFailed && chosenId ? [chosenId] : [] } : null,
  [schedule, preset, routines, detail, detailFailed, chosenId])
  const loading = !data && training.loading
  const week = hasSchedule && weekly?.context === context ? weekly.data : null
  const weekUnavailable = weekly?.key !== requestKey && weekFailed === requestKey || !hasSchedule && !training.loading
  const finishPending = !!finishId && (!week || weekly?.finishId !== finishId) && !weekUnavailable
  const recentResult = recent?.context === recentContext ? recent : null
  const recentRows = recentResult?.data?.filter(row => !props.deletedRecords?.has(row.id) && (!props.generalRecordsOnly || row.routineId !== null))
  const displayRecentRows = !props.recentSessionScope && !props.generalRecordsOnly && recentResult?.data?.length && !recentRows?.length ? undefined : recentRows
  useStartupReveal(!!props.startupHome && props.enabled !== false && !props.busy && !training.loading &&
    !detailPending && (!!data || !loading) && (!!week || weekUnavailable))
  const effectiveProtection = protection === undefined ? training.period?.status : protection
  const protectedView = effectiveProtection === 'ACTIVE' || effectiveProtection === 'COMPLETED'
  const refreshIssue = props.readIssue ?? training.issue
    ?? (week && weekUnavailable ? '이번 주 일정을 새로 불러오지 못했어요.' : undefined)
    ?? (displayRecentRows && recentResult?.failed ? '최근 운동을 모두 불러오지 못했어요.' : undefined)
  const refreshing = props.busy || training.loading || detailPending || hasSchedule && !weekUnavailable && weekly?.key !== requestKey
    || recentResult?.request !== recentRequest
  const settledPlan = !!data && !training.loading && !detailPending && (weekly?.key === requestKey || weekUnavailable)
  const plan = useMemo(() => ({ data, week, today, override, schedule }), [data, week, today, override, schedule])
  const [lastPlan, setLastPlan] = useState<typeof plan | null>(null)
  if (canRead && settledPlan && week && !detailFailed && lastPlan !== plan) setLastPlan(plan)
  else if ((!data || detailFailed || weekUnavailable && !week) && lastPlan) setLastPlan(null)
  // A visible Home can learn about a new schedule or routine version before its detail and Overview arrive.
  const holdingPlan = props.startupHome === true && !!data && !!lastPlan && !settledPlan && !detailFailed
    && (!weekUnavailable || !!week) && !finishPending && !props.active && !props.attempt
  const shown = holdingPlan ? lastPlan : plan
  const { onReadPending } = props
  useLayoutEffect(() => { onReadPending?.(canRead && refreshing) }, [onReadPending, canRead, refreshing])
  const navigationReady = canRead && !refreshing && !training.busy
    && (!!protection || !training.analysisPending)
  const { onNavigationReady } = props
  useLayoutEffect(() => { onNavigationReady?.(navigationReady) }, [onNavigationReady, navigationReady])
  return <HomeView {...props} localReady={props.localReady && editingSupported}
    localIssue={props.localIssue ?? (!editingSupported ? '이 환경에서 운동 편집 잠금을 사용할 수 없어요.' : undefined)}
    data={shown.data} selection={{ override: shown.override, setOverride: chooseRoutine }} detailPending={!holdingPlan && detailPending}
    changingRoutine={changingRoutine} updatingPlan={holdingPlan}
    startReadIssue={props.readIssue ?? training.issue}
    week={shown.week ?? undefined} weekFailed={weekUnavailable} finishPending={finishPending} today={shown.today} loading={loading}
    homeFailed={!!training.issue && !data} refreshing={refreshing}
    recentRows={displayRecentRows} recentFailed={recentResult?.failed}
    canStart={canRead && editingSupported && props.localReady && !props.readIssue && training.canWrite && !holdingPlan && !props.deloadBlocked}
    protectedView={protectedView}
    completionRestDay={effectiveProtection === 'COMPLETED' || training.completionRestDay}
    hideChooser={effectiveProtection === 'COMPLETED'}
    headerActions={effectiveProtection === 'ACTIVE' ? <DeloadReadOnlyNotice /> : undefined}
    refreshIssue={selectionIssue ?? refreshIssue} feedbackVisible={props.startupHome !== false}
    header={props.deloadHeader ?? <HomeTrainingHeader analysis={analysis} protection={protection} />}
    appliedScheduleName={shown.schedule?.appliedVersion != null
      ? shown.schedule.presets.find(preset => preset.id === shown.schedule?.activeId)?.name : undefined}
    presetFilter={shown.schedule ? { presets: shown.schedule.presets, activeId: shown.schedule.activeId, visit: props.visit } : undefined}
    showHttpNote={!!review && !editingSupported} onRefresh={() => {
      if (props.onRefreshRoutines) props.onRefreshRoutines()
      else { refresh(); setReload(n => n + 1) }
    }} />
}

type HomeViewData = Pick<HomeData, 'summaries' | 'routines'> & Partial<Pick<HomeData, 'recentRows'>> & {
  schedule: Pick<HomeData['schedule'], 'assignments' | 'version'>
  overview?: Pick<HomeData['overview'], 'plannedDays'>
  unavailable?: string[]
}

type HomeViewProps = Pick<Props, 'action' | 'attempt' | 'busy' | 'sharedWorkoutBusy' | 'localReady' | 'localIssue' | 'issue' | 'issueDetails' | 'retryAt' | 'startUnconfirmed' | 'startIssueTone' | 'onStart' | 'onResume' | 'onRetry' | 'onNavigate' | 'onHistory' | 'onOpen' | 'onOpenRoutine' | 'routineRefreshes' | 'onRetryRoutineRefresh'> & {
  refreshIssue?: string
  feedbackVisible?: boolean
  active: Pick<Session, 'initialPlan'> | null
  progress?: ActiveWorkoutProgress
  data?: HomeViewData | null
  recentRows?: HomeData['recentRows']
  recentFailed?: boolean
  today: string
  loading?: boolean
  homeFailed?: boolean
  refreshing?: boolean
  tabRefreshing?: boolean
  updatingPlan?: boolean
  detailPending?: boolean
  changingRoutine?: boolean
  selection?: { override: RoutineOverride | null; setOverride: (value: RoutineOverride | null) => void }
  startReadIssue?: string
  week?: HomeWeek
  overview?: HomeViewData['overview']
  weekFailed?: boolean
  finishPending?: boolean
  canStart: boolean
  showHttpNote?: boolean
  header?: ReactNode
  headerActions?: ReactNode
  todayCompleted?: boolean
  hideChooser?: boolean
  onRefresh: () => void
  presetFilter?: { presets: SchedulePreset[]; activeId: string; visit: number }
  appliedScheduleName?: string
  protectedView?: boolean
  completionRestDay?: boolean
  temporary?: {
    dates: string[]
    choices: ReadonlySet<string>
    calendar: (date: string) => { name?: string; tag?: Routine['tag']; routineId?: string; state: ReturnType<typeof dayStatus> }
    showStart: boolean
    restDescription: string
  }
}

export function HomeView(props: HomeViewProps) {
  const { data, today, loading } = props
  const active = props.progress?.confirmedFinished ? null : props.active
  const dates = props.temporary?.dates ?? weekDates(today)
  const [previewOverride, setPreviewOverride] = useState<RoutineOverride | null>(null)
  const { override, setOverride } = props.selection ?? { override: previewOverride, setOverride: setPreviewOverride }
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [datePointer, setDatePointer] = useState<{ date: string | null } | null>(null)
  const dayGrid = useRef<HTMLDivElement>(null)
  const { presetFilter } = props
  const filterContext = presetFilter ? String(presetFilter.visit) : ''
  const [filter, setFilter] = useState<{ context: string; value: string } | null>(null)
  const choice = filter?.context === filterContext ? filter.value : null
  const chosenPreset = presetFilter?.presets.find(preset => preset.id === choice)
  const selectedFilter = choice === 'all' || choice === 'unassigned' || choice === 'rest' ? choice : chosenPreset?.id ?? presetFilter?.activeId
  const restFilter = selectedFilter === 'rest'
  const filteredPreset = presetFilter?.presets.find(preset => preset.id === selectedFilter)
  const assignedIds = new Set(presetFilter?.presets.flatMap(preset => preset.assignments.map(a => a.routineId)))
  const candidates = data?.summaries.filter(routine => props.temporary ? props.temporary.choices.has(routine.id) : selectedFilter === 'unassigned'
    ? !assignedIds.has(routine.id)
    : !filteredPreset || filteredPreset.assignments.some(a => a.routineId === routine.id))
  const chooseFilter = (value: string) => setFilter({ context: filterContext, value })
  const { defaultId, overrideId, restSelected, chosenId } = routineSelection(data?.summaries ?? [], data?.schedule.assignments ?? [], today, override)
  const chosenSummary = data?.summaries.find(routine => routine.id === chosenId)
  const chosen = chosenId ? data?.routines.get(chosenId) : null
  const recommendRest = props.completionRestDay && (!overrideId || props.protectedView)
  const restDay = recommendRest || restSelected
    || !chosenId && !!data && (!!props.temporary || data.schedule.version !== '0')
  const overview = props.week?.overview ?? props.overview ?? data?.overview
  const emptyInitialPreset = data?.schedule.version === '0' && data.schedule.assignments.length === 0
  const todayPlan = overview?.plannedDays.find(day => day.date === today)
  const showDefaultResult = !!defaultId && !overrideId && !restSelected && !props.attempt && props.action !== 'start'
  const todayStatus = dayStatus(todayPlan, today, today, emptyInitialPreset).kind
  const completed = props.todayCompleted || showDefaultResult && todayPlan?.plan?.id === defaultId
    && (todayStatus === 'complete' || todayStatus === 'partial')
  // Keep a confirmed result visible while Home rechecks a just-finished default routine.
  const checkingToday = showDefaultResult && !completed && !!props.finishPending
  const showPlan = !restDay && !completed && !checkingToday
  const showRoutineGuide = showPlan && !props.temporary && !chosenId && !props.detailPending
  const hideStartForRest = restDay
  const voluntaryStart = props.completionRestDay && !props.protectedView && !!overrideId
  const showStart = !(props.completionRestDay && props.protectedView) && (props.attempt || props.action === 'start'
    || (props.temporary ? props.temporary.showStart && !restSelected : voluntaryStart || !hideStartForRest && !completed && !checkingToday && (!!chosenId || !!data && !props.hideChooser)))
  const checkingStart = props.action === 'start' || props.action === 'retry'
  const startLabel = checkingStart ? '확인 중' : props.attempt ? '운동 시작 상태 확인' : '운동 시작'
  const waitingToRetry = useRetryDelay(props.retryAt)
  const chooserLocked = props.updatingPlan || props.busy && !props.tabRefreshing || !!props.action || !!props.active || props.attempt || props.protectedView
  const routineRefresh = chosenId && !completed && !checkingToday && !props.active && !props.attempt ? props.routineRefreshes?.get(chosenId) : undefined
  const startable = (detail: Routine | null | undefined) => !!detail && (activeWeights(detail).length > 0 || activeCardio(detail).length > 0)
  const canStart = props.canStart && !chooserLocked && !routineRefresh && !props.detailPending && startable(chosen)
  const startDisabled = !props.action && (props.busy || (props.attempt ? !props.localReady : !canStart))
  const startPending = (props.changingRoutine || (props.tabRefreshing || props.updatingPlan) && startDisabled) && !props.attempt && !props.protectedView && props.localReady && startable(chosen)
  const resumeLoading = props.action === 'resume'
  const hasExercises = ({ scheduleSummary }: RoutineList['routines'][number]) => scheduleSummary.weightExerciseCount + scheduleSummary.cardioExerciseCount > 0
  const firstRoutine = data?.summaries.length === 0 && !props.temporary && !chosenId
  const noUsableRoutine = !!data && !data.summaries.some(hasExercises)
  const routineReadIssue = data && !completed && !checkingToday && !props.attempt && !props.protectedView && !!data.unavailable?.length &&
    (chosenId ? !chosen : noUsableRoutine) ? '루틴 구성을 불러오지 못했어요.' : null
  const startNotice = !data || completed || checkingToday || props.attempt || props.protectedView || props.startReadIssue || routineReadIssue || recommendRest || props.temporary && restDay ? null
    : chosen && !startable(chosen) ? '이 루틴에 등록된 운동이 없어요.'
    : noUsableRoutine && !firstRoutine ? '시작할 수 있는 루틴이 없어요. 루틴 탭에서 운동을 등록해 주세요.'
    : !props.localReady && !props.busy ? props.localIssue ?? null : null
  const selected = dates.includes(selectedDay ?? '') ? selectedDay! : today
  const calendarReady = !!overview || !!props.temporary
  const pointerDateSelected = calendarReady && selected === datePointer?.date
  useEffect(() => {
    if (!pointerDateSelected) return
    const dismiss = (event: PointerEvent) => {
      const button = event.target instanceof Element ? event.target.closest('button') : null
      if (!dayGrid.current?.contains(button) && !button?.matches('[data-tab="home"][aria-current="page"]')) setDatePointer({ date: null })
    }
    document.addEventListener('pointerdown', dismiss, true)
    return () => document.removeEventListener('pointerdown', dismiss, true)
  }, [pointerDateSelected])
  const day = overview?.plannedDays.find(d => d.date === selected)
  const selectedPlan = props.temporary?.calendar(selected)
  const selectedRest = selected === today && props.completionRestDay
    || (selectedPlan?.state ?? dayStatus(day, selected, today, emptyInitialPreset)).kind === 'rest'
  const selectedRoutineId = props.temporary ? selectedPlan?.routineId : day?.plan?.id
  const canOpenDay = !selectedRest && selectedRoutineId && props.onOpenRoutine
    && data?.summaries.some(routine => routine.id === selectedRoutineId)
  const scheduleName = props.temporary ? '디로딩 주간' : props.appliedScheduleName
  const appliedPresetIndex = !props.temporary && presetFilter ? presetFilter.presets.findIndex(preset => preset.id === presetFilter.activeId) : -1
  const dayDetail = [
    `${selected.slice(5).replace('-', '.')} ${weekdays[dayOfWeek(selected) - 1]}요일`,
    selected === today && props.completionRestDay ? '휴식'
      : selectedPlan ? selectedPlan.name ?? selectedPlan.state.label
      : selectedRest ? '휴식' : day?.plan?.name ?? '일정 미확인',
    selected < today && !selectedRest && (selectedPlan?.name || day?.plan) &&
      (selectedPlan?.state ?? dayStatus(day, selected, today, emptyInitialPreset)).label,
  ].filter(Boolean).join(' - ')
  const unconfirmed = !!props.issue && (props.startUnconfirmed ?? props.attempt)
  const feedback = useReadErrorToast(props.feedbackVisible !== false
    ? unconfirmed ? null : props.issue ?? (data && (!routineReadIssue ? props.startReadIssue ?? props.refreshIssue ?? (routineRefresh?.failed ? '최신 루틴을 불러오지 못했어요.' : null) : null))
    : null, unconfirmed || props.issue && props.startIssueTone === 'warning' ? 'warning' : 'error')
  const homeError = !active && !data && (props.homeFailed || !loading)
  const weekError = !overview && props.weekFailed
  const recentError = props.recentFailed && !(props.recentRows ?? data?.recentRows)
  const readFailed = homeError || weekError || recentError || routineReadIssue || props.refreshIssue
  const recovery = useReadRecoveryToast(props.feedbackVisible !== false ? 'home' : null, (props.refreshing ?? loading) ? 'pending' : readFailed ? 'failed' : data ? 'ready' : 'pending')
  const routineRecovery = useReadRecoveryToast(props.feedbackVisible !== false && chosenId ? chosenId : null, routineRefresh ? routineRefresh.failed ? 'failed' : 'pending' : chosen ? 'ready' : 'pending')
  const refresh = <RefreshButton loading={props.refreshing ?? loading} onRefresh={() => recovery.retry(props.onRefresh)} retryAt={props.retryAt}
    failure={homeError ? '홈을 불러오지 못했어요.' : weekError && !active ? '이번 주 일정을 불러오지 못했어요.' : recentError ? '최근 운동을 불러오지 못했어요.' : undefined} />
  const todayTag = showPlan ? chosen?.tag ?? chosenSummary?.tag : undefined
  const completedCard = completed && !recommendRest
  const todayMessage = completedCard ? { title: '오늘의 운동을 완료했어요', description: '운동 기록은 기록 탭에서 확인할 수 있어요.' }
    : restDay ? { title: '오늘은 쉬어가는 날', description: recommendRest ? '오늘까지 휴식을 권장해요.'
      : props.temporary && restSelected ? '오늘은 운동하지 않고 쉬어갑니다.'
      : props.temporary?.restDescription ?? '정해진 휴식일입니다. 다른 루틴을 선택할 수 있습니다.' } : null
  return <section className={styles.home} aria-label={props.temporary ? '디로딩 홈' : '홈'}>
    <HomeHeader>{props.header}</HomeHeader>
    {props.headerActions}
    {active && props.progress && <ActiveRoutine routineName={active.initialPlan.routineName} progress={props.progress} />}
      {!active && <Card hero className={!data || todayMessage || showRoutineGuide ? styles.today : `${styles.today} ${styles.planCard}`} aria-label="오늘의 루틴" aria-busy={checkingToday || showPlan && !!props.detailPending || !data && !!loading}>
        {!data ? homeError ? <ContentError embedded title="홈을 불러오지 못했어요." action={refresh} /> : <HomePlaceholder area="today" /> : <>
        <div className={styles.kicker}>
          <span>TODAY'S ROUTINE</span>{todayTag && <RoutineTag tag={todayTag} />}
          <time dateTime={today}>{today.slice(5).replace('-', '.')} {weekdays[dayOfWeek(today) - 1]}</time>
        </div>
        {checkingToday && !props.completionRestDay ? <HomePlaceholder area="today" /> : <>
          {todayMessage ? <div className={styles.todayState} data-today-state={completedCard ? 'complete' : 'rest'}>
            <h2>{todayMessage.title}</h2>
            <p className="muted small">{todayMessage.description}</p>
          </div> : <h2>{chosen?.name ?? chosenSummary?.name ?? (chosenId ? '루틴 확인 필요' : '첫 루틴을 준비해 보세요')}</h2>}
          {showPlan && (chosen ? <RoutinePlan routine={chosen} /> : props.detailPending ? <HomePlaceholder area="today" /> : <p className={showRoutineGuide ? `muted small ${styles.routineGuideDescription}` : 'muted small'}>{chosenId ? '이 루틴의 최신 구성을 확인하지 못했습니다. 새로고침하거나 다른 루틴을 선택하세요.' : '루틴 탭에서 운동과 주간 일정을 등록할 수 있습니다.'}</p>)}
        </>}
        {startNotice && <p className="muted small" role="status">{startNotice}</p>}
        </>}
      </Card>}
      {!active && routineReadIssue && <ContentError embedded title={routineReadIssue} action={refresh} />}
      {!active && unconfirmed && <StatusNotice>운동이 시작됐는지 확인하지 못했어요. 먼저 기존 시작 요청의 결과를 확인해 주세요.</StatusNotice>}
      {props.sharedWorkoutBusy ? <StatusNotice>다른 사용자가 운동 체험 중이에요. 현재 운동이 종료된 후 새로운 운동을 시작할 수 있어요.
        <RefreshButton loading={props.busy || props.tabRefreshing} onRefresh={props.onRefresh} />
      </StatusNotice>
      : active && props.progress ? <Button className={styles.start} variant="primary" loading={resumeLoading}
        pending={props.busy && !resumeLoading} onClick={props.onResume}>운동 이어가기</Button>
      : (!props.completionRestDay || voluntaryStart) && chosenId && routineRefresh ? <RefreshButton className={styles.start} loading={!routineRefresh.failed}
        onRefresh={() => routineRecovery.retry(() => props.onRetryRoutineRefresh?.(chosenId))} />
      : !props.active && showStart && <Button className={styles.start} variant="primary" loading={checkingStart} keepLabelDuringLoading
        data-click-action={props.attempt ? 'retry-start' : 'start'}
        pending={startPending} disabled={waitingToRetry || startDisabled && !startPending}
        onClick={() => { if (props.attempt) props.onRetry(); else if (chosen) void props.onStart(chosen) }}>
        {startLabel}</Button>}
      {props.feedbackVisible !== false && !checkingStart && <ErrorDetails details={props.issueDetails} />}
      {waitingToRetry && !active && <p className="muted small">안내된 대기 시간이 지나면 다시 확인할 수 있어요.</p>}
      {!props.hideChooser && (data ? <ConnectedDropdown label="오늘만 다른 루틴 선택">{close => <div className={styles.chooserContent}>
        {presetFilter && <div className={`${filterStyles.strip} ${styles.choiceFilters}`} role="group" aria-label="루틴 일정 필터">
          <button type="button" aria-pressed={selectedFilter === 'all'} onClick={() => chooseFilter('all')}><span>전체</span></button>
          <button type="button" aria-pressed={selectedFilter === 'unassigned'} onClick={() => chooseFilter('unassigned')}><span>미배정</span></button>
          {presetFilter.presets.map((preset, index) => <button key={preset.id} type="button" title={preset.name} aria-label={presetNumber(index) + '번 일정 · ' + preset.name} aria-pressed={selectedFilter === preset.id} onClick={() => chooseFilter(preset.id)}><span>{presetNumber(index)}</span></button>)}
          <button type="button" aria-pressed={restFilter} onClick={() => chooseFilter('rest')}><span>휴식</span></button>
        </div>}
        <div className={dropdown.scroll} data-dropdown-scroll role="group" aria-label="선택할 루틴">
          <button className={dropdown.item} data-dropdown-item data-description data-rest-option type="button" aria-pressed={restSelected || !!props.temporary && !chosenId} disabled={chooserLocked}
            data-button-pending={props.updatingPlan || undefined}
            onClick={() => { setOverride({ date: today, routineId: null }); close() }}>
            <span className={styles.choiceTitle}><strong className={optionText.title}>휴식</strong></span><small className={optionText.description}>오늘은 운동하지 않고 쉬어갑니다.</small>
          </button>
        {!restFilter && candidates?.map(r => {
          const names = r.scheduleSummary.representativeExerciseNames.join(' · ') || '등록된 운동 없음'
          const days = (filteredPreset ?? data.schedule).assignments.filter(a => a.routineId === r.id).map(a => weekdays[a.dayOfWeek - 1]).join('·')
          const assignmentLabel = days || (presetFilter ? assignedIds.has(r.id) ? '다른 일정 배정' : '미배정' : '요일 미지정')
          return <button className={dropdown.item} data-dropdown-item data-description type="button" key={r.id} aria-pressed={chosenId === r.id} disabled={!hasExercises(r) || chooserLocked || props.routineRefreshes?.has(r.id)}
            data-button-pending={props.updatingPlan && hasExercises(r) && !props.routineRefreshes?.has(r.id) || undefined}
            onClick={() => { setOverride({ date: today, routineId: r.id }); close() }}>
            <span className={styles.choiceTitle}><strong className={optionText.title} title={r.name}>{r.name}</strong><span className={optionText.description}>{assignmentLabel}</span></span><small className={optionText.description} title={names}>{names}</small>
          </button>
        })}
        </div>
        {!restFilter && !data.summaries.length && <EmptyState embedded icon={<FeedbackIcon name="routine" size={22} />} title="등록된 루틴이 없어요" action={<Button onClick={() => { close(); props.onNavigate('routines') }}>루틴 만들러 가기</Button>} />}
        {!restFilter && !!data.summaries.length && !candidates?.length && !props.temporary && <EmptyState embedded icon={<FeedbackIcon name="search" size={22} />} title="조건에 맞는 루틴이 없어요" />}
        {(restSelected || overrideId) && <Button variant="quiet" onClick={() => setOverride(null)}>오늘의 원래 일정으로</Button>}
      </div>}</ConnectedDropdown> : <HomePlaceholder area="chooser" />)}
      <Card aria-label="이번 주 일정" className={styles.week} aria-busy={!calendarReady && !props.weekFailed}>
        {!calendarReady ? weekError ? <ContentError embedded title="이번 주 일정을 불러오지 못했어요." action={!homeError && refresh} /> : <HomePlaceholder area="week" /> : <>
        <div className={styles.weekTitle}>
          <h2>이번 주 일정</h2><span className={styles.weekPeriod}>{dates[0].slice(5).replace('-', '.')} – {dates.at(-1)?.slice(5).replace('-', '.')}</span>
          {scheduleName && <><span className={styles.weekName} title={scheduleName}>{scheduleName}</span>{appliedPresetIndex >= 0 && <PresetNumberBadge number={presetNumber(appliedPresetIndex)} inline />}</>}
        </div>
        <div className={styles.days} ref={dayGrid} data-pointer-input={datePointer !== null || undefined} onFocus={event => {
          if (event.target.matches(':focus-visible')) setDatePointer(null)
        }} onKeyDown={() => setDatePointer(null)}>{dates.map(date => {
          const planned = overview?.plannedDays.find(d => d.date === date)
          const temporary = props.temporary?.calendar(date)
          const plan = props.temporary ? undefined : planned?.plan
          const restToday = date === today && props.completionRestDay
          const state = restToday ? { mark: '–', label: '휴식', kind: 'rest' }
            : temporary?.state ?? dayStatus(planned, date, today, emptyInitialPreset)
          const routineLabel = restToday ? '휴식' : temporary ? temporary.tag ?? temporary.name ?? state.label
            : plan ? scheduleRoutineLabel(plan.name, plan.tag ?? undefined) : state.kind === 'rest' ? '휴식' : '미확인'
          const past = date < today
          const weekday = weekdays[dayOfWeek(date) - 1]
          return <button type="button" className={styles.day} key={date} aria-pressed={selected === date} aria-label={`${date} ${weekdays[dayOfWeek(date) - 1]} ${routineLabel} ${state.label}`} aria-current={date === today ? 'date' : undefined}
            data-pointer-highlight={pointerDateSelected && selected === date && date !== today ? true : undefined} onClick={event => {
              setSelectedDay(date)
              setDatePointer(event.detail > 0 ? { date } : null)
            }}>
            <small className={styles.dayDate} data-past={past}>{date.slice(8)}</small>
            <strong className={styles.dayMark} data-state={past ? state.kind : undefined}><StatusMark mark={past ? state.mark : weekday} /></strong>
            <span className={styles.dayInfo} data-past={past}>{routineLabel}</span>
          </button>
        })}{props.temporary && <WeekDatePlaceholders dayCount={dates.length} />}</div>
        {canOpenDay
          ? <button type="button" className={styles.dayDetail} onClick={event => props.onOpenRoutine?.(selectedRoutineId, event.currentTarget)}><span>{dayDetail}</span><span className={styles.dayDetailAction}>상세보기<Icon icon={chevronRight} size={14} /></span></button>
          : <p className={styles.dayDetail}><span>{dayDetail}</span></p>}
        </>}
      </Card>
      <section aria-label="최근 운동" className={styles.recent} aria-busy={!(props.recentRows ?? data?.recentRows) && !props.recentFailed}><RecentWorkoutHeading onViewAll={() => props.onHistory?props.onHistory():props.onNavigate('history')} />
        {!(props.recentRows ?? data?.recentRows) && !props.recentFailed && <HomePlaceholder area="recent" />}
        {(props.recentRows ?? data?.recentRows)?.length === 0 && <EmptyState icon={<FeedbackIcon name="record" size={24} />} title="아직 운동 기록이 없어요" />}
        {(props.recentRows ?? data?.recentRows)?.map(item => <RecentWorkout key={item.id} row={item} onOpen={props.onOpen} />)}
        {recentError && <ContentError title="최근 운동을 불러오지 못했어요." action={!homeError && !weekError && refresh} />}
        {props.showHttpNote && <p className={styles.httpNote}>HTTP에서는 홈·로그인·기록을 검토할 수 있습니다. 운동 편집은 PC localhost 또는 HTTPS에서, 설치형 PWA는 별도 HTTPS 빌드에서 확인하세요.</p>}
      </section>
    <Toast toast={feedback.toast ?? recovery.toast ?? routineRecovery.toast} onDismiss={feedback.toast ? feedback.dismiss : recovery.toast ? recovery.dismiss : routineRecovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </section>
}
