import { Glyph, StatusMark } from '../../components/icons/Glyph.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { recordIcons } from '../../components/icons/record.tsx'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { ContentError, EmptyState } from '../../components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { DeloadReadOnlyNotice } from '../deload/DeloadReadOnlyNotice.tsx'
import { durationLabel, compactDuration } from '../../components/duration.ts'
import { RecordGauge } from './RecordGauge.tsx'
import { displayDecimal } from './display-decimal.ts'
import { hasPerformed, recordedDisplay } from './display-achievement.ts'
import { useCallback, useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode, Ref } from 'react'
import type { Scope } from '../workout-online/types.ts'
import type { Period, RecordSessionScope, Statistics, StatisticsApi, WeightStats, Overview } from './api.ts'
import type { WorkoutApi } from '../workout-online/api.ts'
import type { LiveSchedule } from './weekly-schedule.ts'
import { Button, Card } from '../../components/ui.tsx'
import { navigateBack, observeNavigation, useScreenHistory } from '../../app/navigation.ts'
import { RecordFeed } from '../history/RecordFeed.tsx'
import { RecentWorkoutHeading } from '../../components/common-ui/RecentWorkoutHeading.tsx'
import type { RecordFeedPage } from '../history/RecordFeed.tsx'
import { useDetailReturn } from '../history/useRecordDetailHistory.ts'
import { DeloadMusclePlan, WeeklyMusclePlan, WeeklyMuscleStatistics } from './MuscleAnalysis.tsx'
import { PeriodControls } from './PeriodControls.tsx'
import type { CalendarBands } from './PeriodControls.tsx'
import { boundRecordPeriod, localToday, selectedPeriod } from './period-selection.ts'
import type { PeriodSelection } from './period-selection.ts'
import { initialActivitySearch, useActivityTrend } from './useActivityTrend.ts'
import { addDays, dateInZone, dayOfWeek, weekdays, dayStatus } from '../home/model.ts'
import { useRecordPreview } from './RecordDisplayContext.ts'
import { ExerciseIcon } from '../../components/ExerciseIcon.tsx'
import './statistics.css'
import styles from './RecordMain.module.css'
import activityStyles from './Activity.module.css'
import { WeekDateGrid } from '../../components/common-ui/WeekDateGrid.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import { StatisticsWait } from './StatisticsWait.tsx'
import { ActivityTrendPanel } from './ActivityTrendPanel.tsx'
import type { ActivityReads, TrendMetric } from './ActivityTrendPanel.tsx'

const wordmark = new URL('../../assets/OVERLOAD_white_transparent_4x.png', import.meta.url).href

function RecordMainIcon({ kind }: { kind: keyof typeof recordIcons }) {
  return <Icon icon={recordIcons[kind]} />
}

const cardioKinds: Record<string, string> = { TREADMILL: '러닝머신', BIKE: '자전거', OUTDOOR: '야외 운동', STAIRS: '계단', OTHER: '기타', UNCLASSIFIED: '미분류' }
const cardioTime = durationLabel
type Row = { key: string; name: string; weights: WeightStats; contributionSets?: string }
export function WeightChart({ rows }: { rows: Row[] }) {
  const [metric, setMetric] = useState<'sets' | 'volume'>('sets')
  const volumeAvailable = rows.some(r => r.weights.volumeLoadKg !== null)
  const hasContribution = rows.some(r => r.contributionSets !== undefined)
  const values = rows.map(r => metric === 'volume' && volumeAvailable ? r.weights.volumeLoadKg : r.contributionSets ?? r.weights.completedSets)
  return <div className="stack">{volumeAvailable && <div className="row" aria-label="집계 항목"><button className="outline" aria-pressed={metric === 'sets'} onClick={() => setMetric('sets')}>{hasContribution ? '기여 세트' : '세트 수'}</button><button className="outline" aria-pressed={metric === 'volume'} onClick={() => setMetric('volume')}>총중량</button></div>}
    {!rows.length && <EmptyState embedded icon={<FeedbackIcon name="record" size={24} />} title="선택한 기간에 운동 기록이 없어요" />}
    {rows.map((row, index) => <div className="statistics-row" key={row.key}><div><strong>{row.name}</strong><span>{metric === 'volume' && volumeAvailable ? values[index] === null ? '중량 기록 없음' : `${values[index]} kg` : row.contributionSets === undefined ? `${row.weights.completedSets}세트 · ${row.weights.reps}회`
      : `기여 ${row.contributionSets}세트 · 실제 참여 ${row.weights.completedSets}세트 · ${row.weights.reps}회`}</span></div>
      <RecordGauge data={[{id:row.key,label:row.name,value:values[index]}]} unit={metric==='volume'?'kg':'세트'} label={row.name+' '+(metric==='volume'?'총중량':'세트')}/>
      <small>{row.weights.plannedSets === '0' ? '확인된 계획 없음' : `계획 ${row.weights.plannedSets}세트`}{row.weights.setsWithoutVolume !== '0' && ' · 추가 중량 근거가 없는 맨몸 세트는 총중량에서 제외'}</small></div>)}
  </div>
}

