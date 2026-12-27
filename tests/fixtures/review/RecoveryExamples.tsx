import { useState } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import { errorDetails } from '../../../src/app/request-issue.ts'
import type { ErrorDetailsData } from '../../../src/app/request-issue.ts'
import { ContentError } from '../../../src/components/common-ui/ContentFeedback.tsx'
import { ErrorDetails } from '../../../src/components/common-ui/ErrorDetails.tsx'
import { RefreshButton } from '../../../src/components/common-ui/RefreshButton.tsx'
import { Toast } from '../../../src/components/common-ui/Toast.tsx'
import type { ToastMessage } from '../../../src/components/common-ui/Toast.tsx'
import { AuthError } from '../../../src/features/auth/api.ts'
import { AuthFeedback } from '../../../src/features/auth/AuthFeedback.tsx'
import { authIssue, demoExpiredNotice, demoLoginIssue } from '../../../src/features/auth/controller.ts'
import { PublicDemoNotice } from '../../../src/features/auth/PublicDemoNotice.tsx'
import { WelcomeScreen } from '../../../src/features/auth/WelcomeScreen.tsx'
import { activeWorkoutProgress } from '../../../src/features/home/active-workout.ts'
import { HomeView } from '../../../src/features/home/HomePanel.tsx'
import { applyLocalChange, completeSet, completeWarmup, createLocalWorkout, editDraft, startExercise } from '../../../src/features/workout-local/model.ts'
import { WorkoutApiError } from '../../../src/features/workout-online/api.ts'
import { onlineIssue } from '../../../src/features/workout-online/controller.ts'
import { KeptWorkouts } from '../../../src/features/workout-online/KeptWorkouts.tsx'
import { RestoredServer } from '../../../src/features/workout-online/RestoredServer.tsx'
import { LocalStoreError } from '../../../src/features/workout-online/storage.ts'
import type { KeptWorkout } from '../../../src/features/workout-online/storage.ts'
import { createWorkoutExample } from './front18-workout.ts'
import { exercises, reviewSample, routineSummary } from './routine-samples.ts'

const noop = () => {}
const pause = () => new Promise(resolve => window.setTimeout(resolve, 400))
const today = '2026-12-14'

function homeData() {
  const { routines, schedule } = reviewSample('normal')
  return { summaries: routines.map(routineSummary), routines: new Map(routines.map(routine => [routine.id, routine])),
    schedule: { version: schedule.version, assignments: schedule.presets[0].assignments } }
}

const startOutcomes = { start: 'cancelled', 'start-started': 'started', 'start-check-failed': 'failed', 'start-expired': 'expired' } as const
export type StartScenario = keyof typeof startOutcomes

/** The home screen while a START has no confirmed answer, and what each answer to 시작 취소 leaves behind. */
export function StartExample({ scenario, title, details }: { scenario: StartScenario; title: string; details: ErrorDetailsData }) {
  const outcome = startOutcomes[scenario]
  const [data] = useState(homeData)
  const [session] = useState(() => createWorkoutExample('reps').initial)
  const [state, setState] = useState<'waiting' | 'ready' | 'started'>(outcome === 'expired' ? 'ready' : 'waiting')
  const [issue, setIssue] = useState<string | null>(outcome === 'expired' ? onlineIssue(new WorkoutApiError('START_EXPIRED')) : title)
  const [cancelling, setCancelling] = useState(false)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const waiting = state === 'waiting'
  const cancel = async () => {
    setCancelling(true)
    await pause()
    setCancelling(false)
    if (outcome === 'failed') { setToast({ id: Date.now(), tone: 'error', message: '시작 상태를 확인하지 못해 취소하지 않았어요. 연결을 확인하고 다시 시도해 주세요.' }); return }
    const started = outcome === 'started'
    setState(started ? 'started' : 'ready'); setIssue(null)
    setToast({ id: 1, tone: started ? 'info' : 'success', message: started ? '운동이 이미 시작됐어요. 이어서 진행해 주세요.' : '운동 시작을 취소했어요.' })
  }
  const active = state === 'started' ? session : null
  return <AppShell tab="home" authenticated={false} onNavigate={noop}>
    <HomeView active={active} progress={active ? activeWorkoutProgress(active, null, exercises) : undefined}
      attempt={waiting} busy={cancelling} localReady issue={issue} issueDetails={waiting ? details : undefined} startUnconfirmed={waiting}
      data={data} overview={{ plannedDays: [] }} recentRows={[]} today={today} canStart={state === 'ready'} onStart={async () => {}}
      onRetry={() => { setState('ready'); setIssue(null) }} onCancelStart={() => void cancel()} cancellingStart={cancelling}
      onResume={noop} onNavigate={noop} onOpen={noop} onRefresh={noop} />
    <Toast toast={toast} onDismiss={() => setToast(null)} />
  </AppShell>
}

