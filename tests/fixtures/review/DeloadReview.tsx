import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import { useScreenHistory } from '../../../src/app/navigation.ts'
import { Button } from '../../../src/components/ui.tsx'
import type { Period } from '../../../src/features/deload/api.ts'
import type { AccountTier } from '../../../src/features/auth/api.ts'
import { useAccountTier } from '../../../src/features/auth/context.ts'
import { usePreviewHref } from './preview-tier.ts'
import { DeloadDetail } from '../../../src/features/deload/DeloadDetail.tsx'
import { DeloadReminder } from '../../../src/features/deload/DeloadLifecycle.tsx'
import { DeloadPeriodPane } from '../../../src/features/deload/DeloadPeriodPane.tsx'
import type { DeloadPlanRoute } from '../../../src/features/deload/DeloadPeriodPane.tsx'
import { DeloadReadOnlyNotice } from '../../../src/features/deload/DeloadReadOnlyNotice.tsx'
import { useDeloadControls } from '../../../src/features/deload/useDeloadControls.ts'
import { activeWorkoutProgress } from '../../../src/features/home/active-workout.ts'
import { addDays } from '../../../src/features/home/model.ts'
import { HomeView } from '../../../src/features/home/HomePanel.tsx'
import { HomeTrainingHeader } from '../../../src/features/home/HomeTrainingHeader.tsx'
import { initializeAnalysisTimeZone } from '../../../src/features/statistics/deload-home.ts'
import { WorkoutOnlineController } from '../../../src/features/workout-online/controller.ts'
import type { TrainingSchedule } from '../../../src/features/workout-online/useTrainingSchedule.ts'
import { createDeloadExample, deloadCases, reviewDays, sample } from './deload-review.ts'
import type { DeloadCase, ReviewDay } from './deload-review.ts'
import { createPageExample, exampleOverview } from './front18-pages.ts'
import { activities, exercises, manufacturers, reviewHome, routineSummary, scope } from './routine-samples.ts'
import { framed, previewOption } from './preview-mode.ts'
import styles from './CommonUiPreview.module.css'
import '../../../src/features/workout-online/online.css'

const ignore = () => {}
const home = reviewHome(sample)
const generalRoutines = sample.routines.map(routineSummary)