type RecordScreen = 'summary' | 'activity' | 'muscles' | 'growth' | 'plan' | 'history'
export function WeeklySummaryCard({ planning, week, issue }: { planning: Overview | null; week: Period; issue?: ReactNode }) {
  const firstWorkout = planning?.hasCompletedWorkout === false
  const data = planning?.statistics
  const plannedDays = data?.plannedWorkoutDays
  const noCompletedSessions = plannedDays != null && plannedDays > 0 && planning?.completedSessions === 0
  const rate = noCompletedSessions ? '0' : data?.routineAchievementPercent
  const effectiveDays = noCompletedSessions ? '0' : planning?.effectiveWorkoutDays
  const dates = [week.fromDate, addDays(week.toDateExclusive, -1)].map(date => date.slice(5).replace('-', '.')).join(' – ')
  return <Card className={styles.weeklySummary} aria-busy={!planning && !issue}>
      <div className={styles.summaryHeading}><h2>이번 주 요약</h2><span>{dates}</span></div>
      {firstWorkout ? <EmptyState className={styles.firstWorkout} embedded icon={<FeedbackIcon name="record" size={24} />}
        title="첫 운동을 기록해 보세요" description={<>운동을 완료하면 이번 주 루틴 달성률과<br />운동 시간, 수행 세트를 확인할 수 있어요.</>} />
        : data && planning ? <>
          <div className={styles.achievementSlot}>
            {planning.noPlannedWorkouts ? <div className={styles.planNotice}>
              <RecordMainIcon kind="plan" />
              <strong>이번 주에 계획된 운동이 없어요.</strong>
              <p>{planning.completedSessions > 0
                ? `이번 주 자유 운동을 ${displayDecimal(String(planning.completedSessions))}회 완료했어요.`
                : '자유 운동도 아래 통계에 포함돼요.'}</p>
            </div> : plannedDays != null && rate != null && effectiveDays != null ? <>
              <div className={styles.achievement}><strong>{displayDecimal(rate, 0)}%</strong><span>루틴 달성률</span></div>
              <div className={styles.progress} role="progressbar" aria-label="루틴 달성률" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(rate)}><span style={{ width: rate + '%' }} /></div>
              <p className={styles.completion}>계획한 {plannedDays}일 중 {displayDecimal(effectiveDays)}일 운동 완료</p>
            </> : <div className={styles.planNotice}><RecordMainIcon kind="plan" />
              <p>{plannedDays == null ? '이번 주 일정의 계획 근거가 부족해요.' : '이번 주 루틴 달성률을 확인할 수 없어요.'}</p>
            </div>}
          </div>
          <div className={styles.metrics} role="group" aria-label="주간 운동 요약">
            <div><RecordMainIcon kind="clock" /><strong>{compactDuration(data.officialWorkoutMs)}</strong><small>총 운동 시간</small></div>
            <div><RecordMainIcon kind="weight" /><strong>{displayDecimal(data.summary.completedSets)}세트</strong><small>웨이트 세트</small></div>
            <div><RecordMainIcon kind="footprints" /><strong>{compactDuration(data.cardioActiveMs)}</strong><small>유산소 시간</small></div>
          </div>
        </> : <div className={styles.summaryPending}>{issue ?? <LoadingSkeleton layout="row" label="이번 주 요약을 불러오고 있어요." />}</div>}
      {planning && issue}
  </Card>
}

function RecordAnalysis({ onScreen }: { onScreen: (screen: RecordScreen) => void }) {
  return <section className={styles.analysis} aria-label="운동 분석">
      <div className={styles.analysisHeading}>
        <h2>운동 분석</h2>
        <img className={styles.wordmark} src={wordmark} alt="OVERLOAD" width={3624} height={428} />
      </div>
      <div className={styles.analysisGrid} aria-label="운동 분석 메뉴">
        {([['activity','운동 현황','운동량과 추이'],['growth','성장 추적','중량과 기록 변화'],['plan','주간 근육 계획','운동 부위별 계획'],['muscles','주간 근육 통계','근육별 운동 분석']] as const).map(([id,label,description])=><button type="button" className={styles.analysisCard} aria-label={label} key={id} onClick={()=>onScreen(id)}><span className={styles.analysisTop}><RecordMainIcon kind={id} /><span aria-hidden="true"><Glyph name="diagonal" /></span></span><span className={styles.analysisText}><strong>{label}</strong><small>{description}</small></span></button>)}
      </div>
  </section>
}