/** Two workouts this device could not save: one that can be read and one that cannot. */
export function KeptExample({ failed }: { failed: boolean }) {
  const [data] = useState(homeData)
  const [workouts, setWorkouts] = useState<KeptWorkout[]>(() => {
    const now = Date.now(), workout = createLocalWorkout(createWorkoutExample('reps').initial), id = workout.currentExerciseId
    completeWarmup(workout, now - 90_000); startExercise(workout, id, now - 80_000)
    return [{ key: ['readable'], workout: applyLocalChange(workout, next => {
      for (const ordinal of [1, 2]) {
        editDraft(next, id, ordinal, { weight: '30', reps: '8' })
        completeSet(next, id, ordinal, now - 60_000 + ordinal * 1000)
      }
    }) }, { key: ['unreadable'], workout: null }]
  })
  const { userId, dataGeneration } = workouts[0]?.workout ?? { userId: '', dataGeneration: '0' }
  return <AppShell tab="home" authenticated={false} onNavigate={noop}>
    <KeptWorkouts scope={{ userId, dataGeneration }} workouts={workouts} definitions={exercises} onChanged={noop} store={{
      deleteKeptWorkout: async (_scope, key) => {
        if (failed) throw new LocalStoreError()
        setWorkouts(current => current.filter(item => item.key !== key))
      },
    }} />
    <HomeView active={null} attempt={false} busy={false} localReady issue={null} data={data} overview={{ plannedDays: [] }} recentRows={[]}
      today={today} canStart onStart={async () => {}} onRetry={noop} onResume={noop} onNavigate={noop} onOpen={noop} onRefresh={noop} />
  </AppShell>
}

/** The first load after the server went back to an earlier backup. */
export function RestoredExample({ failed }: { failed: boolean }) {
  const [data] = useState(homeData)
  const [adopted, setAdopted] = useState(false)
  const [loading, setLoading] = useState(false)
  const issue = onlineIssue(new WorkoutApiError('WORKOUT_GENERATION_UNVERIFIED'))
  const [details] = useState(() => errorDetails(issue, { occurredAt: '2026-12-14T03:25:00.000Z' }, 'workout'))
  return <AppShell tab="home" authenticated={false} onNavigate={noop}>
    {adopted ? <HomeView active={null} attempt={false} busy={false} localReady issue={null} data={data} overview={{ plannedDays: [] }} recentRows={[]}
      today={today} canStart onStart={async () => {}} onRetry={noop} onResume={noop} onNavigate={noop} onOpen={noop} onRefresh={noop} />
      : <ContentError title="홈을 불러오지 못했어요." description={issue} action={<div className="stack">
        <RefreshButton loading={loading} onRefresh={() => { setLoading(true); void pause().then(() => setLoading(false)) }} />
        <ErrorDetails details={details} />
        <RestoredServer busy={false} onAdopt={async () => { await pause(); if (!failed) setAdopted(true); return !failed }} />
      </div>} />}
  </AppShell>
}

/** The start screen after the server ended or refused a public demo login. */
export function DemoEndExample({ scenario }: { scenario: 'demo-closed' | 'demo-expired' | 'demo-limited' }) {
  const [issue] = useState(() => scenario === 'demo-limited' ? demoLoginIssue(new AuthError('OTP_RATE_LIMITED', 429, 600)) : null)
  const notice = scenario === 'demo-closed' ? authIssue(new AuthError('PUBLIC_DEMO_UNAVAILABLE', 401)).message
    : scenario === 'demo-expired' ? demoExpiredNotice : ''
  return <AppShell tab="home" authenticated={false} welcome anonymousEntry onNavigate={noop}>
    <WelcomeScreen embedded onStart={noop} onDemo={noop} onTerms={noop} onPrivacy={noop}
      demoNotice={<PublicDemoNotice id="welcome-demo-notice" compact />} feedback={<AuthFeedback state={{ issue, notice, challenge: null }} />} />
  </AppShell>
}