export default function DeloadReview() {
  const tier = useAccountTier() ?? 'FREE'
  const href = usePreviewHref()
  const [choice, setChoice] = useState<{ day: ReviewDay; mode: DeloadCase; attempt: number }>(() => ({
    day: reviewDays.find(day => String(day) === new URLSearchParams(location.search).get('day')) ?? 1,
    mode: previewOption('mode', deloadCases, 'active'), attempt: 0,
  }))
  return <DeloadExample key={tier + choice.attempt} tier={tier} {...choice} controlsBar={!framed && <section className={styles.section}>
    <h1>디로딩</h1>
    <div className={styles.controls}>
      <a href={href()}>공통 UI Preview</a>
      {reviewDays.map(day => <Button key={day} aria-pressed={choice.day === day}
        onClick={() => setChoice({ ...choice, day, attempt: choice.attempt + 1 })}>{day}일차</Button>)}
      <label>디로딩 상태 <select value={choice.mode} onChange={event =>
        setChoice({ ...choice, mode: event.target.value as DeloadCase, attempt: choice.attempt + 1 })}>
        {Object.entries(deloadCases).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <Button onClick={() => setChoice({ day: 1, mode: 'active', attempt: choice.attempt + 1 })}>초기화</Button>
    </div>
    <div className={styles.controls} role="group" aria-label="루틴 및 운동 상태 검수">
      {(['active', 'retained', 'free', 'rest', 'empty', 'performed', 'exercising'] as const).map(mode =>
        <Button key={mode} aria-pressed={choice.mode === mode}
          onClick={() => setChoice({ ...choice, mode, attempt: choice.attempt + 1 })}>
          {choice.day >= 8 && mode === 'active' ? '연장 일정 · 전체 휴식' : deloadCases[mode]}
        </Button>)}
      {choice.day >= 8 && <Button aria-pressed={choice.mode === 'extension-assigned'}
        onClick={() => setChoice({ ...choice, mode: 'extension-assigned', attempt: choice.attempt + 1 })}>{deloadCases['extension-assigned']}</Button>}
    </div>
  </section>} />
}

function DeloadExample({ day, mode, attempt, tier, controlsBar }: {
  day: ReviewDay; mode: DeloadCase; attempt: number; tier: AccountTier; controlsBar: ReactNode
}) {
  const [fixture] = useState(() => createDeloadExample(day, mode, tier))
  const [general] = useState(createPageExample)
  const [controller] = useState(() => new WorkoutOnlineController(general.api, { ...general.store, saveSession: async () => true }))
  const [period, setPeriod] = useState<Period | undefined>(fixture.initialPeriod)
  const [workout, setWorkout] = useState(fixture.active)
  const [startedAt] = useState(() => Date.now() - 754_000)
  const [homeWeek] = useState(() => exampleOverview({ fromDate: fixture.today, toDateExclusive: addDays(fixture.today, 1) }, fixture.performedDays))
  const [analysis, setAnalysis] = useState(fixture.initialAnalysis)
  const [timeZoneRetry, retryTimeZone] = useState(0)
  const [finishedTimeZoneRetry, setFinishedTimeZoneRetry] = useState(-1)
  const analysisPending = fixture.initialAnalysis.timeZone === null && finishedTimeZoneRetry !== timeZoneRetry
  useEffect(() => {
    if (fixture.initialAnalysis.timeZone !== null) return
    const abort = new AbortController()
    void initializeAnalysisTimeZone(fixture.transport, scope, fixture.initialAnalysis, null, abort.signal).then(value => {
      if (!abort.signal.aborted) setAnalysis(value)
    }, ignore).finally(() => {
      if (!abort.signal.aborted) setFinishedTimeZoneRetry(timeZoneRetry)
    })
    return () => abort.abort()
  }, [fixture, timeZoneRetry])
  const [startUnknown, setStartUnknown] = useState(mode === 'workout-unknown')
  const [uncertain, setUncertain] = useState(fixture.uncertain)
  const [page, setPage] = useState<'home' | 'detail' | 'routines'>(
    period && !period.returnedToGeneral && mode !== 'automatic' ? 'home' : 'detail',
  )
  const [generalView, setGeneralView] = useState(false)
  const routeKey = 'deload-review-plan:' + tier + ':' + attempt
  const [route, setRoute] = useScreenHistory<DeloadPlanRoute>(routeKey, null)
  const status = period?.status
  const protectedPeriod = period && (status === 'ACTIVE' || status === 'COMPLETED' && !period.returnedToGeneral)
    ? { ...period, status } : undefined
  const training = {
    period: period && (status === 'ACTIVE' || status === 'COMPLETED') ? { ...period, status } : undefined, periodReadVersion: period?.version,
    protection: protectedPeriod?.status === 'ACTIVE' ? 'ACTIVE' : protectedPeriod ? 'COMPLETED' : undefined,
    schedule: { ...sample.schedule, presets: sample.schedule.presets.filter(preset => preset.id === sample.schedule.activeId),
      timeZone: 'Asia/Seoul', appliedVersion: '1', appliedAt: null, nextRotationAt: null, renameSupported: true },
    publishPeriod: (value: Period) => {
      setPeriod(value)
      if (value.status === 'CANCELLED') setPage('home')
    },
    publishAnalysis: setAnalysis, refresh: ignore, recheckTimeZone: () => retryTimeZone(value => value + 1), analysis,
    completionRestDay: period?.status === 'COMPLETED' && period.closedDate === fixture.today,
    loading: false, schedulePending: false, analysisPending,
    canWrite: true, rotating: false, busy: false, hasPendingWrite: () => false, write: async () => null,
    issue: undefined, writeIssue: null, writeIssueTone: undefined, clearWriteIssue: ignore,
  } satisfies TrainingSchedule
  const open = (next: typeof page) => { setRoute(null, true); setPage(next) }
  const returnHome = () => {
    if (mode === 'automatic') setPeriod(undefined)
    open('home')
  }
  const actual = useDeloadControls({ transport: fixture.transport, scope, enabled: true, training, revision: 'preview',
    onInvalid: ignore, current: () => true, prepareTransition: async () => true, readActive: async () => workout,
    onReturnHome: mode === 'automatic' ? returnHome : undefined })
  const controls = { ...actual, present: actual.present ?? (period?.returnedToGeneral ? undefined : fixture.eligibility), close: returnHome,
    start: async (...args: Parameters<typeof actual.start>) => {
      const started = await actual.start(...args)
      if (started) {
        window.scrollTo({ top: 0, behavior: 'instant' })
        open('home')
      }
      return started
    },
    startUncertain: uncertain || actual.startUncertain,
    retryStart: uncertain ? async () => {
      if (mode === 'uncertain-failure') return false
      setPeriod(fixture.confirmedStart)
      setUncertain(false)
      open('detail')
      return true
    } : actual.retryStart,
  }
  const active = protectedPeriod?.status === 'ACTIVE' ? protectedPeriod : undefined
  const showGeneral = !!active && generalView
  const header = <HomeTrainingHeader analysis={analysis} protection={training.protection} day={day} generalView={showGeneral}
    onOpen={() => open('detail')} onToggle={active ? () => { open('home'); setGeneralView(!generalView) } : undefined}
    onReturn={protectedPeriod?.status === 'COMPLETED' && protectedPeriod.endReason === 'MANUAL_COMPLETION'
      ? () => void controls.returnToGeneral(protectedPeriod) : undefined} />
  return <AppShell authenticated tab={page === 'routines' ? 'routines' : 'home'}
    displayTheme={protectedPeriod && !showGeneral ? 'deload' : 'normal'} focused={page === 'detail' || !!route}
    onNavigate={tab => open(tab === 'routines' && active && !showGeneral ? 'routines' : 'home')}>
    {controlsBar}
    {page === 'detail' ? <DeloadDetail key={String(!!period?.returnedToGeneral)} scope={scope} training={training} controls={controls}
      periodDay={{ today: fixture.today, day }} active={workout} onInvalid={ignore} />
      : active && !showGeneral ? <DeloadPeriodPane period={active} today={fixture.today} tab={page} header={header} serverActive={workout}
          progress={workout ? activeWorkoutProgress({ ...workout, startedAt: new Date(startedAt).toISOString() }, null, exercises) : undefined} onStart={startUnknown ? undefined : plan => setWorkout({
          ...fixture.workout, deloadPlanId: plan.id,
        })}
        onRetryStart={startUnknown ? () => setStartUnknown(false) : undefined} onCancelStart={() => setStartUnknown(false)}
        startIssue={startUnknown ? '운동 시작 상태를 확인하지 못했어요.' : null}
        controls={controls} writable inheritedLock={false} sharedWorkoutBusy={false} controller={controller}
        exercises={exercises} activities={activities} manufacturers={manufacturers}
        generalSource={{ api: general.api, routines: generalRoutines, exercises, activities, manufacturers, memoSession: null }}
        generalSchedule={training.schedule} publishPeriod={training.publishPeriod} refreshPeriod={ignore}
        route={route} setRoute={setRoute} navigationKey={routeKey}
        records={{ sessions: fixture.sessions, sessionsVerified: true, sessionFailed: false, retrySessions: ignore, homeWeek, homeWeekFailed: false,
          history: [], historyPending: false, historyFailed: false, historyAccessLost: false, hasMore: false, moreHistory: ignore }}
        recordsRevision={0} recentRecords={[]} onRoutines={() => open('routines')} onResume={ignore} onRefresh={ignore} onOpen={ignore} onHistory={ignore} />
        : <HomeView data={home} today={fixture.today} header={header} protectedView={!!protectedPeriod}
          completionRestDay={training.completionRestDay}
          headerActions={showGeneral && <DeloadReadOnlyNotice />} active={null} attempt={false} busy={false} localReady
          canStart={!protectedPeriod} issue={null} onStart={async () => {}} onResume={ignore} onRetry={ignore}
          onRefresh={ignore} onNavigate={ignore} onOpen={ignore} />}
    {active && page === 'home' && day >= 8 && !showGeneral &&
      <DeloadReminder period={active} controls={controls} onInvalid={ignore} />}
  </AppShell>
}