export function StatisticsView({ data, planning, screen, onScreen, onOpen, onHistory, achievementPlanning, achievementAnchor, activityState, activityReads, today: accountToday, deload, summaryIssue }: {
  data: Statistics | null; planning: Overview | null; screen: string; onScreen: (screen: RecordScreen) => void; onOpen: (id: string) => void; onHistory: () => void; achievementPlanning?:Overview|null; achievementAnchor?:string; activityReads?: ActivityReads
  activityState?: 'loading' | 'error'; today?: string
  deload?: boolean
  summaryIssue?: ReactNode
}) {
  const preview = useRecordPreview()
  const [cardioDetail,setCardioDetail] = useState(false)
  const [metric, setMetric] = useState<TrendMetric>('sets')
  const today = preview?.today ?? accountToday ?? localToday()
  if (screen === 'summary') return <>
    <WeeklySummaryCard planning={planning} week={data ?? selectedPeriod({ mode: 'week', anchor: today })} issue={summaryIssue} />
    <RecordAnalysis onScreen={onScreen} />
  </>
  if (screen === 'muscles') return planning ? <WeeklyMuscleStatistics data={planning} deload={deload} /> : null
  const plannedMs = planning?.plannedCardioMs ?? null
  const format = displayDecimal
  const range = data && {fromDate:data.fromDate,toDateExclusive:data.toDateExclusive}
  const achievementRange = selectedPeriod({ mode: 'week', anchor: achievementAnchor ?? data?.fromDate ?? today })
  const sample=preview?.activity
  const sampleAchievement=sample?.period.fromDate===achievementRange.fromDate?sample:undefined
  const sampleCardio=sample && sample.period.fromDate===range?.fromDate&&sample.period.toDateExclusive===range?.toDateExclusive?sample.cardio:undefined
  const activeCardioMs=sampleCardio?.activeMs??data?.cardioActiveMs
  const cardioTotals=sampleCardio?.totals??planning?.cardioByKind??[]
  const periodLoading = activityState === 'loading'
  const weeklyPlanning=achievementPlanning === undefined ? planning : achievementPlanning
  const dayPlans=sampleAchievement?.achievement.plannedDays??weeklyPlanning?.plannedDays??[]
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(achievementRange.fromDate, index)
    return { date, plan: dayPlans.find(day => day.date === date) }
  })
  const weekStatistics=weeklyPlanning?.statistics
  const plannedDays = sampleAchievement?.achievement.plannedWorkoutDays??weekStatistics?.plannedWorkoutDays??null
  const achievementRate = sampleAchievement?.achievement.routineAchievementPercent??(plannedDays === null ? null : weekStatistics?.routineAchievementPercent??null)
  const completedDays = sampleAchievement?.achievement.effectiveWorkoutDays??weeklyPlanning?.effectiveWorkoutDays??null

  const achievementDays = weekDays.map(day => {
    const assessed = dayStatus(day.plan, day.date, today)
    const result = assessed.kind !== 'empty' ? assessed
      : hasPerformed(weekStatistics?.days.find(actual => actual.date === day.date)) ? recordedDisplay
      : day.date < today ? { ...assessed, label: '미수행' } : assessed
    // A pending or rechecked day will settle by itself. Only missing evidence is shown as unknown.
    const waiting = ['PENDING', 'MISSED'].includes(day.plan?.achievement.displayStatus ?? '') || day.date > today
    const mark = result.kind === 'unknown' ? waiting ? '·' : '?'
      : result.kind === 'planned' || result.kind === 'empty' ? '·' : result.mark
    return { date: day.date, weekday: weekdays[dayOfWeek(day.date) - 1],
      label: weeklyPlanning ? day.date + ' ' + result.label : day.date,
      info: weeklyPlanning ? <StatusMark mark={mark} /> : '', infoLabel: weeklyPlanning ? result.label : undefined, infoStatus: weeklyPlanning ? result.kind : undefined, unknown: !!weeklyPlanning && mark === '?' }
  })

  return <>
    <section className={activityStyles.summary} aria-label="운동량 요약" aria-busy={periodLoading}>
      <div className={activityStyles.sectionHeading}><h2>운동량 요약</h2><span>선택 기간 전체</span></div>
      <div className={activityStyles.summaryGrid}>
        <Card><span>완료 세트</span><strong>{data && <>{format(data.summary.completedSets)}<small>세트</small></>}</strong></Card>
        <Card><span>총중량</span><strong>{data && <>{format(data.summary.volumeLoadKg ?? '0', 6)}<small>kg</small></>}</strong></Card>
      </div>
    </section>
    <ActivityTrendPanel data={data} actualMuscles={planning?.actualGroups.byDimension.muscles} actualRegions={planning?.actualGroups.byDimension.region} reads={activityReads} overviewLoading={periodLoading} metric={metric} onMetric={setMetric} />
    <Card className={activityStyles.achievement}>
      <div className={activityStyles.sectionHeading}><h2>주간 루틴 달성</h2><strong>{weeklyPlanning && (achievementRate===null?'—':format(achievementRate,0)+'%')}</strong></div>
      <div className={activityStyles.progress} role="progressbar" aria-label="주간 루틴 달성률" aria-valuemin={0} aria-valuemax={100} aria-valuenow={achievementRate===null?undefined:Number(achievementRate)} aria-valuetext={weeklyPlanning ? plannedDays===0?'계획 없음':achievementRate===null?'확인 불가':format(achievementRate,0)+'%' : undefined}><span style={{width:(achievementRate??'0')+'%'}} /></div>
      <div className={activityStyles.achievementSummarySlot}>
        {weeklyPlanning && (plannedDays===null?<p className="muted small">주간 계획 운동일과 루틴 달성률은 아직 확인할 수 없습니다.</p>:plannedDays===0?<p className="muted small">계획된 운동이 없어요.</p>:<div className={activityStyles.achievementSummary}>
          <span>{completedDays===null?`계획 ${plannedDays}일 · 완료일 확인 중`:`계획한 ${plannedDays}일 중 ${format(completedDays)}일 완료`}</span>
          <span>{format(completedDays)} / {plannedDays}일</span>
        </div>)}
        {!!plannedDays&&achievementRate===null&&<p className="muted small">유산소 목표 달성 확인 필요</p>}
      </div>
      <WeekDateGrid days={achievementDays} today={today} label="주간 루틴 달성 날짜" />
      <p className={`muted small ${activityStyles.legend}`}><span>– 휴식</span><span>· 미수행</span>{achievementDays.some(day => day.unknown) && <span>? 미확인</span>}</p>
    </Card>
    <Card className={activityStyles.cardio} aria-busy={periodLoading}><div className={activityStyles.sectionHeading}><h2>유산소 현황</h2><Button variant="quiet" compact onClick={()=>setCardioDetail(!cardioDetail)} aria-expanded={cardioDetail}>{cardioDetail?'상세 닫기':<>상세 보기 <Glyph name="next" /></>}</Button></div>
      <div className={activityStyles.cardioMetrics}>
        <div><span><RecordMainIcon kind="clock" />누적 유산소 시간</span><strong>{activeCardioMs !== undefined && cardioTime(activeCardioMs)}</strong></div>
        <div><span><RecordMainIcon kind="plan" />누적 일수</span><strong>{data && (sampleCardio?.days ?? data.cardioWorkoutDays) + '일'}</strong></div>
      </div>
      <section className={activityStyles.cardioKinds}><h3>종류별 누적 거리</h3>
        {cardioTotals.map(c=><div className={activityStyles.cardioKind} key={c.kind}><span><ExerciseIcon kind={c.kind==='STAIRS'?'stairs':c.kind==='BIKE'?'cycling':c.kind==='TREADMILL'||c.kind==='OUTDOOR'?'running':'other'} />{cardioKinds[c.kind]??c.kind}</span>
          <strong>{sampleCardio&&<small>{sampleCardio.weekdays.get(c.kind)??'요일 미확인'}</small>}{c.distanceKm!==null?format(c.distanceKm)+' km':'거리 미입력'}</strong></div>)}
        {data&&!cardioTotals.length&&<EmptyState embedded icon={<FeedbackIcon name="record" size={24} />} title="선택한 기간에 유산소 기록이 없어요" />}
      </section>
      <p className="muted small">{sampleCardio?'UI 검토용 합성 유산소 기록':<>선택 기간 실제 기록 기준 · 계획 외 유산소도 포함{!preview&&'. 미전송 기록은 포함되지 않습니다.'}</>}</p>
      <div className={`stack ${activityStyles.cardioDetails}`} hidden={!cardioDetail}>
        <div className="record-pair">{activeCardioMs !== undefined && <p className="muted small">{sampleCardio?'시연':'실제'} 누적 {cardioTime(activeCardioMs)}{sampleCardio?' · 계획 없음':plannedMs===null?' · 계획 시간 확인 불가':plannedMs==='0'?' · 계획 없음':' / 계획 '+cardioTime(plannedMs)}</p>}<Button variant="quiet" onClick={onHistory}>운동 이력 <Glyph name="next" /></Button></div>
        {cardioTotals.map(c=><section key={c.kind}>
          <p className="muted small">{cardioKinds[c.kind]??c.kind} · {cardioTime(c.activeMs)}{c.distanceKm!==null&&' · '+c.distanceKm+' km'}</p>
          <small className="muted">{[
            c.manualDistanceKm!==null?'직접 입력 '+c.manualDistanceKm+' km':null,
            c.calculatedDistanceKm!==null?'계산 거리 '+c.calculatedDistanceKm+' km':null,
            c.unknownSourceDistanceKm!==null?'출처 미확인 '+c.unknownSourceDistanceKm+' km':null,
            c.recordsWithoutDistance!=='0'?'거리 미입력 기록 포함':null,
          ].filter(Boolean).join(' · ')||'거리 미입력'}</small>
        </section>)}
        {data&&cardioDetail&&!sampleCardio&&preview?.sessions.filter(s=>s.workoutDate>=data.fromDate&&s.workoutDate<data.toDateExclusive).flatMap(s=>s.snapshot.state.cardioResults.filter(c=>c.status==='COMPLETED').map(c=><div className="record-pair" key={c.id}><span>{s.workoutDate} · {c.status==='COMPLETED'?cardioTime(String(c.result.activeMs)):''}</span><Button variant="quiet" onClick={()=>onOpen(s.id)}>상세 <Glyph name="next" /></Button></div>))}
      </div>
    </Card>
  </>
}

export function StatisticsPanel({ api, scope, refreshKey, dataRevision, onOpen, onInvalid, workoutApi, schedule = null, scheduleLoading, scheduleIssue, onRetrySchedule, initialPreset, enabled=true, visible=true, deletedRecords, refreshRef, sharedOverviewRevision, onNavigationReady, sessionScope, generalViewReadOnly, calendarBands }: { enabled?:boolean; visible?: boolean; deletedRecords?: ReadonlySet<string>; refreshRef?: Ref<() => boolean>;
  api: StatisticsApi; scope: Scope; refreshKey: string; onOpen: (id: string) => void; onInvalid: (error: unknown) => void; workoutApi?: WorkoutApi; schedule?: LiveSchedule | null
  recentContent?: ReactNode
  initialPreset?: string
  dataRevision?: string
  sharedOverviewRevision?: string
  scheduleLoading?: boolean
  scheduleIssue?: string
  onRetrySchedule?: () => void
  onNavigationReady?: (ready: boolean) => void
  sessionScope?: RecordSessionScope
  generalViewReadOnly?: boolean
  calendarBands?: CalendarBands
}) {
  const preview = useRecordPreview()
  const canRead = enabled && visible
  const [historyPage, setHistoryPage] = useState<RecordFeedPage | null>(null)
  const [historyReady, setHistoryReady] = useState(false)
  const [historySearchPage, setHistorySearchPage] = useState<RecordFeedPage | null>(null)
  const [recentPage, setRecentPage] = useState<RecordFeedPage | null>(null)
  const identity = scope.userId + ':' + scope.dataGeneration
  const [screen, setScreen] = useScreenHistory<RecordScreen>('records:' + identity + (initialPreset ? ':preset:' + initialPreset : ''), initialPreset ? 'plan' : 'summary')
  const panel = useRef<HTMLElement>(null)
  const [requestedScreen, setRequestedScreen] = useState<RecordScreen | null>(null)
  const [growthModule, setGrowthModule] = useState<typeof import('./GrowthPanel.tsx')>()
  const [growthFailure, setGrowthFailure] = useState<string>()
  const [growthAttempt, setGrowthAttempt] = useState(0)
  const needsGrowth = (requestedScreen === 'growth' || screen === 'growth') && !growthModule
  useEffect(() => {
    if (!needsGrowth) return
    let current = true
    void import('./GrowthPanel.tsx').then(module => {
      if (current) setGrowthModule(module)
    }, () => {
      if (current) setGrowthFailure('성장 추적 화면을 불러오지 못했어요.')
    })
    return () => { current = false }
  }, [needsGrowth, growthAttempt])
  const retryGrowth = () => {
    setGrowthFailure(undefined)
    setGrowthAttempt(previous => previous + 1)
  }
  const [openIssue, setOpenIssue] = useState<string | null>(null)
  const openFeedback = useReadErrorToast(enabled && screen === 'summary' ? openIssue : null)
  const rememberAnalysisReturn = useDetailReturn(screen === 'summary' ? undefined : screen, identity, { container: panel })
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return
    const cancel = () => setRequestedScreen(null)
    const unsubscribe = observeNavigation(cancel)
    window.addEventListener('popstate', cancel)
    return () => { unsubscribe(); window.removeEventListener('popstate', cancel) }
  }, [])
  if (requestedScreen && (!enabled || requestedScreen === screen)) setRequestedScreen(null)
  const [planReady, setPlanReady] = useState<{ ready: boolean; failure?: string }>({ ready: false })
  const settlePlan = useCallback((ready: boolean, failure?: string) => setPlanReady({ ready, failure }), [])
  const [retainPlan, setRetainPlan] = useState(screen === 'plan')
  if ((screen === 'plan' || requestedScreen === 'plan') && !retainPlan) setRetainPlan(true)
  const [clock, setClock] = useState(() => new Date())
  useEffect(() => {
    if (!enabled) return
    const tick = () => setClock(new Date())
    const interval = window.setInterval(tick, 30000)
    window.addEventListener('pageshow', tick)
    return () => { window.clearInterval(interval); window.removeEventListener('pageshow', tick) }
  }, [enabled])
  const timeZone = schedule?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const today = preview?.today ?? dateInZone(clock, timeZone)
  const deload = sessionScope === 'DELOAD'
  const queryIdentity = identity + ':' + sessionScope
  const [savedActivityPeriod, setActivityPeriod] = useScreenHistory<PeriodSelection>('activity-period:' + queryIdentity + (preview?.activity ? ':sample' : ''), { mode:'week', anchor:preview?.activity?.period.fromDate ?? today })
  const activityPeriod = boundRecordPeriod(savedActivityPeriod, today)
  const [savedMusclePeriod, setMusclePeriod] = useScreenHistory<PeriodSelection>('muscle-period:' + queryIdentity, { mode: 'week', anchor: today })
  const musclePeriod = boundRecordPeriod(savedMusclePeriod, today)
  useLayoutEffect(() => {
    if (canRead && savedActivityPeriod.anchor > today) setActivityPeriod(value => boundRecordPeriod(value, today), true)
  }, [canRead, savedActivityPeriod.anchor, today, setActivityPeriod])
  useLayoutEffect(() => {
    if (canRead && savedMusclePeriod.anchor > today) setMusclePeriod(value => boundRecordPeriod(value, today), true)
  }, [canRead, savedMusclePeriod.anchor, today, setMusclePeriod])
  const [activitySearch, setActivitySearch] = useScreenHistory('trend:' + queryIdentity, initialActivitySearch)
  type Mode = PeriodSelection['mode']
  const inActivity = screen === 'activity' || requestedScreen === 'activity'
  const inMuscles = screen === 'muscles' || requestedScreen === 'muscles'
  const analysisPeriod = inMuscles ? musclePeriod : activityPeriod
  const datesIdentity = JSON.stringify([queryIdentity, timeZone])
  const [recordDates, setRecordDates] = useState<{ identity: string; request: string; dates?: string[]; failed?: boolean }>()
  const [datesRetry, setDatesRetry] = useState(0)
  const retryDates = () => setDatesRetry(value => value + 1)
  const datesRequest = JSON.stringify([datesIdentity, dataRevision, refreshKey, datesRetry])
  const visibleDates = recordDates?.identity === datesIdentity ? recordDates.dates : undefined
  const datesSettled = recordDates?.request === datesRequest
  const datesError = datesSettled && !!recordDates.failed
  const datesReady = datesSettled && !datesError
  const datesIssue = '디로딩 운동 날짜를 불러오지 못했어요.'
  const invalidDates = useEffectEvent(onInvalid)
  const { userId, dataGeneration } = scope
  useEffect(() => {
    if (!deload || !inActivity || !canRead || datesSettled) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => api.deloadRecordDates({ userId, dataGeneration }, signal))
      .then(dates => { if (!abort.signal.aborted) setRecordDates({ identity: datesIdentity, request: datesRequest, dates }) })
      .catch(error => {
        if (abort.signal.aborted) return
        const boundary = boundaryError(error)
        if (boundary) invalidDates(error)
        const retain = !boundary && !readAccessDenied(error)
        setRecordDates(previous => ({
          identity: datesIdentity, request: datesRequest, failed: true,
          dates: retain && previous?.identity === datesIdentity ? previous.dates : undefined,
        }))
      })
    return () => abort.abort()
  }, [api, canRead, dataGeneration, datesIdentity, datesRequest, datesSettled, deload, inActivity, userId])
  const selectionKey = enabled && (inActivity || inMuscles) ? JSON.stringify([queryIdentity, inMuscles ? 'muscles' : 'activity', analysisPeriod]) : null
  const [queuedPeriod, setQueuedPeriod] = useState<{ origin: string; value: PeriodSelection } | null>(null)
  const pending = queuedPeriod && queuedPeriod.origin === selectionKey && queuedPeriod.value.anchor <= today ? queuedPeriod.value : null
  if (queuedPeriod && !pending) setQueuedPeriod(null)

  const [overviews, setOverviews] = useState<{ key: string; request: string; revision: string; data: Overview }[]>([])
  const [failures, setFailures] = useState<Partial<Record<Mode, { request: string; message: string }>>>({})
  const [retryCount, setRetryCount] = useState({ week: 0, month: 0 })
  const invalid = useRef(onInvalid)
  useEffect(() => { invalid.current = onInvalid }, [onInvalid])
  const weekAnchor = inActivity || inMuscles ? analysisPeriod.anchor : today
  const { fromDate: weekFrom, toDateExclusive: weekTo } = selectedPeriod({ mode: 'week', anchor: pending?.anchor ?? weekAnchor })
  const { fromDate: monthFrom, toDateExclusive: monthTo } = selectedPeriod({ mode: 'month', anchor: pending?.mode === 'month' ? pending.anchor : activityPeriod.anchor })
  const cachedPeriod = (value: PeriodSelection) => {
    const {fromDate, toDateExclusive} = selectedPeriod(value)
    return overviews.find(item => item.key === [queryIdentity, timeZone, fromDate, toDateExclusive].join(':'))?.data ?? null
  }
  const weekKey = [queryIdentity, timeZone, weekFrom, weekTo].join(':')
  const monthKey = [queryIdentity, timeZone, monthFrom, monthTo].join(':')
  const scheduleVersion = schedule && JSON.stringify([schedule.activeId, schedule.appliedVersion])
  const [knownSchedule, setKnownSchedule] = useState({ version: scheduleVersion, changes: 0 })
  const scheduleChanged = !!scheduleVersion && scheduleVersion !== knownSchedule.version
  const scheduleChanges = knownSchedule.changes + Number(scheduleChanged && !!knownSchedule.version)
  if (scheduleChanged) setKnownSchedule({ version: scheduleVersion, changes: scheduleChanges })
  const overviewRevision = JSON.stringify([deload ? refreshKey : dataRevision ?? refreshKey, scheduleChanges, timeZone, today])
  const weekRequest = JSON.stringify([weekKey, overviewRevision, retryCount.week])
  const monthRequest = JSON.stringify([monthKey, overviewRevision, retryCount.month])
  // The monthly view still uses the selected anchor's week for routine achievement.
  const readWeek = enabled && !['growth', 'plan', 'history'].includes(screen)
    || deload && screen === 'plan'
  const readMonth = enabled && inActivity && (activityPeriod.mode === 'month' || pending?.mode === 'month')
  const weekly = cachedPeriod({ mode: 'week', anchor: weekAnchor })
  const monthly = cachedPeriod({ mode: 'month', anchor: activityPeriod.anchor })
  const current = inActivity && activityPeriod.mode === 'month' ? monthly : weekly
  const summaryOverview = cachedPeriod({ mode: 'week', anchor: today })
  const pendingWeek = pending && cachedPeriod({ mode: 'week', anchor: pending.anchor })
  const pendingOverview = pending && cachedPeriod(pending)
  const selectFor = (overview: Overview | null) => {
    if (!overview || !activitySearch.selected) return activitySearch
    const [kind, id] = activitySearch.selected.split(':')
    const performed = kind === 'exercise'
      ? overview.statistics.exercises.some(row => row.standardExerciseId === id && row.weights.completedSets !== '0')
      : kind === 'group' ? overview.actualGroups.byDimension.region.some(row => row.code === id && row.completedSets !== '0')
      : overview.actualGroups.byDimension.muscles.some(row => row.muscleId === id && row.participatingSets !== '0')
    return performed ? activitySearch : { ...activitySearch, selected: '', selectedName: '', query: '', tag: 'ALL' }
  }
  const activityPending = inActivity ? pending : null
  const targetSearch = selectFor(activityPending ? pendingOverview : inActivity ? current : null)
  const activityTrend = useActivityTrend(api, scope, timeZone, selectedPeriod(activityPeriod), selectedPeriod(activityPending ?? activityPeriod),
    activitySearch, targetSearch, dataRevision ?? refreshKey, canRead && inActivity && (!activityPending || !activitySearch.selected || !!pendingOverview), onInvalid, sessionScope)
  const weekIssue = failures.week?.request === weekRequest
  const failedMode = inActivity && pending?.mode === 'month' && weekIssue ? 'week' : inActivity ? pending?.mode ?? activityPeriod.mode : 'week'
  const failedRequest = failedMode === 'week' ? weekRequest : monthRequest
  const failure = failures[failedMode]
  const issue = failure?.request === failedRequest
  const refreshing = !!failure && !issue && failure.request.startsWith(failedRequest.slice(0, failedRequest.lastIndexOf(',') + 1))
  const activityState = inActivity && !current ? issue ? 'error' : 'loading' : undefined
  const periodTrendIssue = activityPending ? activityTrend.issue : undefined
  useLayoutEffect(() => {
    if (!pending || !canRead || !pendingWeek || !pendingOverview || issue || periodTrendIssue) return
    if (inMuscles) {
      if (overviews.some(item => item.request === weekRequest)) setMusclePeriod(pending, true)
    } else if (activityTrend.ready) {
      if (activitySearch.selected !== targetSearch.selected) setActivitySearch(targetSearch, true)
      setActivityPeriod(pending, true)
    }
  }, [activitySearch.selected, activityTrend.ready, canRead, inMuscles, issue, overviews, pending, pendingOverview, pendingWeek, periodTrendIssue, setActivityPeriod, setActivitySearch, setMusclePeriod, targetSearch, weekRequest])
  useLayoutEffect(() => {
    if (!pending && inActivity && activitySearch.selected !== targetSearch.selected && activityTrend.ready) setActivitySearch(targetSearch, true)
  }, [activitySearch.selected, activityTrend.ready, inActivity, pending, setActivitySearch, targetSearch])
  const screenFailure = requestedScreen === 'history' ? undefined
    : requestedScreen === 'growth' ? growthFailure
    : requestedScreen === 'plan' && !deload ? (!schedule ? scheduleIssue : undefined) ?? planReady.failure
    : requestedScreen && issue && !current ? failure.message : undefined
  const screenReady = requestedScreen === 'history' ? historyReady
    : requestedScreen === 'growth' ? !!growthModule
    : requestedScreen === 'plan' && !deload ? !!schedule && planReady.ready
    : requestedScreen === 'activity' ? !!current && activityTrend.ready && (!deload || datesReady)
    : !!current
  const destinationFailure = requestedScreen === 'activity'
    ? screenFailure ?? activityTrend.issue ?? (deload && datesError ? datesIssue : undefined)
    : screenFailure
  if (requestedScreen && destinationFailure) {
    setRequestedScreen(null)
    setOpenIssue(destinationFailure)
  }
  useLayoutEffect(() => {
    if (requestedScreen && canRead && screenReady && !destinationFailure) setScreen(requestedScreen)
  }, [canRead, destinationFailure, requestedScreen, screenReady, setScreen])
  const shown = screen
  const flights = useRef<Partial<Record<Mode, AbortController>>>({})
  const lastWeekRetry = useRef(0)
  const weekRead = useRef<'ready' | 'failed' | null>(null)

  const settleOverview = useEffectEvent((mode: Mode, key: string, request: string, result: { data: Overview } | { error: unknown }) => {
    if (mode === 'week' ? !readWeek || request !== weekRequest : !visible || !readMonth || request !== monthRequest) return
    if (mode === 'week') weekRead.current = 'error' in result ? 'failed' : 'ready'
    if ('error' in result) {
      const { error } = result
      if (boundaryError(error) || readAccessDenied(error)) {
        flights.current.week?.abort()
        flights.current.month?.abort()
        setOverviews([])
        const message = readFailure(error, '운동 통계를 불러오지 못했어요.')
        setFailures({ week: { request: weekRequest, message }, month: { request: monthRequest, message } })
      } else {
        setFailures(previous => ({ ...previous, [mode]: { request, message: readFailure(error, '운동 통계를 불러오지 못했어요.') } }))
      }
      if (boundaryError(error)) onInvalid(error)
      return
    }
    setOverviews(previous => {
      const scoped = previous.filter(item => item.key !== key && item.key.startsWith(queryIdentity + ':'))
      const committed = scoped.filter(item => item.data === current || item.data === weekly || item.data === summaryOverview)
      return [{ key, request, revision: overviewRevision, data: result.data }, ...committed, ...scoped.filter(item => !committed.includes(item))].slice(0, 4)
    })
    setFailures(previous => previous[mode] ? { ...previous, [mode]: undefined } : previous)
  })
  const requestOverview = useEffectEvent((mode: Mode, fromDate: string, toDateExclusive: string, key: string, request: string) => {
    if ((inActivity || inMuscles) && overviews.some(item => item.key === key && item.request === request)) return
    const flight = new AbortController()
    flights.current[mode] = flight
    const share = mode === 'month' ? overviewRevision
      : !inActivity && !inMuscles && lastWeekRetry.current === retryCount.week ? sharedOverviewRevision : undefined
    if (mode === 'week') lastWeekRetry.current = retryCount.week
    void readWithDeadline(flight.signal, signal => api.overview({ userId, dataGeneration }, { fromDate, toDateExclusive }, signal, share, sessionScope)).then(data => {
      if (!flight.signal.aborted) settleOverview(mode, key, request, { data })
    }).catch(error => {
      if (!flight.signal.aborted) settleOverview(mode, key, request, { error })
    }).finally(() => {
      if (flights.current[mode] === flight) delete flights.current[mode]
    })
    return () => flight.abort()
  })
  // A new request replaces the week. Returning from a subpage reuses it and repeats only an unfinished or failed read.
  useEffect(() => () => { weekRead.current = null }, [api, weekFrom, weekTo, weekKey, weekRequest])
  useEffect(() => () => {
    if (weekRead.current === 'failed') weekRead.current = null
    flights.current.week?.abort()
    delete flights.current.week
  }, [api, readWeek, weekFrom, weekTo, weekKey, weekRequest])
  useEffect(() => {
    if (readWeek && visible && !flights.current.week && !weekRead.current) {
      requestOverview('week', weekFrom, weekTo, weekKey, weekRequest)
    }
  }, [api, readWeek, visible, weekFrom, weekTo, weekKey, weekRequest])
  useEffect(() => {
    if (readMonth && visible) return requestOverview('month', monthFrom, monthTo, monthKey, monthRequest)
  }, [api, readMonth, visible, monthFrom, monthTo, monthKey, monthRequest])

  const retry = (mode: Mode) => setRetryCount(previous => ({ ...previous, [mode]: previous[mode] + 1 }))
  const recentRefresh = useRef<(() => Promise<void>) | null>(null)
  const recentRefreshPending = useRef(false)
  const weekSettled = !!overviews.find(item => item.request === weekRequest) || failures.week?.request === weekRequest
  const settleRecent = useCallback((settled: boolean) => {
    onNavigationReady?.(canRead && screen === 'summary' && weekSettled && settled)
  }, [onNavigationReady, canRead, screen, weekSettled])
  useImperativeHandle(refreshRef, () => () => {
    if (!canRead || screen !== 'summary' || !weekSettled || recentRefreshPending.current) return false
    retry('week')
    const refresh = recentRefresh.current
    if (refresh) {
      recentRefreshPending.current = true
      void refresh().finally(() => { recentRefreshPending.current = false })
    }
    return true
  })
  function changePeriod(value: PeriodSelection) {
    if (!selectionKey || value.anchor > today || inMuscles && value.mode !== 'week') return
    const samePeriod = value.mode === analysisPeriod.mode && value.anchor === analysisPeriod.anchor
    if (!samePeriod) {
      if (pending?.mode === value.mode && pending.anchor === value.anchor) {
        if (issue) retry(failedMode)
        if (periodTrendIssue) activityTrend.retry()
        return
      }
      setQueuedPeriod({ origin: selectionKey, value })
      for (const mode of value.mode === 'week' ? ['week'] as const : ['week', 'month'] as const) {
        const {fromDate, toDateExclusive} = selectedPeriod({ ...value, mode })
        const failed = JSON.stringify([[queryIdentity, timeZone, fromDate, toDateExclusive].join(':'), overviewRevision, retryCount[mode]])
        if (failures[mode]?.request === failed) retry(mode)
      }
      return
    }
    setQueuedPeriod(null)
    if (inMuscles) setMusclePeriod(value, true)
    else setActivityPeriod(value, true)
  }
  const achievement = weekly
  const back = () => navigateBack(() => setScreen('summary', true))
  function openScreen(next: RecordScreen) {
    if (requestedScreen === next) return
    setOpenIssue(null)
    rememberAnalysisReturn()
    if (next === 'growth' && !growthModule) {
      retryGrowth()
      setRequestedScreen(next)
      return
    }
    if (next === 'history' && workoutApi) {
      setHistoryReady(false)
      setRequestedScreen(next)
      return
    }
    if (next === 'activity' && deload || next === 'muscles' && !cachedPeriod(musclePeriod) || !preview && (next === 'plan' && workoutApi && !deload || (next === 'activity' || next === 'plan' && deload) &&
      (!cachedPeriod(next === 'activity' ? activityPeriod : { mode: 'week', anchor: today }) || next === 'activity' && !activityTrend.ready))) {
      if (next === 'plan' && !deload) {
        setPlanReady({ ready: false })
        if (scheduleIssue) onRetrySchedule?.()
      } else {
        if (issue) retry(next === 'activity' ? activityPeriod.mode : 'week')
        if (next === 'activity' && activityTrend.issue) activityTrend.retry()
        if (next === 'activity' && deload && datesError) retryDates()
      }
      setRequestedScreen(next)
    } else {
      setRequestedScreen(null)
      setScreen(next)
    }
  }
  function openRecent(id: string) {
    setRequestedScreen(null)
    onOpen(id)
  }
  const readCalendar = useCallback(async (period: Period, signal: AbortSignal) => {
    try {
      return await api.overview({ userId, dataGeneration }, period, signal, overviewRevision, sessionScope)
    } catch (error) {
      if (!signal.aborted && boundaryError(error)) invalid.current(error)
      throw error
    }
  }, [api, userId, dataGeneration, overviewRevision, sessionScope])
  const calendarOverview = overviews.find(item => item.data === current && item.revision === overviewRevision)?.data
  const displayed = shown === 'summary' ? summaryOverview : current
  const readIssue = '운동 통계를 불러오지 못했어요.'
  const requestIssue = issue ? failure.message : periodTrendIssue
  const retryingOverview = refreshing || !!pending && activityTrend.retrying
  const recovery = useReadRecoveryToast(enabled && visible ? JSON.stringify([queryIdentity, shown, pending ?? analysisPeriod, overviewRevision]) : null,
    retryingOverview || activityTrend.retrying ? 'pending' : requestIssue ? 'failed' : displayed ? 'ready' : 'pending')
  const datesRecovery = useReadRecoveryToast(enabled && visible && shown === 'activity' && deload ? queryIdentity : null, !datesSettled ? 'pending' : datesError ? 'failed' : 'ready')
  const bandsRecovery = useReadRecoveryToast(enabled && visible && shown === 'history' && deload ? queryIdentity : null, calendarBands?.pending ? 'pending' : calendarBands?.issue ? 'failed' : calendarBands?.ready ? 'ready' : 'pending')
  const scheduleRecovery = useReadRecoveryToast(enabled && visible && shown === 'plan' ? queryIdentity : null, scheduleLoading ? 'pending' : scheduleIssue ? 'failed' : schedule ? 'ready' : 'pending')
  const retryOverview = <RefreshButton loading={retryingOverview} failure={!displayed ? requestIssue : null} onRefresh={() => recovery.retry(() => {
    if (issue || !periodTrendIssue) retry(failedMode)
    if (periodTrendIssue) activityTrend.retry()
  })} />
  const feedback = useReadErrorToast(enabled && displayed && (shown === 'summary' || shown === 'activity' || shown === 'muscles')
    ? requestIssue ?? (shown === 'activity' && deload && datesError && visibleDates ? datesIssue : undefined) : null)
  return <section ref={panel} className={`stack statistics record-screen ${shown==='summary'?styles.main:''} ${shown==='activity'?activityStyles.page:''}`}
    aria-label="운동 기록·분석" data-tab-overview={shown === 'summary' || undefined}>
    {shown === 'activity' || shown === 'plan' || shown === 'muscles' || shown === 'history' ? <RecordSubpageHeader title={shown==='activity'?'운동 현황':shown==='plan'?'주간 근육 계획':shown==='muscles'?'주간 근육 통계':'전체 운동 이력'} onBack={back} backLabel={initialPreset?'루틴으로':'기록으로'} /> : null}
    {generalViewReadOnly && shown === 'summary' && <DeloadReadOnlyNotice />}
    {(shown === 'muscles' || shown === 'activity' && (!deload || visibleDates)) && <PeriodControls key={shown} variant="activity" weekOnly={shown === 'muscles'} today={today} maxDate={today} overview={calendarOverview} readCalendar={readCalendar}
      calendarBands={calendarBands} deload={deload} active={canRead} calendarScope={JSON.stringify([queryIdentity, timeZone])}
      navigationDates={deload && shown === 'activity' ? visibleDates : undefined} value={analysisPeriod} pendingMode={requestIssue ? undefined : pending?.mode} pendingValue={requestIssue ? undefined : pending ?? undefined} onChange={changePeriod} />}
    {shown === 'activity' && deload && !visibleDates && <StatisticsWait pending={!datesSettled} label="디로딩 운동 날짜를 확인하고 있어요." />}
    {shown === 'activity' && deload && datesError && (visibleDates ? <RefreshButton onRefresh={() => datesRecovery.retry(retryDates)} />
      : <ContentError embedded title={datesIssue} action={<RefreshButton onRefresh={() => datesRecovery.retry(retryDates)} />} />)}
    {shown === 'history' && deload && calendarBands?.issue && <RefreshButton failure="디로딩 기간을 불러오지 못했어요." onRefresh={() => bandsRecovery.retry(() => calendarBands.retry?.())} />}
    {shown === 'growth' ? growthModule
      ? <growthModule.GrowthPanel api={api.growth} scope={scope} refreshKey={refreshKey} clock={clock} onInvalid={onInvalid} onOpen={onOpen} onBack={back} backLabel={initialPreset?'루틴으로':'기록으로'} />
      : <><RecordSubpageHeader title="성장 추적" onBack={back} backLabel={initialPreset?'루틴으로':'기록으로'} />
        {growthFailure ? <ContentError embedded title={growthFailure} action={<RefreshButton onRefresh={retryGrowth} />} />
          : <StatisticsWait pending label="성장 추적 화면을 불러오는 중입니다." />}</>
      : shown === 'plan' ? deload ? <DeloadMusclePlan data={weekly} userId={userId} /> : !workoutApi ? <p role="status">운동 계획 데이터 연결을 기다리고 있습니다.</p>
        : !schedule && scheduleIssue ? <ContentError title={scheduleIssue} action={onRetrySchedule && <RefreshButton loading={scheduleLoading} failure={scheduleIssue} onRefresh={() => scheduleRecovery.retry(onRetrySchedule)} />} /> : null
      : shown === 'history' ? !workoutApi && <p>운동 이력 연결 필요</p>
      : <>{(displayed || shown === 'summary' || shown === 'activity') ? <div className="stack record-statistics-body" data-activity-state={shown === 'activity' ? activityState : undefined}>
          {shown === 'activity' && activityState === 'loading' && <span role="status" className="sr-only">선택 기간의 운동 통계를 불러오는 중입니다.</span>}
          <StatisticsView today={today} achievementPlanning={achievement} achievementAnchor={activityPeriod.anchor} data={displayed?.statistics ?? null} planning={displayed} screen={shown} onScreen={openScreen} onOpen={onOpen} onHistory={()=>openScreen('history')} deload={deload}
            summaryIssue={shown === 'summary' && (requestIssue || retryingOverview) ? displayed ? retryOverview : <ContentError embedded title={readIssue} action={retryOverview} /> : undefined}
            activityReads={shown === 'activity' && enabled ? { api, scope, revision: dataRevision ?? refreshKey, onInvalid, search: activitySearch, setSearch: setActivitySearch,
              trend: activityTrend.data, trendLabel: activityTrend.label, trendPending: !pending && activityTrend.pending, trendIssue: pending ? undefined : activityTrend.issue, retryTrend: activityTrend.retry, sessionScope } : undefined} activityState={activityState}/>
        </div> : !issue && !refreshing && <StatisticsWait pending skeleton label="운동 통계를 불러오는 중입니다." />}
        {shown !== 'summary' && (requestIssue || retryingOverview) && (displayed ? retryOverview : <ContentError title={readIssue} action={retryOverview} />)}
        {shown === 'summary' && <section className={`recent-records ${styles.recent}`}>{workoutApi
          ? <RecordFeed enabled={canRead} feedbackVisible={visible && shown === 'summary'} sessionScope={sessionScope} deletedRecords={deletedRecords} cached={recentPage} onPage={setRecentPage} api={workoutApi} scope={scope} refreshKey={refreshKey} onOpen={openRecent} onInvalid={onInvalid} timeZone={timeZone} today={today} onViewAll={()=>openScreen('history')} refreshRef={recentRefresh} onReadSettled={onNavigationReady && settleRecent} recent />
            : <><RecentWorkoutHeading onViewAll={() => openScreen('history')} /><p>최근 7일 데이터 연결 필요</p></>}</section>}</>}
    {(shown === 'history' || requestedScreen === 'history') && workoutApi && <div hidden={shown !== 'history'}>
      <RecordFeed enabled={canRead} feedbackVisible={visible && shown === 'history'} sessionScope={sessionScope} timeZone={timeZone} today={today} calendarBands={calendarBands} readCalendar={readCalendar}
        deletedRecords={deletedRecords} cached={historyPage} onPage={setHistoryPage}
        searchCache={{ page: historySearchPage, setPage: setHistorySearchPage }} api={workoutApi} statistics={api}
        scope={scope} refreshKey={refreshKey} onOpen={onOpen} onInvalid={onInvalid} onReadSettled={setHistoryReady} />
    </div>}
    {retainPlan && workoutApi && !deload && <div hidden={shown !== 'plan'} className="statistics-plan">
      <WeeklyMusclePlan initialPreset={initialPreset} api={workoutApi} scope={scope} schedule={schedule} refreshKey={refreshKey} onInvalid={onInvalid} active={enabled && (screen === 'plan' || requestedScreen === 'plan')} onReadSettled={settlePlan} />
    </div>}
    {shown === 'plan' && !deload && !schedule && !scheduleIssue && <LoadingSkeleton layout="detail" label="운동 통계를 불러오는 중입니다." />}
    <Toast toast={openFeedback.toast ?? feedback.toast ?? recovery.toast ?? datesRecovery.toast ?? bandsRecovery.toast ?? scheduleRecovery.toast}
      onDismiss={openFeedback.toast ? openFeedback.dismiss : feedback.toast ? feedback.dismiss : recovery.toast ? recovery.dismiss : datesRecovery.toast ? datesRecovery.dismiss : bandsRecovery.toast ? bandsRecovery.dismiss : scheduleRecovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
    {preview&&shown!=='plan'&&shown!=='muscles'&&<p className="record-note muted small">합성 목록·통계·날짜 판정 시연입니다. 실제 API·DB 조회와 공식 G4 계산은 수행하지 않습니다.</p>}
  </section>
}
